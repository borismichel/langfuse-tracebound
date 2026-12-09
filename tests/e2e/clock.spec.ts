// The per-level clock and the campaign-complete screen, from the built file: the clock runs from
// level load to the first star win and counts failed runs on the way; winning level 10 opens the
// campaign-complete screen with each level's time, and "skipped" for levels not yet cleared.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, root } from './built.ts';

const button = (page: Page, name: string) => page.getByRole('banner').getByRole('button', { name, exact: true });
const reference = JSON.parse(readFileSync(join(root, 'levels', '10-black-friday.json'), 'utf8')) as { solutions: { build: unknown }[] };

/** Opens level 10 from the title screen and waits for its dev hook. */
async function openLevel10(page: Page) {
  await page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: 'Black Friday' }).click();
  await page.waitForFunction(() => (window as unknown as { tracebound?: { level: number } }).tracebound?.level === 10);
}

async function runReference(page: Page) {
  await page.evaluate(build => (window as unknown as { tracebound: { run(b: unknown): void } }).tracebound.run(build), reference.solutions[0]!.build);
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '2x' }).click();
}

test.describe.configure({ timeout: 60_000 });

test('clearing only level 10 opens campaign complete, with its clock and failed runs and the rest skipped', async ({ page }) => {
  await openLevel10(page);
  await page.waitForTimeout(2000);

  // An empty board fails at once: one failed run.
  await button(page, 'Run').click();
  await expect(button(page, 'Back to planning')).toBeVisible();
  await button(page, 'Back to planning').click();

  await runReference(page);
  const card = page.getByRole('dialog', { name: 'Level solved' });
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.getByRole('button', { name: 'Campaign complete' }).click();

  const screen = page.getByRole('main', { name: 'Campaign complete' });
  await expect(screen).toBeVisible();
  const rows = screen.getByRole('row');
  const level10 = rows.filter({ hasText: 'Black Friday' });
  await expect(level10).toContainText('1 failed run');
  // The clock started at level load, so the wait before the first run counts.
  const time = await level10.getByTestId('level-time').textContent();
  const [m, s] = time!.split(':').map(Number);
  expect(m! * 60 + s!).toBeGreaterThanOrEqual(2);

  for (const name of ['Hello, Gateway', 'Legacy Config']) {
    await expect(rows.filter({ hasText: name }).getByTestId('level-time')).toHaveText('skipped');
  }

  await screen.getByRole('button', { name: 'Back to title' }).click();
  await expect(page.getByRole('list', { name: 'Level select' })).toBeVisible();
});

test('the screen shows each cleared level\'s stored clock and failed-run count', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('tracebound.progress', JSON.stringify({
    version: 1, levels: { 3: { stars: 2, bestMs: 65_400, failedRuns: 2, deckSeen: true } },
  })));
  await page.reload();
  await openLevel10(page);
  await runReference(page);
  const card = page.getByRole('dialog', { name: 'Level solved' });
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.getByRole('button', { name: 'Campaign complete' }).click();

  const rows = page.getByRole('main', { name: 'Campaign complete' }).getByRole('row');
  const level3 = rows.filter({ hasText: 'Handle with Care' });
  await expect(level3.getByTestId('level-time')).toHaveText('1:05');
  await expect(level3).toContainText('2 failed runs');
  await expect(rows.filter({ hasText: 'Black Friday' })).toContainText('0 failed runs');
});
