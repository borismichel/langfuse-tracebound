// Route colours and connected lines on the board, from the built file. Level 2: Sam at 0,2 faces E;
// the intended build runs a straight line to a junction at 5,2 (stem W, starting branch N), whose
// N branch curves to Slopus at 8,1 and whose S branch curves to Tuna at 8,3.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { Build } from '../../src/sim/level.gen.ts';
import { root, test, expect } from './built.ts';

const board = (page: Page) => page.getByTestId('board-slot').getByRole('img', { name: 'Board' });
const tile = (page: Page, x: number, y: number) => board(page).locator(`[data-tile="${x},${y}"][data-kind]`);
const intended = (JSON.parse(readFileSync(join(root, 'levels', '02-fork-in-the-road.json'), 'utf8')) as { solutions: { build: Build }[] }).solutions[0]!.build;

/** Puts a build on the open level's board in planning, through the dev hook. */
const plan = (page: Page, build: Build) =>
  page.evaluate(b => (window as unknown as { tracebound: { plan(b: Build): void } }).tracebound.plan(b), build);

/** The screen points where each line on a tile ends, read in one go (the board redraws every animated frame). */
const lineEnds = (page: Page, keys: string[]) => page.evaluate(keys => keys.map(key => {
  const paths = [...document.querySelectorAll<SVGPathElement>(`[data-testid="board-slot"] svg [data-tile="${key}"][data-kind] path[data-line]`)];
  return paths.flatMap(path => {
    const m = path.getScreenCTM()!, len = path.getTotalLength();
    return [0, len].map(at => { const p = path.getPointAtLength(at).matrixTransform(m); return { x: p.x, y: p.y }; });
  });
}), keys);

/** The gap in screen pixels between the nearest ends of two tiles' lines. */
async function gap(page: Page, a: string, b: string) {
  const [ea, eb] = await lineEnds(page, [a, b]);
  return Math.min(...ea!.flatMap(p => eb!.map(q => Math.hypot(p.x - q.x, p.y - q.y))));
}

test.beforeEach(async ({ page }) => {
  await page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: 'Fork in the Road' }).click();
  await expect(board(page)).toBeVisible();
});

test('every line on a route wears the colour of the model it reaches, and the other branch of where it leads', async ({ page }) => {
  await expect(tile(page, 0, 2)).toHaveAttribute('data-route', 'none');
  await plan(page, intended);
  for (const [x, y] of [[0, 2], [1, 2], [4, 2], [5, 2], [5, 1], [7, 1]] as const) await expect(tile(page, x, y)).toHaveAttribute('data-route', 'slopus');
  await expect(tile(page, 5, 2)).toHaveAttribute('data-route-off', 'tuna');
  for (const [x, y] of [[5, 3], [7, 3]] as const) await expect(tile(page, x, y)).toHaveAttribute('data-route', 'tuna');
});

test('flipping the starting branch recolours the route at once', async ({ page }) => {
  await plan(page, intended);
  const pivot = board(page).locator('[data-pivot="5,2"]');
  const box = (await pivot.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(tile(page, 5, 2)).toHaveAttribute('data-branch', 'S');
  await expect(tile(page, 1, 2)).toHaveAttribute('data-route', 'tuna');
  await expect(tile(page, 5, 2)).toHaveAttribute('data-route-off', 'slopus');
});

test('a route that reaches no model stays neutral, drawn grey rather than Sock black', async ({ page }) => {
  await plan(page, { pieces: intended.pieces.slice(0, 3) });
  await expect(tile(page, 1, 2)).toHaveAttribute('data-route', 'none');
  await expect(tile(page, 1, 2).locator('path[data-line]').first()).toHaveAttribute('stroke', '#A3A39C');
});

test('adjacent lines meet across the tile border, in 3D and top-down', async ({ page }) => {
  await plan(page, intended);
  await expect(tile(page, 7, 1)).toHaveAttribute('data-route', 'slopus');
  const pairs = [['0,2', '1,2'], ['1,2', '2,2'], ['4,2', '5,2'], ['5,2', '5,1'], ['5,1', '6,1'], ['7,1', '8,1']] as const;
  for (const [a, b] of pairs) expect(await gap(page, a, b), `${a} → ${b}`).toBeLessThan(1);
  await page.getByRole('button', { name: '2D' }).click();
  await expect(board(page)).toHaveAttribute('data-pitch', '90');
  for (const [a, b] of pairs) expect(await gap(page, a, b), `${a} → ${b} top-down`).toBeLessThan(1);
});

test('lines that don\'t open onto each other keep the gap between tiles', async ({ page }) => {
  await plan(page, { pieces: [{ kind: 'link', x: 1, y: 2, sides: 'EW' }, { kind: 'link', x: 2, y: 2, sides: 'NE' }] });
  await expect(tile(page, 2, 2)).toHaveAttribute('data-kind', 'link');
  expect(await gap(page, '1,2', '2,2')).toBeGreaterThan(2);
});
