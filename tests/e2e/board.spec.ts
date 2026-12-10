// The board renderer and its camera, from the built file.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { Level } from '../../src/sim/level.gen.ts';
import { root, test, expect } from './built.ts';

const levelFiles = readdirSync(join(root, 'levels')).filter(f => /^\d\d-.*\.json$/.test(f)).sort();
const levels: Level[] = levelFiles.map(f => JSON.parse(readFileSync(join(root, 'levels', f), 'utf8')) as Level);

const open = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Level select' }).getByRole('button', { name }).click();

/** Opens a bonus level, first giving progress three stars on every campaign level so it is open. */
async function openBonus(page: Page, name: string) {
  await page.evaluate(ids => localStorage.setItem('tracebound.progress', JSON.stringify({
    version: 1, levels: Object.fromEntries(ids.map(id => [id, { stars: 3, deckSeen: true }])),
  })), levels.map(l => l.id));
  await page.reload();
  await page.getByRole('list', { name: 'Bonus levels' }).getByRole('button', { name }).click();
}

const board = (page: Page) => page.getByTestId('board-slot').getByRole('img', { name: 'Board' });
const num = async (page: Page, attr: string) => Number(await board(page).getAttribute(attr));

for (const level of levels) {
  test(`level ${level.id} draws every level-placed piece from its JSON`, async ({ page }) => {
    await (level.bonus ? openBonus : open)(page, level.name);
    const b = board(page);
    await expect(b).toBeVisible();
    const count = (kind: string) => b.locator(`[data-kind="${kind}"]`);
    const guardrails = level.guardrails ?? [];
    const locked = level.locked ?? [];
    await expect(count('user')).toHaveCount(level.users.length);
    await expect(count('model')).toHaveCount(level.models.length);
    await expect(count('virtual')).toHaveCount(level.virtualModels?.length ?? 0);
    await expect(count('mask')).toHaveCount(guardrails.filter(g => g.kind === 'mask').length);
    await expect(count('block')).toHaveCount(guardrails.filter(g => g.kind === 'block').length);
    await expect(count('wall')).toHaveCount(level.walls?.length ?? 0);
    await expect(count('link')).toHaveCount(locked.filter(l => l.piece.kind === 'link').length);
    await expect(count('junction')).toHaveCount(locked.filter(l => l.piece.kind === 'junction').length);
    await expect(b.locator('[data-locked]')).toHaveCount(locked.length);
    const placed = level.users.length + level.models.length + (level.virtualModels?.length ?? 0)
      + guardrails.length + (level.walls?.length ?? 0) + locked.length;
    await expect(count('empty')).toHaveCount(level.grid.w * level.grid.h - placed);
    for (const m of level.models) {
      await expect(b.locator(`[data-kind="model"][data-tile="${m.x},${m.y}"]`)).toHaveAttribute('data-model', m.model);
    }
    for (const u of level.users) await expect(b).toContainText(u.name);
  });
}

test('the 2D/3D switch flattens the board to top-down and back', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  const flat = page.getByRole('button', { name: '2D' });
  await expect(board(page)).toHaveAttribute('data-pitch', '40');
  await flat.click();
  await expect(board(page)).toHaveAttribute('data-pitch', '90');
  await page.getByRole('button', { name: '3D' }).click();
  await expect(board(page)).toHaveAttribute('data-pitch', '40');
  await expect(page.getByRole('button', { name: '2D' })).toBeVisible();
});

test('zoom buttons stop at 0.6x and 4x', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  for (let i = 0; i < 6; i++) await zoomIn.click();
  await expect(board(page)).toHaveAttribute('data-zoom', '4');
  const zoomOut = page.getByRole('button', { name: 'Zoom out' });
  for (let i = 0; i < 8; i++) await zoomOut.click();
  await expect(board(page)).toHaveAttribute('data-zoom', '0.6');
});

test('shift-drag and right-drag rotate and tilt within the half dome', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  const box = (await board(page).boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  // Several short drags inside the window add up to well past each limit.
  const drag = async (dx: number, dy: number, button: 'left' | 'right') => {
    for (let i = 0; i < 4; i++) {
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button });
      await page.mouse.move(cx + dx, cy + dy, { steps: 5 });
      await page.mouse.up({ button });
    }
  };
  await page.keyboard.down('Shift');
  await drag(200, 150, 'left');
  await page.keyboard.up('Shift');
  await expect(board(page)).toHaveAttribute('data-yaw', '-45');
  await expect(board(page)).toHaveAttribute('data-pitch', '90');
  await drag(-200, -150, 'right');
  await expect(board(page)).toHaveAttribute('data-yaw', '135');
  await expect(board(page)).toHaveAttribute('data-pitch', '6');
});

test('dragging pans and scrolling zooms towards the cursor', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  const b = board(page);
  const box = (await b.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const before = await b.getAttribute('viewBox');
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 80, cy + 40, { steps: 4 });
  await page.mouse.up();
  await expect(b).not.toHaveAttribute('viewBox', before!);
  await expect(b).toHaveAttribute('data-yaw', '45');
  await expect(b).toHaveAttribute('data-pitch', '40');

  // The tile under the cursor stays under the cursor while zooming.
  const px = box.x + box.width * 0.4, py = box.y + box.height * 0.5;
  const tileUnder = () => page.evaluate(([x, y]) =>
    document.elementsFromPoint(x!, y!).map(e => e.closest('[data-tile]')?.getAttribute('data-tile')).find(Boolean) ?? null, [px, py]);
  const t0 = await tileUnder();
  expect(t0).not.toBeNull();
  await page.mouse.move(px, py);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => num(page, 'data-zoom')).toBeGreaterThan(1);
  expect(await tileUnder()).toBe(t0);
});

test('a click on the compass resets the view', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: '2D' }).click();
  await expect(board(page)).toHaveAttribute('data-pitch', '90');
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(board(page)).toHaveAttribute('data-pitch', '40');
  await expect(board(page)).toHaveAttribute('data-yaw', '45');
  await expect(board(page)).toHaveAttribute('data-zoom', '1');
});

test('dragging the compass rotates the board', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  const c = (await page.getByRole('button', { name: 'Reset view' }).boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x - 40, c.y + c.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => num(page, 'data-yaw')).toBeGreaterThan(45);
});
