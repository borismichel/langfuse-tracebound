// Building the board in planning, from the built file: the piece list, drops, strokes, rotation, removal,
// refusals, undo and redo, and Reset. Level 1: Priya at 0,1 and Max at 0,3 face E; Sock at 8,0, Tuna at 8,4.
import type { Page } from '@playwright/test';
import { test, expect } from './built.ts';

const board = (page: Page) => page.getByTestId('board-slot').getByRole('img', { name: 'Board' });
const pieces = (page: Page) => page.getByRole('region', { name: 'Pieces' });
const row = (page: Page, shape: string) => pieces(page).getByRole('button', { name: new RegExp(`^${shape}`) });
const tile = (page: Page, x: number, y: number) => board(page).locator(`[data-tile="${x},${y}"][data-kind]`);
const toast = (page: Page) => page.getByTestId('board-slot').getByRole('status');

/** The page point over a tile's top. Read in one go: the board redraws its SVG every animated frame. */
async function centre(page: Page, x: number, y: number) {
  const handle = await page.waitForFunction(key => {
    const r = document.querySelector(`[data-testid="board-slot"] svg [data-tile="${key}"][data-kind]`)?.getBoundingClientRect();
    return r && r.width > 0 ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, `${x},${y}`);
  return (await handle.jsonValue())!;
}

/** Drag a shape from the piece list and let go over a tile, or at a page point. */
async function drop(page: Page, shape: string, to: { x: number; y: number }) {
  const from = (await row(page, shape).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}
const dropOn = async (page: Page, shape: string, x: number, y: number) => drop(page, shape, await centre(page, x, y));
/** A point on a tile's top away from its centre (and a junction's pivot): its left corner, a little inside. */
async function offPivot(page: Page, x: number, y: number) {
  const handle = await page.waitForFunction(key => {
    const r = document.querySelector(`[data-testid="board-slot"] svg [data-tile="${key}"][data-kind]`)?.getBoundingClientRect();
    return r && r.width > 0 ? { x: r.x + r.width * .22, y: r.y + r.height / 2 } : null;
  }, `${x},${y}`);
  return (await handle.jsonValue())!;
}
const xy = (p: { x: number; y: number }) => [p.x, p.y] as const;
/** Press at one page point and let go at another. */
async function dragBetween(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}
const clickTile = async (page: Page, x: number, y: number, button: 'left' | 'right' = 'left') => {
  const c = await centre(page, x, y);
  await page.mouse.click(c.x, c.y, { button });
};

test.beforeEach(async ({ page }) => {
  await page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: 'Hello, Gateway' }).click();
  await expect(board(page)).toBeVisible();
});

test('the piece list counts each shape from the allowance, and an empty row explains itself', async ({ page }) => {
  await expect(pieces(page).getByRole('heading', { name: 'Pieces' })).toBeVisible();
  await expect(row(page, 'straight')).toContainText('×13');
  await expect(row(page, 'curve')).toContainText('×5');
  await expect(row(page, 'junction')).toContainText('×0');
  await expect(row(page, 'junction')).toHaveAttribute('data-empty', 'true');
  await expect(row(page, 'straight')).not.toHaveAttribute('data-empty');
  await row(page, 'junction').click();
  await expect(toast(page)).toHaveText('No junctions left. Right-click a placed one to free it.');
});

test('place, rotate, remove and undo on level 1', async ({ page }) => {
  // Drop: a straight in front of Priya turns to meet her, with a preview on the way.
  const from = (await row(page, 'straight').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const to = await centre(page, 1, 1);
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await expect(board(page).locator('[data-preview="1,1"]')).toHaveCount(1);
  await page.mouse.up();
  await expect(board(page).locator('[data-preview]')).toHaveCount(0);
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'link');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', 'EW');
  await expect(row(page, 'straight')).toContainText('×12');

  // Rotate: a click turns a straight between its 2 orientations.
  await clickTile(page, 1, 1);
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', 'NS');

  // Undo and redo the rotation.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', 'EW');
  await page.keyboard.press('Shift+ControlOrMeta+z');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', 'NS');

  // Remove: a right-click frees the piece, with "+1 straight".
  await clickTile(page, 1, 1, 'right');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'empty');
  await expect(board(page)).toContainText('+1 straight');
  await expect(row(page, 'straight')).toContainText('×13');

  // Undo brings it back as it was; undoing everything empties the board.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', 'NS');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'empty');
  await expect(row(page, 'straight')).toContainText('×13');
});

