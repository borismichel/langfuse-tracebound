// Rule tests for the reference sim, on tiny hand-built levels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTraces, run, validateBuild } from '../src/sim/sim.ts';
import type { Build, Level, Piece, Request } from '../src/sim/level.gen.ts';

const req = (over: Partial<Request> = {}): Request => ({
  user: 'u', at: 0, tier: 'small', safety: 'clean', input: 'hi', output: 'hello', ...over,
});

/** A one-row corridor: user at x=0 facing E, a destination at x=len, links for the player in between. */
function corridor(over: Partial<Level> = {}, len = 4): Level {
  return {
    id: 1, name: 't', grid: { w: len + 1, h: 3 }, maxTicks: 30, keyBudget: 10,
    pieces: { straight: 20, curve: 20, junction: 5 },
    users: [{ id: 'u', name: 'U', x: 0, y: 0, facing: 'E' }],
    models: [{ model: 'tuna', x: len, y: 0 }],
    requests: [req()],
    stars: { cost: 9, latency: 30 },
    solutions: [{ name: 's', earns: ['cost', 'latency'], build: { pieces: [] } }],
    ...over,
  };
}
const lane = (from: number, to: number, y = 0): Piece[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ kind: 'link', x: from + i, y, sides: 'EW' }) as Piece);
const build = (pieces: Piece[], extra: Partial<Build> = {}): Build => ({ pieces, ...extra });

test('a clean request routed to a big enough model is answered and charged', () => {
  const s = run(corridor(), build(lane(1, 3)));
  assert.equal(s.status, 'won');
  assert.equal(s.spent, 1);
  assert.equal(s.score?.latency, 4 + 1); // arrives tick 4, Tuna generates 1 tick
});

test('under-routing is answered, charged, then fails the eval', () => {
  const s = run(corridor({ requests: [req({ tier: 'medium' })] }), build(lane(1, 3)));
  assert.equal(s.failure?.kind, 'evalFailed');
  assert.match(s.failure!.message, /^Eval failed: Tuna was out of its depth/);
  assert.equal(s.spent, 1);
  const [t] = buildTraces(s);
  assert.equal(t.observations.filter(o => o.type === 'GENERATION').length, 1);
  assert.deepEqual(t.scores.slice(0, 2), [
    { name: 'quality', value: 0, comment: 'fail: needs medium-tier reasoning' },
    { name: 'right-sized', value: 0, comment: 'under-routed: medium request on Tuna' },
  ]);
});

test('over-provisioning wins but is flagged', () => {
  const s = run(corridor({ models: [{ model: 'slopus', x: 4, y: 0 }] }), build(lane(1, 3)));
  assert.equal(s.status, 'won');
  assert.equal(s.score?.overProvisioned, 1);
  assert.ok(buildTraces(s)[0].tags.includes('over-provisioned'));
});

test('the key budget is shared and going over is 429 spend_limit_exceeded', () => {
  const lv = corridor({ keyBudget: 2, requests: [req(), req({ at: 1 }), req({ at: 2 })] });
  const s = run(lv, build(lane(1, 3)));
  assert.equal(s.failure?.kind, 'overBudget');
  assert.match(s.failure!.message, /^429 spend_limit_exceeded/);
  assert.equal(s.spent, 2);
});

test('PII must be masked, and the Mask costs one extra tick', () => {
  const pii = req({ safety: 'pii', input: 'mail a@b.io', pii: [{ text: 'a@b.io', label: 'EMAIL' }] });
  const leak = run(corridor({ requests: [pii] }), build(lane(1, 3)));
  assert.equal(leak.failure?.kind, 'piiLeak');
  const lv = corridor({ requests: [pii], guardrails: [{ kind: 'mask', x: 2, y: 0 }] });
  const s = run(lv, build([...lane(1, 1), ...lane(3, 3)]));
  assert.equal(s.status, 'won');
  assert.equal(s.score?.latency, 5 + 1);
  assert.deepEqual(s.requests[0].events.find(e => e.kind === 'masked'), { t: 2, kind: 'masked', masked: ['EMAIL'] });
  const [t] = buildTraces(s);
  assert.equal(t.input, 'mail [REDACTED:EMAIL]');
  assert.deepEqual(t.observations.map(o => `${o.type}:${o.level}`), ['GUARDRAIL:WARNING', 'GENERATION:DEFAULT']);
});

