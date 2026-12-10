// Rule tests for the board's route colours: each user's route, followed from the desk through
// links, guardrails and junctions (on their current branch), takes the colour of the model it
// reaches, and a junction's other branch takes the colour of where it leads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeColours, type RouteColours } from '../src/board/routes.ts';
import type { SceneCell } from '../src/board/scene.ts';
import type { ModelId } from '../src/sim/level.gen.ts';

type Dir = 0 | 1 | 2 | 3;
const N = 0, E = 1, S = 2, W = 3;
const user = (facing: Dir): SceneCell => ({ kind: 'user', name: 'U', facing });
const model = (m: ModelId): SceneCell => ({ kind: 'model', model: m });
const link = (a: Dir, b: Dir): SceneCell => ({ kind: 'link', sides: [a, b], locked: null });
const junction = (stem: Dir, b0: Dir, b1: Dir, branch: 0 | 1 = 0): SceneCell => ({ kind: 'junction', stem, branches: [b0, b1], branch, locked: null });
const board = (cells: Record<string, SceneCell>) => new Map(Object.entries(cells));
/** The colour of one line on a tile: a pair of sides ("EW") or a single stub side ("W"). */
const at = (rc: RouteColours, tile: string, segment: string) => rc.get(tile)?.get(segment) ?? null;

test('a route from a desk to a model takes the model colour, desk stub to plinth stub', () => {
  const rc = routeColours(board({ '0,0': user(E), '1,0': link(E, W), '2,0': link(W, E), '3,0': model('tuna') }));
  assert.equal(at(rc, '0,0', 'E'), 'tuna');
  assert.equal(at(rc, '1,0', 'EW'), 'tuna');
  assert.equal(at(rc, '2,0', 'EW'), 'tuna');
  assert.equal(at(rc, '3,0', 'W'), 'tuna');
});

test('each model colours its own route: Slopus, Sock and Tuna', () => {
  for (const m of ['slopus', 'sock', 'tuna'] as const) {
    const rc = routeColours(board({ '0,0': user(S), '0,1': link(N, E), '1,1': model(m) }));
    assert.equal(at(rc, '0,1', 'NE'), m, m);
  }
});

test('a route through guardrails to a virtual model takes the primary model colour', () => {
  const rc = routeColours(board({
    '0,0': user(E), '1,0': { kind: 'mask' }, '2,0': { kind: 'block' },
    '3,0': { kind: 'virtual', name: 'v', primary: 'slopus', fallback: 'tuna' },
  }));
  assert.equal(at(rc, '1,0', 'EW'), 'slopus');
  assert.equal(at(rc, '2,0', 'EW'), 'slopus');
  assert.equal(at(rc, '3,0', 'W'), 'slopus');
});

// Sam at 0,1 facing E, a junction at 1,1 (stem W, branches N then S), Slopus above, Tuna below.
const fork = (branch: 0 | 1) => board({
  '0,1': user(E), '1,1': junction(W, N, S, branch),
  '1,0': link(S, E), '2,0': model('slopus'),
  '1,2': link(N, E), '2,2': model('tuna'),
});

test('a junction sends the route down its starting branch, and its other branch takes where that leads', () => {
  const rc = routeColours(fork(0));
  assert.equal(at(rc, '0,1', 'E'), 'slopus');
  assert.equal(at(rc, '1,1', 'NW'), 'slopus');
  assert.equal(at(rc, '1,0', 'ES'), 'slopus');
  assert.equal(at(rc, '1,1', 'SW'), 'tuna');
  assert.equal(at(rc, '1,2', 'NE'), 'tuna');
});

test('flipping the starting branch recolours the route', () => {
  const rc = routeColours(fork(1));
  assert.equal(at(rc, '0,1', 'E'), 'tuna');
  assert.equal(at(rc, '1,1', 'SW'), 'tuna');
  assert.equal(at(rc, '1,1', 'NW'), 'slopus');
});

test('during a run the junction\'s current branch decides, not its starting one', () => {
  const rc = routeColours(fork(0), new Map([['1,1', 1]]));
  assert.equal(at(rc, '0,1', 'E'), 'tuna');
});

test('a route that dead-ends, misaligns or runs back into a desk stays neutral', () => {
  const dead = routeColours(board({ '0,0': user(E), '1,0': link(E, W), '3,0': model('tuna') }));
  assert.equal(at(dead, '0,0', 'E'), null);
  assert.equal(at(dead, '1,0', 'EW'), null);
  const misaligned = routeColours(board({ '0,0': user(E), '1,0': link(N, S), '2,0': model('tuna') }));
  assert.equal(at(misaligned, '0,0', 'E'), null);
  assert.equal(at(misaligned, '1,0', 'NS'), null);
  const back = routeColours(board({
    '0,0': user(S), '0,1': junction(N, E, S), '1,1': link(W, S), '1,2': link(N, W), '0,2': link(E, N),
  }));
  assert.equal(at(back, '0,1', 'NE'), null);
  assert.equal(at(back, '1,1', 'SW'), null);
});

test('a junction branch that leads nowhere stays neutral while the other keeps its colour', () => {
  const cells = fork(0);
  cells.delete('2,2');
  const rc = routeColours(cells);
  assert.equal(at(rc, '1,1', 'NW'), 'slopus');
  assert.equal(at(rc, '1,1', 'SW'), null);
  assert.equal(at(rc, '1,2', 'NE'), null);
});

test('a piece no route reaches stays neutral', () => {
  const rc = routeColours(board({ '0,0': user(E), '1,0': link(E, W), '2,0': model('tuna'), '1,2': link(E, W) }));
  assert.equal(at(rc, '1,2', 'EW'), null);
});