test('taken and level-placed tiles refuse a drop with a red ring and a toast; off the board cancels', async ({ page }) => {
  await dropOn(page, 'straight', 1, 1);
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'link');
  await dropOn(page, 'curve', 1, 1);
  await expect(toast(page)).toHaveText('That tile is taken. Right-click its piece to free it.');
  await expect(board(page).locator('[data-mark="1,1"]')).toHaveCount(1);
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', 'EW');

  await dropOn(page, 'straight', 8, 4);
  await expect(toast(page)).toHaveText('That tile is part of the level.');
  await expect(row(page, 'straight')).toContainText('×12');

  // Letting go outside the board, over the request list, cancels the drop.
  const requests = (await page.getByTestId('board-slot').boundingBox())!;
  await drop(page, 'curve', { x: requests.x - 40, y: requests.y + requests.height / 2 });
  await expect(row(page, 'curve')).toContainText('×5');
  await expect(board(page).locator('[data-kind="link"]')).toHaveCount(1);
});

test('Reset clears the board as one undoable step', async ({ page }) => {
  await dropOn(page, 'straight', 1, 1);
  await dropOn(page, 'straight', 2, 1);
  await expect(row(page, 'straight')).toContainText('×11');
  await pieces(page).getByRole('button', { name: 'Reset' }).click();
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'empty');
  await expect(tile(page, 2, 1)).toHaveAttribute('data-kind', 'empty');
  await expect(row(page, 'straight')).toContainText('×13');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'link');
  await expect(tile(page, 2, 1)).toHaveAttribute('data-kind', 'link');
});

test('a 🔒 junction refuses removal and moving, but a click anywhere on it sets its starting branch; Reset puts it back', async ({ page }) => {
  await page.getByRole('complementary', { name: 'Campaign' }).getByRole('button', { name: /Legacy Config/ }).click();
  // Every locked junction takes a starting branch; use the one on Hana's own line.
  await expect(board(page).locator('[data-kind="junction"][data-locked="branch"]')).toHaveCount(3);
  const locked = board(page).locator('[data-kind="junction"][data-locked="branch"][data-tile="2,3"]');
  const key = (await locked.getAttribute('data-tile'))!;
  const [x, y] = key.split(',').map(Number) as [number, number];
  const before = await locked.getAttribute('data-branch');

  await clickTile(page, x, y, 'right');
  await expect(toast(page)).toHaveText('Locked by the level. Click it to set its starting branch.');
  await expect(board(page).locator(`[data-mark="${key}"]`)).toHaveCount(1);
  await expect(locked).toHaveAttribute('data-branch', before!);
  // Let the shake and the red ring settle before aiming at the tile again.
  await expect(board(page).locator('[data-mark]')).toHaveCount(0);

  // A click off the pivot, near the tile's left corner, flips the starting branch.
  await page.mouse.click(...xy(await offPivot(page, x, y)));
  await expect(locked).not.toHaveAttribute('data-branch', before!);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(locked).toHaveAttribute('data-branch', before!);
  await page.keyboard.press('Shift+ControlOrMeta+z');
  await expect(locked).not.toHaveAttribute('data-branch', before!);

  // The pivot still flips it too.
  const pivot = await (await page.waitForFunction(k => {
    const r = document.querySelector(`[data-pivot="${k}"]`)?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, key)).jsonValue();
  await page.mouse.click(pivot!.x, pivot!.y);
  await expect(locked).toHaveAttribute('data-branch', before!);
  await page.mouse.click(pivot!.x, pivot!.y);
  await expect(locked).not.toHaveAttribute('data-branch', before!);

  // Dragging it is refused, and it stays put.
  await dragBetween(page, await offPivot(page, x, y), await centre(page, x - 1, y));
  await expect(toast(page)).toHaveText('Locked by the level. Click it to set its starting branch.');
  await expect(locked).toHaveAttribute('data-tile', key);
  await expect(locked).not.toHaveAttribute('data-branch', before!);

  await pieces(page).getByRole('button', { name: 'Reset' }).click();
  await expect(locked).toHaveAttribute('data-branch', before!);
});

test('clicking an empty tile offers a bubble per shape; picking one places it as a drop would', async ({ page }) => {
  const bubbles = page.getByRole('group', { name: 'Place a piece' });
  await expect(bubbles).toHaveCount(0);
  await clickTile(page, 1, 1);
  await expect(bubbles).toBeVisible();
  await expect(bubbles.getByRole('button')).toHaveCount(3);
  // Level 1 allows no junctions: its bubble is faded and only explains itself.
  const junction = bubbles.getByRole('button', { name: /^junction/ });
  await expect(junction).toHaveAttribute('data-empty', 'true');
  await junction.click();
  await expect(toast(page)).toHaveText('No junctions left. Right-click a placed one to free it.');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'empty');

  await bubbles.getByRole('button', { name: /^straight/ }).click();
  await expect(bubbles).toHaveCount(0);
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'link');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', 'EW');
  await expect(row(page, 'straight')).toContainText('×12');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'empty');

  // Escape closes them, and so does a click elsewhere.
  await clickTile(page, 2, 2);
  await expect(bubbles).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bubbles).toHaveCount(0);
  await clickTile(page, 2, 2);
  await expect(bubbles).toBeVisible();
  await pieces(page).getByRole('heading', { name: 'Pieces' }).click();
  await expect(bubbles).toHaveCount(0);

  // A level-placed tile offers nothing.
  await clickTile(page, 8, 4);
  await expect(bubbles).toHaveCount(0);
});

