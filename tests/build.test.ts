// Rule tests for building in planning: what the piece list lets the player place, how a dropped
// piece turns to fit, rotation, moving, strokes, the starting branch, removal and refusals. Every edit returns
// the sim's own Build, so a run takes the player's board unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canDrawFrom, clickPiece, drawLinks, flipBranch, movePiece, piecesLeft, placePiece, removePiece, rotatePiece, type Edit } from '../src/sim/build.ts';
import { run, validateBuild } from '../src/sim/sim.ts';
import type { Build, Level, Piece } from '../src/sim/level.gen.ts';

const empty: Build = { pieces: [] };

/** A user at the left facing E and Tuna at the right of a one-row corridor. */
function corridor(over: Partial<Level> = {}, len = 4): Level {
  return {
    id: 1, name: 't', grid: { w: len + 1, h: 3 }, maxTicks: 30, keyBudget: 10,
    pieces: { straight: 20, curve: 20, junction: 5 },
    users: [{ id: 'u', name: 'U', x: 0, y: 0, facing: 'E' }],
    models: [{ model: 'tuna', x: len, y: 0 }],
    requests: [{ user: 'u', at: 0, tier: 'small', safety: 'clean', input: 'hi', output: 'hello' }],
    stars: { cost: 9, latency: 30 },
    solutions: [{ name: 's', earns: ['cost', 'latency'], build: empty }],
    ...over,
  };
}

/** Apply a successful edit, failing the test on a refusal. */
function ok(edit: ReturnType<typeof placePiece>): Build {
  if (edit.kind === 'refused') assert.fail(`refused: ${edit.refusal.message}`);
  return edit.build;
}
const at = (b: Build, x: number, y: number): Piece | undefined => b.pieces.find(p => p.x === x && p.y === y);

test('a dropped straight turns to meet the user it sits in front of', () => {
  const level = corridor({ users: [{ id: 'u', name: 'U', x: 1, y: 0, facing: 'S' }] });
  const b = ok(placePiece(level, empty, 'straight', 1, 1));
  assert.deepEqual(at(b, 1, 1), { kind: 'link', x: 1, y: 1, sides: 'NS' });
});

test('a dropped curve turns to join the two open ends beside it', () => {
  // A straight from the user runs E at 1,0; another runs N from Tuna at 2,2. The curve at 2,0 joins them.
  const level = corridor({ models: [{ model: 'tuna', x: 2, y: 2 }] });
  let b = ok(placePiece(level, empty, 'straight', 1, 0));
  b = ok(placePiece(level, b, 'straight', 2, 1));
  b = ok(placePiece(level, b, 'curve', 2, 0));
  assert.deepEqual(at(b, 2, 1), { kind: 'link', x: 2, y: 1, sides: 'NS' });
  assert.deepEqual(at(b, 2, 0), { kind: 'link', x: 2, y: 0, sides: 'SW' });
});

test("a dropped junction's stem prefers the side that leads back to a user", () => {
  // Every side of 3,1 has an open end, but only the lane to the W leads back to the user.
  const level = corridor({
    users: [{ id: 'u', name: 'U', x: 0, y: 1, facing: 'E' }],
    models: [{ model: 'tuna', x: 3, y: 0 }, { model: 'sock', x: 3, y: 2 }, { model: 'slopus', x: 4, y: 1 }],
  });
  let b = ok(placePiece(level, empty, 'straight', 1, 1));
  b = ok(placePiece(level, b, 'straight', 2, 1));
  b = ok(placePiece(level, b, 'junction', 3, 1));
  const j = at(b, 3, 1);
  assert.equal(j?.kind === 'junction' && j.stem, 'W');
});

test('drops on taken, level-placed and locked tiles are refused, each with its reason', () => {
  const level = corridor({
    walls: [{ x: 2, y: 2 }],
    locked: [
      { lock: 'branch', piece: { kind: 'junction', x: 3, y: 1, stem: 'W', branches: ['N', 'S'], branch: 0 } },
      { lock: 'full', piece: { kind: 'link', x: 1, y: 2, sides: 'EW' } },
    ],
  });
  const b = ok(placePiece(level, empty, 'straight', 1, 0));
  const refusal = (x: number, y: number) => { const e = placePiece(level, b, 'curve', x, y); return e.kind === 'refused' ? e.refusal : null; };
  assert.deepEqual(refusal(1, 0), { kind: 'taken', message: 'That tile is taken. Right-click its piece to free it.' });
  assert.equal(refusal(2, 2)?.kind, 'level');
  assert.equal(refusal(0, 0)?.kind, 'level');
  assert.deepEqual(refusal(3, 1), { kind: 'locked', message: 'Locked by the level. Click it to set its starting branch.' });
  assert.equal(refusal(1, 2)?.kind, 'fixed');
});