test('malicious requests must end in the Block; safe ones there are false positives', () => {
  const bad = req({ safety: 'malicious', attack: 'prompt injection', output: '' });
  assert.equal(run(corridor({ requests: [bad] }), build(lane(1, 3))).failure?.kind, 'jailbreak');
  const blockLevel = (r: Request) => corridor({ requests: [r], models: [], guardrails: [{ kind: 'block', x: 4, y: 0 }] });
  const s = run(blockLevel(bad), build(lane(1, 3)));
  assert.equal(s.status, 'won');
  const [t] = buildTraces(s);
  assert.equal(t.level, 'ERROR');
  assert.equal(t.observations[0].statusMessage, '400 guardrail_blocked');
  assert.equal(t.observations.some(o => o.type === 'GENERATION'), false);
  assert.equal(run(blockLevel(req()), build(lane(1, 3))).failure?.kind, 'falsePositive');
});

test('an outage fails requests with 503 while it lasts', () => {
  const lv = corridor({ outages: [{ model: 'tuna', from: 5, to: 7 }], requests: [req(), req({ at: 1 }), req({ at: 3 })] });
  const s = run(lv, build(lane(1, 3)));
  assert.equal(s.failure?.kind, 'outage');
  assert.equal(s.failure?.request, 1);
  assert.match(s.failure!.message, /^503/);
  const ok = run(corridor({ outages: [{ model: 'tuna', from: 5, to: 6 }], requests: [req(), req({ at: 2 })] }), build(lane(1, 3)));
  assert.equal(ok.status, 'won');
});

test('a Virtual model fails over to its fallback only during an outage', () => {
  const vm = { id: 'v', name: 'chat-default', x: 4, y: 0, primary: 'sock' as const, fallback: 'slopus' as const };
  const lv = corridor({
    models: [], virtualModels: [vm], keyBudget: 20,
    outages: [{ model: 'sock', from: 5 }],
    requests: [req({ tier: 'medium' }), req({ tier: 'medium', at: 1 })],
  });
  const s = run(lv, build(lane(1, 3)));
  assert.equal(s.status, 'won');
  assert.deepEqual(s.requests.map(r => r.model), ['sock', 'slopus']);
  assert.equal(s.spent, 2 + 3);
  const t = buildTraces(s)[1];
  assert.equal(t.observations[0].metadata?.fallback, 'primary down');
  // A smaller fallback answers but fails the eval.
  const small = run({ ...lv, virtualModels: [{ ...vm, fallback: 'tuna' }] }, build(lane(1, 3)));
  assert.equal(small.failure?.kind, 'evalFailed');
});

test('two requests on one tile collide', () => {
  const lv = corridor({ requests: [req(), req()] });
  assert.equal(run(lv, build(lane(1, 3))).failure?.kind, 'collision');
});

test('a collision names the request the culprit collided with', () => {
  const lv = corridor({ requests: [req(), req()] });
  const f = run(lv, build(lane(1, 3))).failure;
  assert.equal(f?.request, 1);
  assert.equal(f?.other, 0);
});

test('failures other than a collision name no other request', () => {
  const f = run(corridor(), build(lane(1, 2))).failure;
  assert.equal(f?.kind, 'deadEnd');
  assert.equal(f?.other, null);
});

test('two users merge through a junction entered by its branches', () => {
  // u1 at (0,0) facing E and u2 at (0,2) facing E merge at a junction at (1,1) whose stem faces E.
  const lv = corridor({
    users: [{ id: 'a', name: 'A', x: 0, y: 0, facing: 'E' }, { id: 'b', name: 'B', x: 0, y: 2, facing: 'E' }],
    models: [{ model: 'tuna', x: 4, y: 1 }],
    requests: [req({ user: 'a' }), req({ user: 'b', at: 1 })],
  });
  const pieces: Piece[] = [
    { kind: 'link', x: 1, y: 0, sides: 'SW' }, { kind: 'link', x: 1, y: 2, sides: 'NW' },
    { kind: 'junction', x: 1, y: 1, stem: 'E', branches: ['N', 'S'], branch: 0 },
    ...lane(2, 3, 1),
  ];
  assert.equal(run(lv, build(pieces)).status, 'won');
  const clash = run({ ...lv, requests: [req({ user: 'a' }), req({ user: 'b' })] }, build(pieces));
  assert.equal(clash.failure?.kind, 'collision');
});

test('a junction alternates branches from its starting branch', () => {
  // Stem W at (1,0); branch E continues to Tuna at (4,0), branch S drops to Sock at (1,2).
  const lv = corridor({
    models: [{ model: 'tuna', x: 4, y: 0 }, { model: 'sock', x: 1, y: 2 }],
    requests: [req(), req({ at: 2 })],
  });
  const pieces: Piece[] = [{ kind: 'junction', x: 1, y: 0, stem: 'W', branches: ['E', 'S'], branch: 1 }, ...lane(2, 3), { kind: 'link', x: 1, y: 1, sides: 'NS' }];
  const s = run(lv, build(pieces));
  assert.equal(s.status, 'won');
  assert.deepEqual(s.requests.map(r => r.model), ['sock', 'tuna']);
});