test('dragging a placed piece moves it to an empty tile as one undo step; dragging the empty board still pans', async ({ page }) => {
  await dropOn(page, 'curve', 1, 1);
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'link');
  const sides = (await tile(page, 1, 1).getAttribute('data-sides'))!;
  await dragBetween(page, await centre(page, 1, 1), await centre(page, 3, 2));
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'empty');
  await expect(tile(page, 3, 2)).toHaveAttribute('data-kind', 'link');
  await expect(tile(page, 3, 2)).toHaveAttribute('data-sides', sides);
  await expect(row(page, 'curve')).toContainText('×4');

  // Onto a taken tile it is refused and stays.
  await dropOn(page, 'straight', 4, 2);
  await dragBetween(page, await centre(page, 3, 2), await centre(page, 4, 2));
  await expect(toast(page)).toHaveText('That tile is taken. Right-click its piece to free it.');
  await expect(tile(page, 3, 2)).toHaveAttribute('data-sides', sides);

  // Undo takes back the straight, then the move.
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 3, 2)).toHaveAttribute('data-kind', 'empty');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', sides);

  const svg = page.getByTestId('board-slot').locator('svg.board-svg');
  const view = (await svg.getAttribute('viewBox'))!;
  await dragBetween(page, await centre(page, 5, 3), await centre(page, 6, 4));
  await expect(svg).not.toHaveAttribute('viewBox', view);
  await expect(page.getByRole('group', { name: 'Place a piece' })).toHaveCount(0);
});

/** Press on the first tile and drag through each of the others in turn, then let go. */
async function stroke(page: Page, ...tiles: [number, number][]) {
  const [first, ...rest] = tiles;
  await page.mouse.move(...xy(await centre(page, ...first!)));
  await page.mouse.down();
  for (const t of rest) await page.mouse.move(...xy(await centre(page, ...t)), { steps: 6 });
  await page.mouse.up();
}

