// Rule tests for a run played back over time: when its outcome lands, what happens at each tick,
// and where each request is between ticks. The game's run view draws from this.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playback, requestAt } from '../src/sim/playback.ts';
import type { Build, Level, Piece, Request } from '../src/sim/level.gen.ts';

const req = (over: Partial<Request> = {}): Request => ({
  user: 'u', at: 0, tier: 'small', safety: 'clean', input: 'hi', output: 'hello', ...over,
});
/** A one-row corridor: user at x=0 facing E, a destination at x=len, links for the player in between. */
function corridor(over: Partial<Level> = {}, len = 4): Level {
  return {
    id: 1, name: 't', intro: '', goal: '', grid: { w: len + 1, h: 3 }, maxTicks: 30, keyBudget: 10,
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

test('a won run ends when the last answer lands, after its generation ticks', () => {
  // Arrives at Sock on tick 4; Sock generates for 2 ticks.
  const p = playback(corridor({ models: [{ model: 'sock', x: 4, y: 0 }] }), build(lane(1, 3)));
  assert.equal(p.final.status, 'won');
  assert.equal(p.final.tick, 4);
  assert.equal(p.end, 6);
  assert.deepEqual(p.states.map(s => s.tick), [0, 1, 2, 3, 4]);
});

test('a failed run ends at the tick it failed', () => {
  const p = playback(corridor(), build(lane(1, 2)));
  assert.equal(p.final.failure?.kind, 'deadEnd');
  assert.equal(p.end, 3);
});

test('each request is sent, charged where it reaches a model, and answered once its model has generated', () => {
  const p = playback(corridor({ models: [{ model: 'sock', x: 4, y: 0 }] }), build(lane(1, 3)));
  assert.deepEqual(p.events, [
    { t: 0, kind: 'sent', request: 0, x: 0, y: 0 },
    { t: 4, kind: 'charged', request: 0, x: 4, y: 0, model: 'sock', cost: 2 },
    { t: 6, kind: 'answered', request: 0, x: 4, y: 0, model: 'sock', overProvisioned: true }, // a small request at Sock
  ]);
});

test('the Mask masks on the tick a request enters it, and the Block blocks an attack', () => {
  const lv = corridor({
    guardrails: [{ kind: 'mask', x: 2, y: 0 }, { kind: 'block', x: 4, y: 1 }],
    users: [{ id: 'u', name: 'U', x: 0, y: 0, facing: 'E' }, { id: 'v', name: 'V', x: 0, y: 1, facing: 'E' }],
    requests: [
      req({ safety: 'pii', input: 'mail a@b.c', pii: [{ text: 'a@b.c', label: 'EMAIL' }] }),
      req({ user: 'v', safety: 'malicious' }),
    ],
  });
  const p = playback(lv, build([...lane(1, 1), ...lane(3, 3), ...lane(1, 3, 1)]));
  assert.equal(p.final.status, 'won');
  const kinds = p.events.map(e => `${e.t} ${e.kind} #${'request' in e ? e.request : ''}`);
  assert.deepEqual(kinds, ['0 sent #0', '0 sent #1', '2 masked #0', '4 blocked #1', '5 charged #0', '6 answered #0']);
  assert.deepEqual(p.events.find(e => e.kind === 'masked'), { t: 2, kind: 'masked', request: 0, x: 2, y: 0, masked: ['EMAIL'] });
});

test('a junction swings each time a request enters by its stem', () => {
  // A junction at 1,0 with stem W sends #1 E then #2 S.
  const lv = corridor({
    models: [{ model: 'tuna', x: 3, y: 0 }, { model: 'tuna', x: 1, y: 2 }],
    requests: [req(), req({ at: 1 })],
  });
  const p = playback(lv, build([{ kind: 'junction', x: 1, y: 0, stem: 'W', branches: ['E', 'S'], branch: 0 }, ...lane(2, 2),
    { kind: 'link', x: 1, y: 1, sides: 'NS' }]));
  assert.equal(p.final.status, 'won');
  assert.deepEqual(p.events.filter(e => e.kind === 'junction'), [
    { t: 1, kind: 'junction', x: 1, y: 0, branch: 1 },
    { t: 2, kind: 'junction', x: 1, y: 0, branch: 0 },
  ]);
});

// Positions are tile coordinates: a tile's centre is x + .5, y + .5.
test('a request sits on its tile\'s centre at each tick and moves at a constant speed between', () => {
  const p = playback(corridor(), build(lane(1, 3)));
  assert.equal(requestAt(p, 0, -0.5), null);
  assert.deepEqual(requestAt(p, 0, 0), { x: .5, y: .5, scale: 0, lift: 0, failed: false }); // grows out of the desk
  assert.deepEqual(requestAt(p, 0, 0.5), { x: 1, y: .5, scale: 1, lift: 0, failed: false });
  assert.deepEqual(requestAt(p, 0, 1), { x: 1.5, y: .5, scale: 1, lift: 0, failed: false });
  assert.deepEqual(requestAt(p, 0, 1.25), { x: 1.75, y: .5, scale: 1, lift: 0, failed: false });
  assert.deepEqual(requestAt(p, 0, 4), { x: 4.5, y: .5, scale: 1, lift: 0, failed: false }); // reaches Tuna
  assert.equal(requestAt(p, 0, 4.5), null); // and has driven into its plinth
});

test('a request crosses the Mask at half speed', () => {
  const p = playback(corridor({ guardrails: [{ kind: 'mask', x: 2, y: 0 }] }), build([...lane(1, 1), ...lane(3, 3)]));
  assert.equal(requestAt(p, 0, 1.5)!.x, 2);
  assert.equal(requestAt(p, 0, 2)!.x, 2.25);
  assert.equal(requestAt(p, 0, 2.5)!.x, 2.5);
  assert.equal(requestAt(p, 0, 3.5)!.x, 3);
  assert.equal(requestAt(p, 0, 4)!.x, 3.5);
});

test('a request follows a curve as the board draws it, from side to side', () => {
  const lv = corridor({ models: [{ model: 'tuna', x: 1, y: 2 }] });
  const p = playback(lv, build([{ kind: 'link', x: 1, y: 0, sides: 'SW' }, { kind: 'link', x: 1, y: 1, sides: 'NS' }]));
  assert.equal(p.final.status, 'won');
  assert.deepEqual([requestAt(p, 0, .5)!.x, requestAt(p, 0, .5)!.y], [1, .5]);
  // Halfway round the quarter curve from W (1, .5) to S (1.5, 1), bowed towards the centre.
  assert.deepEqual([requestAt(p, 0, 1)!.x, requestAt(p, 0, 1)!.y], [1.375, .625]);
  assert.deepEqual([requestAt(p, 0, 1.5)!.x, requestAt(p, 0, 1.5)!.y], [1.5, 1]);
});

test('a blocked request drops through the grate and is gone', () => {
  const lv = corridor({ guardrails: [{ kind: 'block', x: 4, y: 0 }], models: [], requests: [req({ safety: 'malicious' })] });
  const p = playback(lv, build(lane(1, 3)));
  assert.equal(p.final.status, 'won');
  assert.equal(requestAt(p, 0, 4)!.lift, 0);
  assert.ok(requestAt(p, 0, 4.25)!.lift < 0);
  assert.equal(requestAt(p, 0, 4.6), null);
});

test('the failing request stays on its failure tile, marked failed', () => {
  const p = playback(corridor(), build(lane(1, 2)));
  assert.deepEqual(requestAt(p, 0, 20), { x: 3.5, y: .5, scale: 1, lift: 0, failed: true });
});

test('a failure is the last event, on the failing request', () => {
  const p = playback(corridor(), build(lane(1, 2)));
  assert.deepEqual(p.events.at(-1), { t: 3, kind: 'failed', request: 0, failure: 'deadEnd' });
});
