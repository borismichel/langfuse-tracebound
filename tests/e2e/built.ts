// Where the built file is, the version it should carry, and a page fixture that opens it.
// Shared by every Playwright spec.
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

export const builtFile = () => join(dist, `tracebound-${expectedVersion()}.html`);
export const distEntries = () => readdirSync(dist);

/**
 * Every UI test starts on the built file's title screen, and fails on any request other than
 * the file itself: the game must run with no network and load nothing else from disk.
 */
export const test = base.extend<{ game: void }>({
  game: [async ({ page }, use) => {
    const url = pathToFileURL(builtFile()).href;
    const stray: string[] = [];
    page.on('request', r => {
      const u = r.url();
      if (u !== url && !u.startsWith('data:') && !u.startsWith('blob:')) stray.push(u);
    });
    await page.goto(url);
    await use();
    expect(stray, 'the built file made requests').toEqual([]);
  }, { auto: true }],
});
export { expect };
