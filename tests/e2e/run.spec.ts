// Running a level, from the built file: Run locks the build, pause and speed, live chips, chats and
// traces, the win card with the sim's stars, progress kept across a reload, and Back to planning.
// Level 1: Priya at 0,1 and Max at 0,3 face E; Sock at 8,0, Tuna at 8,4; walls on row 2 from x=6.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, openFromMenu, root } from './built.ts';

const board = (page: Page) => page.getByTestId('board-slot').getByRole('img', { name: 'Board' });
const pieces = (page: Page) => page.getByRole('region', { name: 'Pieces' });
const row = (page: Page, shape: string) => pieces(page).getByRole('button', { name: new RegExp(`^${shape}`) });
const tile = (page: Page, x: number, y: number) => board(page).locator(`[data-tile="${x},${y}"][data-kind]`);
const chats = (page: Page) => page.getByRole('region', { name: 'Incoming requests' }).getByRole('listitem');
const button = (page: Page, name: string) => page.getByRole('banner').getByRole('button', { name, exact: true });

/** The page point over a tile's top. Read in one go: the board redraws its SVG every animated frame. */
async function centre(page: Page, x: number, y: number) {
  const handle = await page.waitForFunction(key => {
    const r = document.querySelector(`[data-testid="board-slot"] svg [data-tile="${key}"][data-kind]`)?.getBoundingClientRect();
    return r && r.width > 0 ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, `${x},${y}`);
  return (await handle.jsonValue())!;
}

/** Drags a shape onto a tile, then clicks it round until its link has the sides wanted. */
async function place(page: Page, x: number, y: number, sides: string) {
  const shape = sides === 'EW' || sides === 'NS' ? 'straight' : 'curve';
  const from = (await row(page, shape).boundingBox())!;
  const to = await centre(page, x, y);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await expect(tile(page, x, y)).toHaveAttribute('data-kind', 'link');
  for (let i = 0; i < 4 && (await tile(page, x, y).getAttribute('data-sides')) !== sides; i++) {
    const c = await centre(page, x, y);
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(50);
  }
  await expect(tile(page, x, y)).toHaveAttribute('data-sides', sides);
}

/** Level 1's reference build: Priya along row 1 and up to Sock, Max along row 3 and down to Tuna. */
async function buildLevel1(page: Page) {
  for (const y of [1, 3]) for (let x = 1; x <= 5; x++) await place(page, x, y, 'EW');
  await place(page, 6, 1, 'NW');
  await place(page, 6, 0, 'ES');
  await place(page, 7, 0, 'EW');
  await place(page, 6, 3, 'SW');
  await place(page, 6, 4, 'NE');
  await place(page, 7, 4, 'EW');
}

test.beforeEach(async ({ page }) => {
  await page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: 'Hello, Gateway' }).click();
  await expect(board(page)).toBeVisible();
});

