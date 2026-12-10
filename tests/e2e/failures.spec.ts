// A failed run, from the built file: the board's failure effects, the failure card with Show in
// trace, and each failure's chat change (spec #26: Failure presentation).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, root } from './built.ts';

const board = (page: Page) => page.getByTestId('board-slot').getByRole('img', { name: 'Board' });
const card = (page: Page) => page.getByRole('dialog', { name: 'Run failed' });
const chat = (page: Page, n: number) => page.getByRole('region', { name: 'Incoming requests' }).locator(`li[data-request="${n}"]`);
const traces = (page: Page) => page.getByRole('region', { name: 'Traces' });
const button = (page: Page, name: string) => page.getByRole('banner').getByRole('button', { name, exact: true });

/** Opens level `id` and runs one of its pressure builds through the dev hook, at 2x. */
async function runPressure(page: Page, id: number, name: string) {
  const file = readdirSync(join(root, 'levels')).find(f => f.startsWith(String(id).padStart(2, '0')))!;
  const level = JSON.parse(readFileSync(join(root, 'levels', file), 'utf8')) as { name: string; pressure: { name: string; build: unknown }[] };
  await page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: level.name }).click();
  await page.waitForFunction(n => (window as unknown as { tracebound?: { level: number } }).tracebound?.level === n, id);
  const build = level.pressure.find(p => p.name === name)!.build;
  await page.evaluate(b => (window as unknown as { tracebound: { run(b: unknown): void } }).tracebound.run(b), build);
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
}

test('a dead end shows the failure card, and Show in trace pulses the Error row', async ({ page }) => {
  // Level 1 on an empty board: Priya's request runs off the end of her desk's link on tick 1.
  await page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: 'Hello, Gateway' }).click();
  await button(page, 'Run').click();

  const c = card(page);
  await expect(c).toBeVisible();
  await expect(c.getByTestId('failure-category')).toHaveText('Board rule');
  await expect(c.getByRole('heading')).toHaveText('Dead end');
  await expect(c).toContainText('request #1, tick 1');
  await expect(c).toContainText('Dead end. The request ran off the end of the links.');
  await expect(c).toContainText('A board rule: every route has to end at a model or the Block.');
  await expect(board(page).locator('[data-spotlight]')).toHaveCount(1);

  // The failed chat stays open with a red ring and its status.
  await expect(chat(page, 1)).toHaveClass(/request-failed/);
  await expect(chat(page, 1).getByTestId('chat-status')).toHaveText('failed: Dead end');

  await c.getByRole('button', { name: 'Show in trace' }).click();
  const row = traces(page).getByRole('treeitem', { selected: true });
  await expect(row).toContainText('board');
  await expect(row).toContainText('Error');
  await expect(row).toHaveAttribute('data-pulse', 'true');

  await button(page, 'Back to planning').click();
  await expect(c).toHaveCount(0);
});

test('a collision lights both requests, and both chats name the other', async ({ page }) => {
  await runPressure(page, 5, 'shortest lanes');
  await expect(card(page).getByRole('heading')).toHaveText('Collision', { timeout: 15_000 });
  await expect(card(page)).toContainText('request #2, tick 6');
  await expect(chat(page, 1)).toHaveClass(/request-failed/);
  await expect(chat(page, 2)).toHaveClass(/request-failed/);
  await expect(chat(page, 1)).toContainText('Collided with #2.');
  await expect(chat(page, 2)).toContainText('Collided with #1.');
});

test('going over budget shows the 429 and turns the budget gauge red', async ({ page }) => {
  await runPressure(page, 2, 'everything to Slopus');
  await expect(card(page).getByTestId('failure-category')).toHaveText('Cost', { timeout: 15_000 });
  await expect(card(page).getByRole('heading')).toHaveText('Over budget');
  await expect(page.getByTestId('budget-gauge')).toHaveClass(/gauge-over/);
  await expect(chat(page, 3)).toContainText('429 spend_limit_exceeded');
  await expect(chat(page, 3)).toContainText('This request would take the key past its $8 budget.');
});

test('a PII leak shows the answer, and a jailbreak shows the haiku', async ({ page }) => {
  await runPressure(page, 3, 'no guardrails');
  await expect(card(page).getByRole('heading')).toHaveText('PII leak', { timeout: 15_000 });
  await expect(chat(page, 2).getByTestId('chat-status')).toHaveText('failed: PII leak');
  await expect(chat(page, 2).locator('.request-pii-leak')).toHaveCount(1);
  await expect(chat(page, 2).getByTestId('chat-output')).not.toBeEmpty();

  await button(page, 'Back to planning').click();
  await page.waitForFunction(() => (window as unknown as { tracebound?: unknown }).tracebound !== undefined);
  const level = JSON.parse(readFileSync(join(root, 'levels', '03-handle-with-care.json'), 'utf8')) as { pressure: { name: string; build: unknown }[] };
  await page.evaluate(b => (window as unknown as { tracebound: { run(b: unknown): void } }).tracebound.run(b),
    level.pressure.find(p => p.name === 'attack not blocked')!.build);
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
  await expect(card(page).getByRole('heading')).toHaveText('Jailbreak', { timeout: 15_000 });
  await expect(chat(page, 3).getByTestId('chat-output')).toContainText('Keys in plain sight');
});
