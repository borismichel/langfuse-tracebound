// Title screen and level select, opened from the built file with no network.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, expectedVersion, root } from './built.ts';

const levelNames = readdirSync(join(root, 'levels'))
  .filter(f => /^\d\d-.+\.json$/.test(f)).sort()
  .map(f => (JSON.parse(readFileSync(join(root, 'levels', f), 'utf8')) as { name: string }).name);

test('the title screen shows the version', async ({ page }) => {
  await expect(page.getByTestId('version')).toHaveText(expectedVersion());
});

test('the title screen shows the Langfuse wordmark', async ({ page }) => {
  await expect(page.getByRole('img', { name: 'Langfuse by ClickHouse' })).toBeVisible();
});

test('the level select lists all 10 levels in order, all open', async ({ page }) => {
  expect(levelNames).toHaveLength(10);
  const levels = page.getByRole('list', { name: 'Level select' }).getByRole('button');
  await expect(levels).toHaveCount(10);
  for (const [i, name] of levelNames.entries()) {
    await expect(levels.nth(i)).toContainText(name);
    await expect(levels.nth(i)).toBeEnabled();
  }
});

test('any level opens, even the last, and leads back to the title screen', async ({ page }) => {
  const last = levelNames[9]!;
  await page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: last }).click();
  await expect(page.getByRole('heading', { name: last })).toBeVisible();
  await page.getByRole('button', { name: 'Back to title' }).click();
  await expect(page.getByRole('list', { name: 'Level select' })).toBeVisible();
});