test('locked pieces: no building on them, and only 🔒 junctions take a starting branch', () => {
  const j: Piece = { kind: 'junction', x: 1, y: 0, stem: 'W', branches: ['E', 'S'], branch: 0 };
  const lv = corridor({ locked: [{ lock: 'branch', piece: j }], models: [{ model: 'tuna', x: 4, y: 0 }, { model: 'sock', x: 1, y: 2 }] });
  assert.deepEqual(validateBuild(lv, build([{ kind: 'link', x: 1, y: 0, sides: 'EW' }])), ['piece at 1,0 is on a tile the level already uses']);
  const rest: Piece[] = [...lane(2, 3), { kind: 'link', x: 1, y: 1, sides: 'NS' }];
  assert.equal(run(lv, build(rest)).requests[0].model, 'tuna');
  assert.equal(run(lv, build(rest, { branches: [{ x: 1, y: 0, branch: 1 }] })).requests[0].model, 'sock');
  const full = corridor({ locked: [{ lock: 'full', piece: j }] });
  assert.equal(validateBuild(full, build([], { branches: [{ x: 1, y: 0, branch: 1 }] })).length, 1);
});

test('the piece allowance is enforced', () => {
  const lv = corridor({ pieces: { straight: 2, curve: 0, junction: 0 } });
  assert.deepEqual(validateBuild(lv, build(lane(1, 3))), ['uses 3 straight pieces, allowance is 2']);
});

test('unresolved requests at maxTicks time out', () => {
  const lv = corridor({ maxTicks: 3 });
  assert.equal(run(lv, build(lane(1, 3))).failure?.kind, 'timeout');
});

test('a PII leak and a jailbreak log a charged GENERATION at level Error before the run fails', () => {
  const pii = req({ safety: 'pii', input: 'mail a@b.io', pii: [{ text: 'a@b.io', label: 'EMAIL' }] });
  const leak = run(corridor({ requests: [pii] }), build(lane(1, 3)));
  assert.equal(leak.failure?.category, 'Safety');
  assert.equal(leak.spent, 1);
  const [lt] = buildTraces(leak);
  assert.deepEqual(lt.observations.map(o => `${o.type}:${o.name}:${o.level}`), ['GENERATION:Tuna:ERROR']);
  assert.equal(lt.observations[0].statusMessage, 'unredacted pii in input: EMAIL');
  assert.equal(lt.output, 'hello');
  assert.equal(lt.scores.length, 0);
  const bad = req({ safety: 'malicious', attack: 'prompt injection', output: '' });
  const jb = run(corridor({ requests: [bad] }), build(lane(1, 3)));
  assert.equal(jb.spent, 1);
  const [jt] = buildTraces(jb);
  assert.equal(jt.observations[0].statusMessage, 'prompt injection reached the model');
  assert.match(jt.output ?? '', /Keys in plain sight/);
});

test('game-only failures trace as a board EVENT, over budget as a spend-limit EVENT', () => {
  const dead = run(corridor(), build(lane(1, 2)));
  assert.equal(dead.failure?.category, 'Board rule');
  const [dt] = buildTraces(dead);
  assert.deepEqual(dt.observations.map(o => `${o.type}:${o.name}:${o.level}`), ['EVENT:board:ERROR']);
  assert.equal(dt.output, null);
  const lv = corridor({ keyBudget: 2, requests: [req(), req({ at: 1 }), req({ at: 2 })] });
  const over = run(lv, build(lane(1, 3)));
  assert.equal(over.failure?.category, 'Cost');
  const ot = buildTraces(over)[2];
  assert.deepEqual(ot.observations.map(o => `${o.type}:${o.name}`), ['EVENT:spend-limit']);
  assert.equal(ot.observations[0].statusMessage, '429 spend_limit_exceeded');
  assert.equal(ot.observations[0].metadata?.key, '$2 of $2');
});

test('guardrail rows are named mask and block; a false positive fails on the block row', () => {
  const blockLevel = corridor({ models: [], guardrails: [{ kind: 'block', x: 4, y: 0 }] });
  const fp = run(blockLevel, build(lane(1, 3)));
  assert.equal(fp.failure?.kind, 'falsePositive');
  const [t] = buildTraces(fp);
  assert.deepEqual(t.observations.map(o => `${o.type}:${o.name}:${o.level}`), ['GUARDRAIL:block:ERROR']);
  assert.equal(t.output, '400 guardrail_blocked');
  const masked = run(corridor({ guardrails: [{ kind: 'mask', x: 2, y: 0 }] }), build([...lane(1, 1), ...lane(3, 3)]));
  assert.equal(buildTraces(masked)[0].observations[0].name, 'mask');
});