test('a shape that has run out refuses, and says how to free one', () => {
  const level = corridor({ pieces: { straight: 1, curve: 0, junction: 0 } });
  const b = ok(placePiece(level, empty, 'straight', 1, 0));
  assert.deepEqual(piecesLeft(level, b), { straight: 0, curve: 0, junction: 0 });
  const e = placePiece(level, b, 'curve', 2, 0);
  assert.deepEqual(e.kind === 'refused' ? e.refusal : null, { kind: 'exhausted', message: 'No curves left. Right-click a placed one to free it.' });
});

/** Rotate the piece at (x, y) n times and collect the distinct placements it passes through. */
function cycle(level: Level, b: Build, x: number, y: number) {
  const seen: string[] = [];
  for (let i = 0; i < 24; i++) {
    const e = rotatePiece(level, b, x, y);
    if (e?.kind !== 'rotated') assert.fail('rotation refused');
    b = e.build;
    assert.deepEqual(validateBuild(level, b), []);
    const p = at(b, x, y)!;
    const key = p.kind === 'link' ? p.sides : `${p.stem}>${[...p.branches].sort().join('')}`;
    if (seen.includes(key)) return { seen, back: key === seen[0], piece: p };
    seen.push(key);
  }
  assert.fail('rotation never came back round');
}

test('clicking rotates a straight through 2 orientations, a curve through 4 and a junction through 12', () => {
  const level = corridor({ grid: { w: 9, h: 5 } });
  let b = ok(placePiece(level, empty, 'straight', 2, 2));
  b = ok(placePiece(level, b, 'curve', 4, 2));
  b = ok(placePiece(level, b, 'junction', 6, 2));
  assert.equal(cycle(level, b, 2, 2).seen.length, 2);
  assert.equal(cycle(level, b, 4, 2).seen.length, 4);
  const j = cycle(level, b, 6, 2);
  assert.equal(j.seen.length, 12);
  assert.ok(j.back, 'the twelfth click comes back to the first orientation');
  assert.deepEqual(validateBuild(level, b), []);
});

test('rotating or removing a locked piece is refused; other level tiles and empty tiles ignore it', () => {
  const level = corridor({
    locked: [
      { lock: 'branch', piece: { kind: 'junction', x: 2, y: 1, stem: 'W', branches: ['N', 'S'], branch: 0 } },
      { lock: 'full', piece: { kind: 'link', x: 1, y: 2, sides: 'EW' } },
    ],
  });
  const msg = (e: Edit | null) => (e?.kind === 'refused' ? e.refusal.message : e);
  assert.equal(msg(rotatePiece(level, empty, 2, 1)), 'Locked by the level. Click it to set its starting branch.');
  assert.equal(msg(removePiece(level, empty, 2, 1)), 'Locked by the level. Click it to set its starting branch.');
  assert.equal(msg(rotatePiece(level, empty, 1, 2)), "Locked by the level. It can't be changed.");
  assert.equal(msg(removePiece(level, empty, 1, 2)), "Locked by the level. It can't be changed.");
  assert.equal(rotatePiece(level, empty, 0, 0), null);
  assert.equal(removePiece(level, empty, 3, 0), null);
});

test('removing a piece returns it to the piece list', () => {
  const level = corridor({ pieces: { straight: 2, curve: 0, junction: 0 } });
  const b = ok(placePiece(level, empty, 'straight', 1, 0));
  const e = removePiece(level, b, 1, 0);
  if (e?.kind !== 'removed') assert.fail('not removed');
  assert.equal(e.freed, 'straight');
  assert.deepEqual(e.build.pieces, []);
  assert.deepEqual(piecesLeft(level, e.build), { straight: 2, curve: 0, junction: 0 });
});

/** A user at 0,1 facing E, a junction tile at 1,1, Tuna above it and Sock below it. */
const fork = (over: Partial<Level> = {}) => corridor({
  grid: { w: 3, h: 3 },
  users: [{ id: 'u', name: 'U', x: 0, y: 1, facing: 'E' }],
  models: [{ model: 'tuna', x: 1, y: 0 }, { model: 'sock', x: 1, y: 2 }],
  ...over,
});
const answeredBy = (level: Level, b: Build) => run(level, b).requests[0]!.model;

