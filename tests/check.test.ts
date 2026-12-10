// Seam 2: the level check (`npm run check`) on edited copies of the shipped levels.
// Covers the briefing-deck rules (schema-valid, 1–3 cards, present on levels 1–9 and bonus levels,
// absent on 10) and that only levels numbered after the campaign are bonus levels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

/** Runs the level check on a copy of levels/ after `edit` changes the named level file. */
function checkWith(file: string, edit: (level: Record<string, unknown>) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'tracebound-check-'));
  cpSync(join(root, 'levels'), dir, { recursive: true });
  const name = readdirSync(dir).find(f => f.startsWith(file))!;
  const level = JSON.parse(readFileSync(join(dir, name), 'utf8'));
  edit(level);
  writeFileSync(join(dir, name), JSON.stringify(level));
  const r = spawnSync(process.execPath, [join(root, 'scripts', 'check-levels.ts')], {
    encoding: 'utf8', env: { ...process.env, TRACEBOUND_LEVELS: dir },
  });
  return { status: r.status, out: r.stdout + r.stderr };
}

const card = (illustration = 'gateway') => ({ heading: 'A heading', text: 'One sentence.', illustration });

test('the shipped levels pass the check', () => {
  const r = checkWith('01-', () => {});
  assert.equal(r.status, 0, r.out);
});

test('a level from 1 to 9 without a briefing deck fails the check', () => {
  const r = checkWith('04-', l => { delete l.deck; });
  assert.notEqual(r.status, 0);
  assert.match(r.out, /04-morning-standup\.json\n(.*\n)*? {2}✗ .*briefing deck/);
});

test('level 10 with a briefing deck fails the check', () => {
  const r = checkWith('10-', l => { l.deck = [card()]; });
  assert.notEqual(r.status, 0);
  assert.match(r.out, /10-black-friday\.json\n(.*\n)*? {2}✗ .*briefing deck/);
});

test('a briefing deck holds one to three cards', () => {
  assert.notEqual(checkWith('02-', l => { l.deck = []; }).status, 0);
  assert.notEqual(checkWith('02-', l => { l.deck = [card(), card(), card(), card()]; }).status, 0);
});

test("a card's illustration must be one the board renderer draws", () => {
  const r = checkWith('03-', l => { (l.deck as unknown[])[0] = card('no-such-art'); });
  assert.notEqual(r.status, 0);
  assert.match(r.out, /illustration/);
});

test("a card's text is one or two sentences", () => {
  const long = { ...card(), text: 'One. Two. Three.' };
  const r = checkWith('03-', l => { (l.deck as unknown[])[0] = long; });
  assert.notEqual(r.status, 0);
  assert.match(r.out, /sentences/);
});

test('a junction locked full fails the check: every locked junction takes its starting branch', () => {
  const r = checkWith('09-', l => {
    const locked = l.locked as { lock: string; piece: { kind: string } }[];
    locked.find(p => p.piece.kind === 'junction')!.lock = 'full';
  });
  assert.notEqual(r.status, 0);
  assert.match(r.out, /✗ .*junction .* can't be locked full/);
});

test('a campaign level marked as a bonus level fails the check', () => {
  const r = checkWith('04-', l => { l.bonus = true; });
  assert.notEqual(r.status, 0);
  assert.match(r.out, /04-morning-standup\.json\n(.*\n)*? {2}✗ .*bonus level/);
});

test('a level after the campaign that is not marked as a bonus level fails the check', () => {
  const r = checkWith('11-', l => { delete l.bonus; });
  assert.notEqual(r.status, 0);
  assert.match(r.out, /11-rush-hour\.json\n(.*\n)*? {2}✗ .*bonus level/);
});

test('a card that teaches a click needs a touchText, and the touchText says no click', () => {
  const noTouch = checkWith('02-', l => { delete (l.deck as Record<string, unknown>[])[0]!.touchText; });
  assert.notEqual(noTouch.status, 0);
  assert.match(noTouch.out, /02-fork-in-the-road\.json\n(.*\n)*? {2}✗ .*needs a touchText/);
  const clicky = checkWith('02-', l => { (l.deck as Record<string, unknown>[])[0]!.touchText = 'Click the pivot.'; });
  assert.notEqual(clicky.status, 0);
  assert.match(clicky.out, /✗ .*touchText mentions a click/);
});