test('level 1 runs to a win with the sim\'s stars, kept after a reload', async ({ page }) => {
  await buildLevel1(page);
  await button(page, 'Run').click();

  // The run locks building, and pause holds the clock.
  await expect(pieces(page).getByRole('button', { name: 'Reset' })).toBeDisabled();
  await expect(chats(page).nth(0)).toHaveAttribute('data-sent', 'true');
  await button(page, 'Pause').click();
  const held = await page.getByTestId('latency-gauge').textContent();
  await page.waitForTimeout(1200);
  await expect(page.getByTestId('latency-gauge')).toHaveText(held!);
  await button(page, 'Resume').click();
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
  await expect(page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' })).toHaveAttribute('aria-pressed', 'true');

  // Traces open as requests are sent; the gauges follow the run.
  await expect(page.getByTestId('trace-item')).toHaveCount(2);
  const card = page.getByRole('dialog', { name: 'Level solved' });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByRole('img', { name: '3 of 3 stars' })).toBeVisible();
  await expect(page.getByTestId('latency-gauge')).toHaveText('Latency t11 target t11');
  await expect(page.getByTestId('budget-gauge')).toHaveText('Budget $3 of $10');
  await expect(page.getByTestId('resolved-gauge')).toHaveText('Resolved 2 of 2');

  // Answered chats never fold: the input stays, and the output answers it in the model's colour.
  await expect(chats(page).nth(0)).toContainText('Priya');
  await expect(chats(page).nth(0).getByTestId('chat-output')).toContainText('React Strict Mode');
  await expect(chats(page).nth(0).locator('.chat-answer')).toHaveClass(/chat-answer-sock/);
  await expect(chats(page).nth(0).getByTestId('chat-status')).toHaveText('answered');

  // Back to planning keeps the build.
  await card.getByRole('button', { name: 'Back to planning' }).click();
  await expect(card).toHaveCount(0);
  await expect(pieces(page).getByRole('button', { name: 'Reset' })).toBeEnabled();
  await expect(tile(page, 6, 0)).toHaveAttribute('data-sides', 'ES');
  await expect(page.getByTestId('latency-gauge')).toHaveText('Latency t0 target t11');
  await expect(button(page, 'Run')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: 'Hello, Gateway' })
    .getByTestId('best-stars')).toHaveAttribute('aria-label', 'Best 3 of 3 stars');
});

test('during an outage the model\'s cap greys and its chip says when it is back', async ({ page }) => {
  // Level 8: Sock is down from t10 up to t17. Its reference build routes around the window.
  const level = JSON.parse(readFileSync(join(root, 'levels', '08-sock-is-down.json'), 'utf8')) as { solutions: { build: unknown }[] };
  await openFromMenu(page, /Sock Is Down/);
  await expect(page.getByTestId('outage-chip')).toHaveText('Sock down t10–t16');
  await page.waitForFunction(() => (window as unknown as { tracebound?: { level: number } }).tracebound?.level === 8);
  await page.evaluate(build => (window as unknown as { tracebound: { run(b: unknown): void } }).tracebound.run(build), level.solutions[0]!.build);
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
  await expect(page.getByTestId('outage-chip')).toHaveText('Sock down until t17', { timeout: 15_000 });
  await expect(board(page).locator('[data-model="sock"]')).toHaveAttribute('data-down', 'true');
  await expect(page.getByTestId('outage-chip')).toHaveText('Sock down t10–t16', { timeout: 15_000 });
  await expect(board(page).locator('[data-model="sock"]')).not.toHaveAttribute('data-down');
});

