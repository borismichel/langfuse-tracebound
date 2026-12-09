// The shipped file itself: one HTML file named with the version, everything inlined,
// no solutions or pressure builds, and no file at all when a level fails its check.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { builtFile, distEntries, expectedVersion, root } from './built.ts';

test('dist holds exactly one HTML file, named with the version', () => {
  expect(distEntries()).toEqual([`tracebound-${expectedVersion()}.html`]);
});

test('the built file carries no solutions or pressure builds', () => {
  const html = readFileSync(builtFile(), 'utf8');
  expect(html).not.toContain('solutions');
  expect(html).not.toContain('pressure');
});

test('the built file inlines its scripts, styles and fonts', () => {
  const html = readFileSync(builtFile(), 'utf8');
  expect(html).not.toMatch(/<script[^>]+src=/);
  expect(html).not.toMatch(/<link[^>]+stylesheet/);
  expect(html).toContain('data:font/woff2;base64,');
});

test('the build refuses and writes nothing when a level fails its check', () => {
  const levels = mkdtempSync(join(tmpdir(), 'tracebound-levels-'));
  cpSync(join(root, 'levels'), levels, { recursive: true });
  const file = join(levels, '01-hello-gateway.json');
  const level = JSON.parse(readFileSync(file, 'utf8'));
  for (const s of level.solutions) s.build.pieces = [];
  writeFileSync(file, JSON.stringify(level));
  const before = statSync(builtFile()).mtimeMs;

  const result = spawnSync('npm', ['run', 'build'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, TRACEBOUND_LEVELS: levels },
  });

  expect(result.status, result.stdout + result.stderr).not.toBe(0);
  expect(distEntries()).toEqual([`tracebound-${expectedVersion()}.html`]);
  expect(statSync(builtFile()).mtimeMs).toBe(before);
});
