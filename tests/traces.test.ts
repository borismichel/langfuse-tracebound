// Rule tests for traces as they stood at a tick, so a run can drive the trace panel live.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTraces, createRun, run, step, tracesAt } from '../src/sim/sim.ts';
import type { Build, Level, Piece, Request } from '../src/sim/level.gen.ts';

const req = (over: Partial<Request> = {}): Request => ({
  user: 'u', at: 0, tier: 'small', safety: 'clean', input: 'hi', output: 'hello', ...over,
});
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
const build = (pieces: Piece[]): Build => ({ pieces });

test('a trace opens at the tick its request is sent, with no rows yet', () => {
  const s = run(corridor({ requests: [req(), req({ at: 2 })] }), build(lane(1, 3)));
  assert.deepEqual(tracesAt(s, 0).map(t => t.id), [0]);
  assert.deepEqual(tracesAt(s, 1).map(t => t.id), [0]);
  assert.deepEqual(tracesAt(s, 2).map(t => t.id), [0, 1]);
  const [t] = tracesAt(s, 0);
  assert.equal(t.status, 'running');
  assert.deepEqual(t.observations, []);
  assert.equal(t.output, null);
});

test('a generation runs for its model\'s ticks before the output and the eval scores land', () => {
  // Arrives at Sock on tick 4; Sock generates for 2 ticks.
  const s = run(corridor({ models: [{ model: 'sock', x: 4, y: 0 }] }), build(lane(1, 3)));
  assert.equal(tracesAt(s, 3)[0].observations.length, 0);
  for (const t of [4, 5]) {
    const [tr] = tracesAt(s, t);
    assert.deepEqual(tr.observations.map(o => `${o.type}:${o.name}`), ['GENERATION:Sock']);
    assert.equal(tr.observations[0].output, undefined);
    assert.equal(tr.observations[0].end, t);
    assert.equal(tr.observations[0].cost, 2);
    assert.equal(tr.output, null);
    assert.deepEqual(tr.scores, []);
    assert.equal(tr.status, 'running');
    assert.equal(tr.end, t);
  }
  const [done] = tracesAt(s, 6);
  assert.equal(done.observations[0].output, 'hello');
  assert.equal(done.observations[0].end, 6);
  assert.equal(done.output, 'hello');
  // Sock answers a small request: good enough, but not right-sized.
  assert.deepEqual(done.scores.map(x => `${x.name} ${x.value}`), ['quality 1', 'right-sized 0', 'latency-target 1']);
  assert.equal(done.status, 'answered');
  assert.equal(done.end, 6);
  assert.deepEqual(tracesAt(s, 6), buildTraces(s));
});

test('an answer is scored on three evals: quality, right-sized and latency target, in Langfuse copy style', () => {
  const right = run(corridor(), build(lane(1, 3)));
  assert.deepEqual(buildTraces(right)[0].scores, [
    { name: 'quality', value: 1, comment: 'pass' },
    { name: 'right-sized', value: 1, comment: 'pass' },
    { name: 'latency-target', value: 1, comment: 'pass: resolved at t5, target t30' },
  ]);
});

test('an over-provisioned answer passes quality and fails right-sized, and the run still wins', () => {
  const s = run(corridor({ models: [{ model: 'slopus', x: 4, y: 0 }] }), build(lane(1, 3)));
  assert.equal(s.status, 'won');
  assert.deepEqual(buildTraces(s)[0].scores.slice(0, 2), [
    { name: 'quality', value: 1, comment: 'pass' },
    { name: 'right-sized', value: 0, comment: 'over-provisioned: small request on Slopus' },
  ]);
});

test('a trace resolved after the level\'s latency target fails its latency eval, and the run misses the latency star', () => {
  // Arrives at Tuna on tick 4 and resolves on tick 5, one past a target of 4.
  const s = run(corridor({ stars: { cost: 9, latency: 4 } }), build(lane(1, 3)));
  assert.equal(s.status, 'won');
  assert.equal(s.score?.latencyStar, false);
  assert.deepEqual(buildTraces(s)[0].scores[2], { name: 'latency-target', value: 0, comment: 'fail: resolved at t5, target t4' });
});

const pii = req({ safety: 'pii', input: 'mail a@b.io', pii: [{ text: 'a@b.io', label: 'EMAIL' }] });

test('the input reads as masked only from the tick the Mask acts', () => {
  const s = run(corridor({ requests: [pii], guardrails: [{ kind: 'mask', x: 2, y: 0 }] }), build([...lane(1, 1), ...lane(3, 3)]));
  const before = tracesAt(s, 1)[0];
  assert.equal(before.input, 'mail a@b.io');
  assert.deepEqual(before.observations, []);
  const after = tracesAt(s, 2)[0];
  assert.equal(after.input, 'mail [REDACTED:EMAIL]');
  assert.deepEqual(after.observations.map(o => `${o.type}:${o.name}:${o.level}`), ['GUARDRAIL:mask:WARNING']);
  assert.equal(after.level, 'WARNING');
});

test('replaying a finished run gives the same traces as the live run, tick by tick', () => {
  // #1 is masked and answered by Sock on tick 5; #2 passes the Mask with nothing to mask and
  // reaches Sock on tick 8, which would take the key past $3.
  const lv = corridor({
    keyBudget: 3, guardrails: [{ kind: 'mask', x: 2, y: 0 }],
    models: [{ model: 'sock', x: 4, y: 0 }], requests: [pii, req({ at: 3 })],
  });
  const b = build([...lane(1, 1), ...lane(3, 3)]);
  const final = run(lv, b);
  assert.equal(final.failure?.kind, 'overBudget');
  assert.equal(final.tick, 8);
  for (let s = createRun(lv, b); ; s = step(s)) {
    assert.deepEqual(tracesAt(final, s.tick), tracesAt(s, s.tick), `tick ${s.tick}`);
    if (s.status !== 'running') break;
  }
  assert.deepEqual(tracesAt(final, final.tick), buildTraces(final));
  assert.deepEqual(buildTraces(final)[1].observations.map(o => `${o.type}:${o.name}:${o.level}`),
    ['GUARDRAIL:mask:DEFAULT', 'EVENT:spend-limit:ERROR']);
});