test("clicking a junction's pivot flips its starting branch, and the run follows it", () => {
  const level = fork();
  const b = ok(placePiece(level, empty, 'junction', 1, 1));
  const first = answeredBy(level, b);
  const flipped = flipBranch(level, b, 1, 1);
  if (flipped?.kind !== 'flipped') assert.fail('not flipped');
  assert.notEqual(answeredBy(level, flipped.build), first);
  assert.deepEqual(validateBuild(level, flipped.build), []);
});

test('a 🔒 junction takes a starting branch; a 🔒🔒 one refuses', () => {
  const j: Piece = { kind: 'junction', x: 1, y: 1, stem: 'W', branches: ['N', 'S'], branch: 0 };
  const level = fork({ locked: [{ lock: 'branch', piece: j }] });
  assert.equal(answeredBy(level, empty), 'tuna');
  const once = flipBranch(level, empty, 1, 1);
  if (once?.kind !== 'flipped') assert.fail('not flipped');
  assert.deepEqual(once.build.branches, [{ x: 1, y: 1, branch: 1 }]);
  assert.deepEqual(validateBuild(level, once.build), []);
  assert.equal(answeredBy(level, once.build), 'sock');
  const twice = flipBranch(level, once.build, 1, 1);
  if (twice?.kind !== 'flipped') assert.fail('not flipped');
  assert.equal(answeredBy(level, twice.build), 'tuna');

  const fixed = fork({ locked: [{ lock: 'full', piece: j }] });
  const e = flipBranch(fixed, empty, 1, 1);
  assert.deepEqual(e?.kind === 'refused' && e.refusal.kind, 'fixed');
});

test("a click anywhere on a 🔒 junction sets its starting branch; on the player's pieces it turns them", () => {
  const j: Piece = { kind: 'junction', x: 1, y: 1, stem: 'W', branches: ['N', 'S'], branch: 0 };
  const level = fork({ locked: [{ lock: 'branch', piece: j }], grid: { w: 4, h: 3 } });
  const once = clickPiece(level, empty, 1, 1);
  if (once?.kind !== 'flipped') assert.fail(`not flipped: ${JSON.stringify(once)}`);
  assert.equal(answeredBy(level, once.build), 'sock');
  const twice = clickPiece(level, once.build, 1, 1);
  if (twice?.kind !== 'flipped') assert.fail('not flipped');
  assert.equal(answeredBy(level, twice.build), 'tuna');

  const fixed = fork({ locked: [{ lock: 'full', piece: j }] });
  const e = clickPiece(fixed, empty, 1, 1);
  assert.deepEqual(e?.kind === 'refused' && e.refusal, { kind: 'fixed', message: "Locked by the level. It can't be changed." });

  const b = ok(placePiece(level, empty, 'straight', 3, 1));
  assert.equal(clickPiece(level, b, 3, 1)?.kind, 'rotated');
  assert.equal(clickPiece(level, b, 0, 1), null);
  assert.equal(clickPiece(level, b, 3, 0), null);
});

test('dragging a placed piece to an empty tile moves it there, keeping its orientation and starting branch', () => {
  const level = corridor({ grid: { w: 6, h: 4 } });
  let b = ok(placePiece(level, empty, 'curve', 2, 2));
  b = ok(placePiece(level, b, 'junction', 3, 2));
  const curve = at(b, 2, 2)!, junction = at(b, 3, 2)!;
  const flipped = flipBranch(level, b, 3, 2);
  if (flipped?.kind !== 'flipped') assert.fail('not flipped');
  b = flipped.build;

  const e = movePiece(level, b, { x: 2, y: 2 }, { x: 4, y: 3 });
  if (e?.kind !== 'moved') assert.fail(`not moved: ${JSON.stringify(e)}`);
  assert.equal(at(e.build, 2, 2), undefined);
  assert.deepEqual(at(e.build, 4, 3), { ...curve, x: 4, y: 3 });
  assert.deepEqual(piecesLeft(level, e.build), piecesLeft(level, b));
  assert.deepEqual(validateBuild(level, e.build), []);

  const j = movePiece(level, b, { x: 3, y: 2 }, { x: 1, y: 3 });
  if (j?.kind !== 'moved') assert.fail('junction not moved');
  assert.deepEqual(at(j.build, 1, 3), { ...junction, x: 1, y: 3, branch: 1 });
});

