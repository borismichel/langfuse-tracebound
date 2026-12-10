// Briefing decks on the built file: level 1's deck opens the first time the level is played,
// pages with dots, Back and Next, ends on Start planning, is skipped on replay, and How to play
// reopens it during planning.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, root } from './built.ts';

test.use({ decksSeen: false });

const level1 = JSON.parse(readFileSync(join(root, 'levels', '01-hello-gateway.json'), 'utf8')) as {
  deck: { heading: string; illustration: string }[];
};
const deck = (page: Page) => page.getByRole('dialog', { name: 'Briefing deck' });
const openLevel1 = (page: Page) =>
  page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: 'Hello, Gateway' }).click();

test("level 1's deck shows once, pages through its cards, and is skipped on replay", async ({ page }) => {
  await openLevel1(page);
  const d = deck(page);
  await expect(d).toBeVisible();
  await expect(d).toContainText('Level 1');
  await expect(d).toContainText('Hello, Gateway');

  const headings = level1.deck.map(c => c.heading);
  expect(headings).toHaveLength(3);
  for (const [i, card] of level1.deck.entries()) {
    await expect(d.getByRole('heading', { name: card.heading })).toBeVisible();
    await expect(d.locator(`svg[data-illustration="${card.illustration}"]`)).toBeVisible();
    await expect(d.getByRole('img', { name: `Card ${i + 1} of 3` })).toBeVisible();
    await expect(d.getByRole('button', { name: 'Back' })).toHaveCount(i === 0 ? 0 : 1);
    if (i < 2) await d.getByRole('button', { name: 'Next' }).click();
  }
  await d.getByRole('button', { name: 'Back' }).click();
  await expect(d.getByRole('heading', { name: headings[1]! })).toBeVisible();
  await d.getByRole('button', { name: 'Next' }).click();
  await d.getByRole('button', { name: 'Start planning' }).click();
  await expect(d).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Pieces' })).toBeVisible();

  await page.reload();
  await openLevel1(page);
  await expect(page.getByRole('region', { name: 'Pieces' })).toBeVisible();
  await expect(deck(page)).toHaveCount(0);
});

test('How to play reopens the deck during planning', async ({ page }) => {
  await openLevel1(page);
  await deck(page).getByRole('button', { name: 'Next' }).click();
  await deck(page).getByRole('button', { name: 'Next' }).click();
  await deck(page).getByRole('button', { name: 'Start planning' }).click();
  await expect(deck(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(deck(page).getByRole('heading', { name: level1.deck[0]!.heading })).toBeVisible();
});

test('level 10 has no deck, and How to play is not offered there', async ({ page }) => {
  await page.getByRole('list', { name: 'Level select' }).getByRole('button', { name: 'Black Friday' }).click();
  await expect(page.getByRole('region', { name: 'Pieces' })).toBeVisible();
  await expect(deck(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'How to play' })).toBeDisabled();
});

test('the deck follows the Langfuse palette rules', async ({ page }) => {
  await openLevel1(page);
  const d = deck(page);
  await expect(d).toBeVisible();
  expect(await d.innerText()).not.toContain('·');
  const shouting = await d.evaluate(el =>
    [el, ...el.querySelectorAll('*')].filter(e => getComputedStyle(e).textTransform === 'uppercase').length);
  expect(shouting).toBe(0);
  await expect(d.getByTestId('deck-level')).toHaveText('Level 1');
  await expect(d.getByTestId('deck-level').locator('.mono')).toHaveCSS('font-family', /IBM Plex Mono/);
  await expect(d.getByTestId('deck-level-name')).toHaveText('Hello, Gateway');
});

test('the ✕ closes the deck from any card, straight to planning, and the deck counts as seen', async ({ page }) => {
  await openLevel1(page);
  const d = deck(page);
  await expect(d.getByRole('img', { name: 'Card 1 of 3' })).toBeVisible();
  await d.getByRole('button', { name: 'Close' }).click();
  await expect(d).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Pieces' })).toBeVisible();
  await page.reload();
  await openLevel1(page);
  await expect(deck(page)).toHaveCount(0);
});