test('a failed run stops and offers Back to planning', async ({ page }) => {
  // An empty board: Priya's request runs off the end of her desk's link on tick 1.
  await button(page, 'Run').click();
  await expect(button(page, 'Back to planning')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Level solved' })).toHaveCount(0);
  await expect(page.getByTestId('latency-gauge')).toHaveText('Latency t1 target t11');
  await button(page, 'Back to planning').click();
  await expect(button(page, 'Run')).toBeVisible();
});

test('an over-provisioned answer floats a plain "+$n" and answers in the colour of the model that answered', async ({ page }) => {
  // Level 1's pressure build "both to Sock": Max's small request is answered by Sock.
  const level = JSON.parse(readFileSync(join(root, 'levels', '01-hello-gateway.json'), 'utf8')) as { pressure: { name: string; build: unknown }[] };
  await page.waitForFunction(() => (window as unknown as { tracebound?: { level: number } }).tracebound?.level === 1);
  // The board redraws every frame, so collect each floating label as it appears.
  await page.evaluate(() => {
    const seen = new Set<string>();
    (window as unknown as { floats: Set<string> }).floats = seen;
    new MutationObserver(() => {
      for (const f of document.querySelectorAll('[data-float]')) seen.add(f.textContent ?? '');
    }).observe(document.body, { childList: true, subtree: true });
  });
  const build = level.pressure.find(p => p.name === 'both to Sock')!.build;
  await page.evaluate(b => (window as unknown as { tracebound: { run(b: unknown): void } }).tracebound.run(b), build);
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
  await expect(page.getByRole('dialog', { name: 'Level solved' })).toBeVisible({ timeout: 15_000 });
  // Max's small request needs Tuna; Sock answers it, so the answer is Sock black.
  await expect(chats(page).nth(1).getByTestId('needed-model')).toHaveText('Tuna');
  await expect(chats(page).nth(1).locator('.chat-answer')).toHaveClass(/chat-answer-sock/);
  await expect(chats(page).nth(1).getByTestId('chat-status')).toHaveText('answered, over-provisioned');
  const floats = await page.evaluate(() => [...(window as unknown as { floats: Set<string> }).floats]);
  expect(floats.filter(f => f.startsWith('+$'))).toEqual(['+$2']);
  expect(floats.join(' ')).not.toContain('💸');
});

/** Runs level 1's reference build through the dev hook at 2x, and waits for the win card. */
async function winLevel1(page: Page) {
  const level = JSON.parse(readFileSync(join(root, 'levels', '01-hello-gateway.json'), 'utf8')) as { solutions: { build: unknown }[] };
  await page.waitForFunction(() => (window as unknown as { tracebound?: { level: number } }).tracebound?.level === 1);
  await page.evaluate(b => (window as unknown as { tracebound: { run(b: unknown): void } }).tracebound.run(b), level.solutions[0]!.build);
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
  const card = page.getByRole('dialog', { name: 'Level solved' });
  await expect(card).toBeVisible({ timeout: 15_000 });
  return card;
}

test('a win celebrates over the board with a success toast, and the card stays clickable', async ({ page }) => {
  const card = await winLevel1(page);
  const burst = page.getByTestId('win-celebration');
  await expect(burst).toBeAttached();
  await expect(burst).toHaveAttribute('aria-hidden', 'true');
  expect(await burst.locator('[data-confetti]').count()).toBeGreaterThan(12);
  await expect(page.getByTestId('win-toast')).toHaveText('Level solved. Every request resolved.');
  // While the confetti still falls (2–3 s), the card's buttons take the click. The window allows for
  // the card's drop settling slowly when every browser runs at once.
  await card.getByRole('button', { name: 'Back to planning' }).click({ timeout: 2000 });
  await expect(card).toHaveCount(0);
  await expect(burst).toHaveCount(0);
  await expect(page.getByTestId('win-toast')).toHaveCount(0);
});

test('with reduced motion a win shows the toast and card, and nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const card = await winLevel1(page);
  await expect(page.getByTestId('win-toast')).toBeVisible();
  await expect(page.getByTestId('win-celebration')).toHaveCount(0);
  const moving = await page.evaluate(() => document.getAnimations()
    .map(a => (a.effect as KeyframeEffect | null)?.target as Element | null)
    .filter(el => el?.closest('.win-card, .win-toast, .win-celebration')).length);
  expect(moving).toBe(0);
  await card.getByRole('button', { name: 'Back to planning' }).click();
});

test('request cubes carry no logo, and a masked request leaves the Mask wearing a pink sticker', async ({ page }) => {
  // Level 3's reference build sends the PII request through the Mask.
  const level = JSON.parse(readFileSync(join(root, 'levels', '03-handle-with-care.json'), 'utf8')) as { solutions: { build: unknown }[] };
  await openFromMenu(page, /Handle with Care/);
  await page.waitForFunction(() => (window as unknown as { tracebound?: { level: number } }).tracebound?.level === 3);
  await page.evaluate(b => (window as unknown as { tracebound: { run(b: unknown): void } }).tracebound.run(b), level.solutions[0]!.build);
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
  await expect(board(page).locator('[data-request]').first()).toBeAttached({ timeout: 10_000 });
  await expect(board(page).locator('[data-request] g[transform^="matrix"]')).toHaveCount(0);
  await expect(board(page).locator('[data-request] [data-sticker]').first()).toBeAttached({ timeout: 15_000 });
});