test('a move onto a taken or level-placed tile is refused; moving a locked piece is refused; nothing to move is ignored', () => {
  const level = corridor({
    grid: { w: 6, h: 4 },
    walls: [{ x: 5, y: 3 }],
    locked: [
      { lock: 'branch', piece: { kind: 'junction', x: 3, y: 1, stem: 'W', branches: ['N', 'S'], branch: 0 } },
      { lock: 'full', piece: { kind: 'link', x: 1, y: 2, sides: 'EW' } },
    ],
  });
  let b = ok(placePiece(level, empty, 'straight', 1, 0));
  b = ok(placePiece(level, b, 'straight', 2, 3));
  const kind = (e: Edit | null) => (e?.kind === 'refused' ? e.refusal.kind : e?.kind ?? null);
  const from = { x: 1, y: 0 };
  assert.equal(kind(movePiece(level, b, from, { x: 2, y: 3 })), 'taken');
  assert.equal(kind(movePiece(level, b, from, { x: 5, y: 3 })), 'level');
  assert.equal(kind(movePiece(level, b, from, { x: 4, y: 0 })), 'level');
  assert.equal(kind(movePiece(level, b, from, { x: 3, y: 1 })), 'locked');
  assert.equal(kind(movePiece(level, b, from, { x: 9, y: 9 })), 'offBoard');
  // Moving a locked piece is refused wherever it goes.
  assert.equal(kind(movePiece(level, b, { x: 3, y: 1 }, { x: 4, y: 3 })), 'locked');
  assert.equal(kind(movePiece(level, b, { x: 1, y: 2 }, { x: 4, y: 3 })), 'fixed');
  // A user, a model or an empty tile has nothing to move; letting go where it started changes nothing.
  assert.equal(movePiece(level, b, { x: 0, y: 0 }, { x: 4, y: 3 }), null);
  assert.equal(movePiece(level, b, { x: 3, y: 3 }, { x: 4, y: 3 }), null);
  assert.equal(movePiece(level, b, from, from), null);
});

test("the player's build is the sim's Build: legal, and a run wins on it", () => {
  const level = corridor();
  let b = empty;
  for (const x of [1, 2, 3]) b = ok(placePiece(level, b, 'straight', x, 0));
  assert.deepEqual(validateBuild(level, b), []);
  assert.equal(run(level, b).status, 'won');
});

// ── Strokes: one drag that lays links on the tiles it crosses ──
const path = (...tiles: [number, number][]) => tiles.map(([x, y]) => ({ x, y }));
const sides = (b: Build) => Object.fromEntries(b.pieces.map(p => [`${p.x},${p.y}`, p.kind === 'link' ? p.sides : 'junction']));

test('a stroke from a desk lays straights along a corridor and joins the model quietly', () => {
  const level = corridor();
  const s = drawLinks(level, empty, path([0, 0], [1, 0], [2, 0], [3, 0], [4, 0]));
  assert.deepEqual(sides(s.build), { '1,0': 'EW', '2,0': 'EW', '3,0': 'EW' });
  assert.equal(s.reach, 5);
  assert.equal(s.refusal, null);
  assert.deepEqual(validateBuild(level, s.build), []);
  assert.equal(run(level, s.build).status, 'won');
});

test('a turn in a stroke lays a curve, never a junction', () => {
  const level = corridor({ grid: { w: 5, h: 4 } });
  const s = drawLinks(level, empty, path([0, 0], [1, 0], [2, 0], [2, 1], [2, 2]));
  assert.deepEqual(sides(s.build), { '1,0': 'EW', '2,0': 'SW', '2,1': 'NS', '2,2': 'NS' });
  assert.deepEqual(piecesLeft(level, s.build), { straight: 17, curve: 19, junction: 5 });
});

test("a stroke's last tile turns towards an open end beside it", () => {
  const level = corridor({ models: [{ model: 'tuna', x: 2, y: 1 }] });
  const s = drawLinks(level, empty, path([0, 0], [1, 0], [2, 0]));
  assert.deepEqual(sides(s.build), { '1,0': 'EW', '2,0': 'SW' });
  assert.equal(run(level, s.build).status, 'won');
});

test('a stroke stops where the curve it needs has run out, with the exhausted toast on that tile', () => {
  const level = corridor({ grid: { w: 5, h: 4 }, pieces: { straight: 20, curve: 0, junction: 0 } });
  const s = drawLinks(level, empty, path([0, 0], [1, 0], [2, 0], [2, 1]));
  assert.deepEqual(sides(s.build), { '1,0': 'EW' });
  assert.equal(s.reach, 2);
  assert.deepEqual(s.refusal, { tile: { x: 2, y: 0 }, refusal: { kind: 'exhausted', message: 'No curves left. Right-click a placed one to free it.' } });
});