test("a stroke from Priya's desk lays straights and a curve where it turns, as one undo step", async ({ page }) => {
  // Out to 4,1, back over it to 3,1, then down: 4,1 is taken up again, and the turn at 3,1 is a curve.
  await stroke(page, [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [3, 1], [3, 2]);
  await expect(tile(page, 1, 1)).toHaveAttribute('data-sides', 'EW');
  await expect(tile(page, 2, 1)).toHaveAttribute('data-sides', 'EW');
  await expect(tile(page, 3, 1)).toHaveAttribute('data-sides', 'SW');
  await expect(tile(page, 3, 2)).toHaveAttribute('data-sides', 'NS');
  await expect(tile(page, 4, 1)).toHaveAttribute('data-kind', 'empty');
  await expect(board(page).locator('[data-kind="junction"]')).toHaveCount(0);
  await expect(row(page, 'straight')).toContainText('×10');
  await expect(row(page, 'curve')).toContainText('×4');

  // A second stroke carries the route on from the tile its open end points into.
  await stroke(page, [3, 3], [3, 4]);
  await expect(tile(page, 3, 3)).toHaveAttribute('data-sides', 'NS');
  await expect(tile(page, 3, 4)).toHaveAttribute('data-kind', 'link');

  // Each stroke is one undo step.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 3, 3)).toHaveAttribute('data-kind', 'empty');
  await expect(tile(page, 3, 2)).toHaveAttribute('data-sides', 'NS');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(board(page).locator('[data-kind="link"]')).toHaveCount(0);
  await expect(row(page, 'straight')).toContainText('×13');
  await expect(row(page, 'curve')).toContainText('×5');
});

test('a stroke stops at a taken or level-placed tile with its refusal, and where the curves run out', async ({ page }) => {
  // A straight turned across Priya's lane at 3,1 is taken: the stroke stops in front of it.
  await dropOn(page, 'straight', 3, 1);
  await clickTile(page, 3, 1);
  await expect(tile(page, 3, 1)).toHaveAttribute('data-sides', 'NS');
  await stroke(page, [0, 1], [1, 1], [2, 1], [3, 1], [4, 1]);
  await expect(toast(page)).toHaveText('That tile is taken. Right-click its piece to free it.');
  await expect(board(page).locator('[data-mark="3,1"]')).toHaveCount(1);
  await expect(tile(page, 2, 1)).toHaveAttribute('data-sides', 'EW');
  await expect(tile(page, 4, 1)).toHaveAttribute('data-kind', 'empty');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 1, 1)).toHaveAttribute('data-kind', 'empty');

  // Into the side of Max's desk is part of the level.
  await stroke(page, [0, 1], [1, 1], [1, 2], [0, 2], [0, 3]);
  await expect(toast(page)).toHaveText('That tile is part of the level.');
  await expect(tile(page, 0, 2)).toHaveAttribute('data-kind', 'link');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(tile(page, 0, 2)).toHaveAttribute('data-kind', 'empty');

  // Level 1 has 5 curves: lay them far from Max's lane, then a stroke that turns stops before the turn.
  for (const x of [3, 4, 5, 6, 7]) await dropOn(page, 'curve', x, 0);
  await expect(row(page, 'curve')).toContainText('×0');
  await stroke(page, [0, 3], [1, 3], [2, 3], [2, 2]);
  await expect(toast(page)).toHaveText('No curves left. Right-click a placed one to free it.');
  await expect(tile(page, 1, 3)).toHaveAttribute('data-sides', 'EW');
  await expect(tile(page, 2, 3)).toHaveAttribute('data-kind', 'empty');
  await expect(tile(page, 2, 2)).toHaveAttribute('data-kind', 'empty');
});

test('a stroke hint shows on a tile a stroke can start from, and nowhere a drag pans', async ({ page }) => {
  const svg = page.getByTestId('board-slot').locator('svg.board-svg');
  const hint = board(page).locator('[data-hint]');
  const cursor = () => svg.evaluate(el => getComputedStyle(el).cursor);

  // Over Priya's desk, the hint sits on the tile in front of it, turned to meet her.
  await page.mouse.move(...xy(await centre(page, 0, 1)));
  await expect(board(page).locator('[data-hint="1,1"]')).toHaveCount(1);
  await expect(board(page).locator('[data-hint="1,1"][data-sides="EW"]')).toHaveCount(1);
  expect(await cursor()).toBe('crosshair');
  await page.mouse.move(...xy(await centre(page, 1, 1)));
  await expect(board(page).locator('[data-hint="1,1"]')).toHaveCount(1);

  // The empty board, where a drag pans, shows nothing.
  await page.mouse.move(...xy(await centre(page, 5, 3)));
  await expect(hint).toHaveCount(0);
  expect(await cursor()).toBe('grab');

  // After a stroke the hint moves on to the tile its open end points into; placed pieces show none.
  await stroke(page, [0, 1], [1, 1], [2, 1]);
  await page.mouse.move(...xy(await centre(page, 2, 1)));
  await expect(hint).toHaveCount(0);
  await page.mouse.move(...xy(await centre(page, 3, 1)));
  await expect(board(page).locator('[data-hint="3,1"]')).toHaveCount(1);

  // Opening the piece bubbles hides it.
  await clickTile(page, 3, 1);
  await expect(page.getByRole('group', { name: 'Place a piece' })).toBeVisible();
  await expect(hint).toHaveCount(0);
});
