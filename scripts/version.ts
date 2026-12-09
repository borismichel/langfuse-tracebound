// The build's version string: `v<package.json version>`, with `-dev` unless HEAD carries the
// matching `v<version>` tag (the tag `npm version` creates). Used in the file name and on the title screen.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

export function buildVersion(): string {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
  const tags = execFileSync('git', ['tag', '--points-at', 'HEAD'], { cwd: root, encoding: 'utf8' }).split('\n');
  return tags.includes(`v${version}`) ? `v${version}` : `v${version}-dev`;
}
