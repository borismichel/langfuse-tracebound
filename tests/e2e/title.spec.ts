// Title screen and level select, opened from the built file with no network.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, expectedVersion, root } from './built.ts';

const shipped = readdirSync(join(root, 'levels'))
  .filter(f => /^\d\d-.+\.json$/.test(f)).sort()
  .map(f => JSON.parse(readFileSync(join(root, 'levels', f), 'utf8')) as { id: number; name: string; bonus?: boolean });
const levelNames = shipped.filter(l => !l.bonus).map(l => l.name);
const bonusLevels = shipped.filter(l => l.bonus);

/** Progress holding `stars` campaign stars: three a level from level 1, then the remainder. */
function holding(stars: number) {
  const levels: Record<number, { stars: number; deckSeen: boolean }> = {};
  for (let id = 1; stars > 0; id++, stars -= 3) levels[id] = { stars: Math.min(3, stars), deckSeen: true };
  for (const l of bonusLevels) levels[l.id] = { stars: 0, deckSeen: true };
  return JSON.stringify({ version: 1, levels });
}

test('the title screen shows the version', async ({ page }) => {
  await expect(page.getByTestId('version')).toHaveText(expectedVersion());
});

test('the title screen shows the Langfuse wordmark', async ({ page }) => {
  await expect(page.getByRole('img', { name: 'Langfuse by ClickHouse' })).toBeVisible();
});

test('the level select lists all 10 campaign levels in order, all open', async ({ page }) => {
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
  await page.getByRole('banner').getByRole('button', { name: 'Levels' }).click();
  await page.getByRole('button', { name: 'Back to title' }).click();
  await expect(page.getByRole('list', { name: 'Level select' })).toBeVisible();
});

test('the bonus levels follow the campaign and open at 25 campaign stars', async ({ page }) => {
  expect(bonusLevels.length).toBeGreaterThan(0);
  const bonus = page.getByRole('list', { name: 'Bonus levels' }).getByRole('button');
  await expect(bonus).toHaveCount(bonusLevels.length);
  await expect(bonus.first()).toBeDisabled();
  await expect(page.getByTestId('bonus-lock')).toHaveText('Opens at 25 ★. You have 0.');

  await page.evaluate(p => localStorage.setItem('tracebound.progress', p), holding(24));
  await page.reload();
  await expect(bonus.first()).toBeDisabled();
  await expect(page.getByTestId('bonus-lock')).toHaveText('Opens at 25 ★. You have 24.');

  await page.evaluate(p => localStorage.setItem('tracebound.progress', p), holding(25));
  await page.reload();
  await expect(page.getByTestId('bonus-lock')).toHaveCount(0);
  for (const [i, l] of bonusLevels.entries()) await expect(bonus.nth(i)).toBeEnabled();
  await bonus.first().click();
  await expect(page.getByRole('heading', { name: bonusLevels[0]!.name })).toBeVisible();
});

test('the title screen carries the subtitle over a gateway board in the background', async ({ page }) => {
  await expect(page.getByTestId('subtitle')).toHaveText('A Langfuse AI Gateway puzzle');
  await expect(page.locator('.title-board svg[data-illustration="title"]')).toBeAttached();
  await expect(page.locator('.title-board')).toHaveAttribute('aria-hidden', 'true');
});
