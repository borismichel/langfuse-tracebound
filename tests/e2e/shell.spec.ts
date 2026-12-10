// The level screen a level opens in, during planning, from the built file: the board full screen,
// with the top bar, the request timeline and the trace panel floating over it.
import type { Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { test, expect, builtFile, openFromMenu } from './built.ts';

const open = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Level select' }).getByRole('button', { name }).click();

test('level 8 shows its outage window on a yellow chip', async ({ page }) => {
  await open(page, 'Sock Is Down');
  await expect(page.getByTestId('outage-chip')).toHaveText('Sock down t10–t16');
});

test('a level opens in planning with its requests in send order, all dimmed', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  const requests = page.getByRole('region', { name: 'Incoming requests' }).getByRole('listitem');
  await expect(requests).toHaveCount(2);
  await expect(requests.nth(0)).toContainText('#1');
  await expect(requests.nth(0)).toContainText('Priya');
  await expect(requests.nth(0)).toContainText('t0');
  await expect(requests.nth(0).getByTestId('needed-model')).toHaveText('Sock');
  await expect(requests.nth(1)).toContainText('Max');
  await expect(requests.nth(1)).toContainText('t1');
  await expect(requests.nth(1).getByTestId('needed-model')).toHaveText('Tuna');
  for (const r of await requests.all()) await expect(r).toHaveCSS('opacity', '0.55');
});

test('the top bar gauges budget, latency and resolved count, with the star targets marked', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await expect(page.getByTestId('budget-gauge')).toHaveText('Budget $0 of $10');
  await expect(page.getByTestId('budget-gauge').locator('.gauge-bar b')).toHaveAttribute('title', 'Cost target $3');
  await expect(page.getByTestId('latency-gauge')).toHaveText('Latency t0 target t11');
  await expect(page.getByTestId('latency-gauge').locator('.gauge-bar b')).toHaveAttribute('title', 'Latency target t11');
  await expect(page.getByTestId('resolved-gauge')).toHaveText('Resolved 0 of 2');
  await expect(page.getByRole('button', { name: 'How to play' })).toBeVisible();
  await expect(page.getByTestId('outage-chip')).toHaveCount(0);
});

test('requests carry their safety markers', async ({ page }) => {
  await open(page, 'Handle with Care');
  const markers = page.getByRole('region', { name: 'Incoming requests' }).getByTestId('safety-marker');
  await expect(markers).toHaveText(['🔒 PII', '⚠ Attack']);
});

test('the level select menu in the top bar lists the 10 campaign levels, then the bonus levels, and switches between them', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  const menu = page.getByRole('region', { name: 'Level menu' });
  await expect(menu).toHaveCount(0);
  await page.getByRole('banner').getByRole('button', { name: 'Levels' }).click();
  await expect(menu.getByRole('list', { name: 'Campaign levels' }).getByRole('listitem')).toHaveCount(10);
  await expect(menu.getByRole('list', { name: 'Bonus levels' }).getByRole('button', { name: /Rush Hour/ })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await openFromMenu(page, /Black Friday/);
  await expect(page.getByRole('heading', { name: 'Black Friday' })).toBeVisible();
  await expect(page.getByTestId('outage-chip')).toHaveText('Sock down t26–t28');
  await expect(page.getByRole('region', { name: 'Incoming requests' }).getByRole('listitem')).toHaveCount(9);
});

test('the shell leaves a slot for the board and a panel for traces', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await expect(page.getByTestId('board-slot')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Traces' })).toBeVisible();
});

test('shell copy follows the Langfuse palette rules', async ({ page }) => {
  await open(page, 'Sock Is Down');
  const text = await page.locator('body').innerText();
  expect(text).not.toContain('·');
  const shouting = await page.evaluate(() =>
    [...document.querySelectorAll('body *')].filter(e => getComputedStyle(e).textTransform === 'uppercase').length);
  expect(shouting).toBe(0);
  for (const id of ['budget-gauge', 'latency-gauge', 'resolved-gauge']) {
    for (const n of await page.getByTestId(id).locator('.mono').all()) await expect(n).toHaveCSS('font-family', /IBM Plex Mono/);
  }
});

test('the level select shows best stars kept from an earlier session', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('tracebound.progress',
    JSON.stringify({ version: 1, levels: { 1: { stars: 3, bestMs: 61000, deckSeen: true }, 2: { stars: 1, bestMs: 90000 } } })));
  await page.reload();
  const levels = page.getByRole('list', { name: 'Level select' }).getByRole('button');
  await expect(levels.nth(0).getByTestId('best-stars')).toHaveText('★★★');
  await expect(levels.nth(1).getByTestId('best-stars')).toHaveText('★☆☆');
  await expect(levels.nth(2).getByTestId('best-stars')).toHaveText('☆☆☆');
});

test('the console dev hook is only installed when the page is opened with the test flag', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await page.waitForFunction(() => (window as unknown as { tracebound?: { level: number } }).tracebound?.level === 1);
  await page.goto(pathToFileURL(builtFile()).href);
  await open(page, 'Hello, Gateway');
  await expect(page.getByRole('region', { name: 'Pieces' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Traces' })).toBeVisible();
  await page.waitForTimeout(300); // the hook installs in an effect after the panel paints
  expect(await page.evaluate(() => 'tracebound' in window)).toBe(false);
});
