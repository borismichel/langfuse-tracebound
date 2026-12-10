// A level on a phone-sized window, from the built file: the board stays whole, the panels shrink
// to peek cards, and the dock holds the piece list and Run at one height.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, root } from './built.ts';

test.use({ viewport: { width: 375, height: 812 } });

const open = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Level select' }).getByRole('button', { name }).click();
const peekRequests = (page: Page) => page.getByTestId('peek-requests');
const peekTraces = (page: Page) => page.getByTestId('peek-traces');
const visibleChats = (page: Page) => peekRequests(page).locator('.request:visible');

test('a phone gets peek cards, not the side panels, and a dock of shapes with Run beside it', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await expect(peekRequests(page)).toBeVisible();
  await expect(peekTraces(page)).toBeVisible();
  // In planning the requests peek card shows the first request only.
  await expect(visibleChats(page)).toHaveCount(1);
  await expect(visibleChats(page)).toContainText('Priya');
  // The dock: shapes and counts, no names, and Run as tall as the piece list.
  const pieces = page.getByRole('region', { name: 'Pieces' });
  await expect(pieces.locator('.piece-name').first()).toBeHidden();
  await expect(pieces.locator('.piece-count').first()).toBeVisible();
  const run = page.getByRole('button', { name: 'Run', exact: true });
  const [p, r] = [await pieces.boundingBox(), await run.boundingBox()];
  expect(Math.abs(p!.height - r!.height)).toBeLessThanOrEqual(1);
  expect(r!.x - (p!.x + p!.width)).toBeGreaterThanOrEqual(8);
});

test('the requests peek card opens the whole timeline over the board, and ✕ closes it', async ({ page }) => {
  await open(page, 'Fork in the Road');
  await peekRequests(page).click();
  await expect(peekRequests(page).locator('.request:visible')).toHaveCount(3);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(visibleChats(page)).toHaveCount(1);
});

test('during a run the peek card follows the newest chat, and the win card drops in below it', async ({ page }) => {
  const level = JSON.parse(readFileSync(join(root, 'levels', '01-hello-gateway.json'), 'utf8')) as { solutions: { build: unknown }[] };
  await open(page, 'Hello, Gateway');
  await page.waitForFunction(() => (window as unknown as { tracebound?: { level: number } }).tracebound?.level === 1);
  await page.evaluate(b => (window as unknown as { tracebound: { run(b: unknown): void } }).tracebound.run(b), level.solutions[0]!.build);
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
  const card = page.getByRole('dialog', { name: 'Level solved' });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(visibleChats(page)).toHaveCount(1);
  await expect(visibleChats(page)).toContainText('Max');
  await expect(visibleChats(page).getByTestId('chat-output')).toBeVisible();
  // The card drops in from above, so wait for it to settle before measuring.
  const peek = (await peekRequests(page).boundingBox())!;
  await expect.poll(async () => (await card.boundingBox())!.y).toBeGreaterThanOrEqual(peek.y + peek.height);
});
