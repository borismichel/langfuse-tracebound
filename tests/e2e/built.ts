// Where the built file is, the version it should carry, and a page fixture that opens it.
// Shared by every Playwright spec.
import type { Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test as base, expect } from '@playwright/test';

export const root = join(import.meta.dirname, '..', '..');
export const dist = join(root, 'dist');

/** `v<package.json version>`, plus `-dev` unless HEAD carries the matching `v<version>` tag. */
export function expectedVersion(): string {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
  const tags = execFileSync('git', ['tag', '--points-at', 'HEAD'], { cwd: root, encoding: 'utf8' }).split('\n');
  return tags.includes(`v${version}`) ? `v${version}` : `v${version}-dev`;
}

/** The URL hash that installs the console dev hook: see src/shell/trace/devHook.ts. */
export const TEST_FLAG = '#tracebound-test';

export const builtFile = () => join(dist, `tracebound-${expectedVersion()}.html`);
export const distEntries = () => readdirSync(dist);

/**
 * Every UI test starts on the built file's title screen, and fails on any request other than
 * the file itself: the game must run with no network and load nothing else from disk.
 */
export const test = base.extend<{ decksSeen: boolean; game: void }>({
  /**
   * Marks every briefing deck as seen in progress before the game loads, so specs about other
   * things land straight in planning. Deck specs set it to false with `test.use`.
   */
  decksSeen: [true, { option: true }],
  game: [async ({ page, decksSeen }, use) => {
    const url = pathToFileURL(builtFile()).href;
    if (decksSeen) {
      await page.addInitScript(() => {
        const key = 'tracebound.progress';
        let p: { version: 1; levels: Record<string, Record<string, unknown>> };
        try { p = JSON.parse(localStorage.getItem(key) ?? '') as typeof p; } catch { p = { version: 1, levels: {} }; }
        if (p?.version !== 1 || !p.levels) p = { version: 1, levels: {} };
        for (let id = 1; id <= 99; id++) p.levels[id] = { ...p.levels[id], deckSeen: true };
        localStorage.setItem(key, JSON.stringify(p));
      });
    }
    const stray: string[] = [];
    page.on('request', r => {
      const u = r.url().split('#')[0]!;
      if (u !== url && !u.startsWith('data:') && !u.startsWith('blob:')) stray.push(u);
    });
    // The test flag installs the console dev hook (`window.tracebound`) that specs drive runs with.
    await page.goto(url + TEST_FLAG);
    await use();
    expect(stray, 'the built file made requests').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** Opens a level from inside another one, through the level select menu in the top bar. */
export async function openFromMenu(page: Page, name: string | RegExp): Promise<void> {
  await page.getByRole('banner').getByRole('button', { name: 'Levels' }).click();
  await page.getByRole('region', { name: 'Level menu' }).getByRole('button', { name }).click();
}