test('a stroke stops at a straight that has run out too', () => {
  const level = corridor({ pieces: { straight: 2, curve: 20, junction: 0 } });
  const s = drawLinks(level, empty, path([0, 0], [1, 0], [2, 0], [3, 0]));
  assert.deepEqual(sides(s.build), { '1,0': 'EW', '2,0': 'EW' });
  assert.equal(s.refusal?.refusal.kind, 'exhausted');
  assert.deepEqual(s.refusal?.tile, { x: 3, y: 0 });
});

test('a stroke into a tile that does not connect back is refused with that tile\'s reason', () => {
  const level = corridor({
    grid: { w: 5, h: 4 },
    walls: [{ x: 3, y: 0 }],
    locked: [
      { lock: 'branch', piece: { kind: 'junction', x: 2, y: 2, stem: 'W', branches: ['N', 'E'], branch: 0 } },
    ],
  });
  const wall = drawLinks(level, empty, path([0, 0], [1, 0], [2, 0], [3, 0], [4, 0]));
  assert.deepEqual(sides(wall.build), { '1,0': 'EW', '2,0': 'EW' });
  assert.equal(wall.reach, 3);
  assert.deepEqual(wall.refusal, { tile: { x: 3, y: 0 }, refusal: { kind: 'level', message: 'That tile is part of the level.' } });

  // The 🔒 junction's stem faces W, so entering it from the S is refused.
  const locked = drawLinks(level, empty, path([0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 3], [2, 2]));
  assert.equal(locked.refusal?.refusal.kind, 'locked');
  assert.deepEqual(locked.refusal?.tile, { x: 2, y: 2 });
  // Entering it by its stem joins it quietly.
  const joined = drawLinks(level, empty, path([0, 0], [1, 0], [1, 1], [1, 2], [2, 2]));
  assert.equal(joined.refusal, null);
  assert.deepEqual(sides(joined.build), { '1,0': 'SW', '1,1': 'NS', '1,2': 'NE' });

  // The player's own piece that doesn't face the stroke is taken.
  const across: Build = { pieces: [{ kind: 'link', x: 2, y: 1, sides: 'NS' }] };
  const taken = drawLinks(level, across, path([0, 0], [1, 0], [1, 1], [2, 1]));
  assert.equal(taken.refusal?.refusal.kind, 'taken');
});

test('a stroke starts on a desk or on an empty tile an open end points into; elsewhere the board pans', () => {
  const level = corridor({ grid: { w: 5, h: 4 }, walls: [{ x: 0, y: 3 }] });
  const b = ok(placePiece(level, empty, 'straight', 1, 0));
  assert.equal(canDrawFrom(level, b, { x: 0, y: 0 }), true);
  assert.equal(canDrawFrom(level, b, { x: 2, y: 0 }), true);
  assert.equal(canDrawFrom(level, b, { x: 2, y: 2 }), false);
  // Beside a model or a wall, or on a taken tile, nothing starts.
  assert.equal(canDrawFrom(level, b, { x: 4, y: 1 }), false);
  assert.equal(canDrawFrom(level, b, { x: 1, y: 3 }), false);
  assert.equal(canDrawFrom(level, b, { x: 1, y: 0 }), false);

  // From the tile in front of the straight's open end, the stroke carries the route on.
  const s = drawLinks(level, b, path([2, 0], [3, 0]));
  assert.deepEqual(sides(s.build), { '1,0': 'EW', '2,0': 'EW', '3,0': 'EW' });
  assert.equal(run(level, s.build).status, 'won');
});

test('a stroke from a desk that leaves to the side lays nothing; a stroke never lays a tile twice', () => {
  const level = corridor({ grid: { w: 5, h: 4 } });
  const side = drawLinks(level, empty, path([0, 0], [0, 1]));
  assert.deepEqual(side.build.pieces, []);
  assert.equal(side.reach, 1);
  const loop = drawLinks(level, empty, path([0, 0], [1, 0], [1, 1], [2, 1], [2, 0], [1, 0]));
  assert.equal(loop.reach, 5);
  assert.equal(loop.refusal, null);
  assert.deepEqual(Object.keys(sides(loop.build)).sort(), ['1,0', '1,1', '2,0', '2,1']);
});
