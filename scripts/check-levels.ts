// npm run check: validate every levels/*.json against levels/schema.json, then run it through the reference sim.
// Exits non-zero if any level fails any check, so the build can gate on it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv } from 'ajv';
import { checkLevel } from '../src/sim/check.ts';
import type { Level } from '../src/sim/level.gen.ts';

// TRACEBOUND_LEVELS points the check at another folder (the build-refusal test uses it).
const dir = process.env.TRACEBOUND_LEVELS ?? join(import.meta.dirname, '..', 'levels');
const schema = JSON.parse(readFileSync(join(dir, 'schema.json'), 'utf8'));
const validate = new Ajv({ allErrors: true }).compile(schema);
const files = readdirSync(dir).filter(f => /^\d\d-.+\.json$/.test(f)).sort();

let failed = 0;
for (const file of files) {
  const data: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  console.log(`\n${file}`);
  if (!validate(data)) {
    failed++;
    for (const e of validate.errors ?? []) console.log(`  ✗ schema: ${e.instancePath || '/'} ${e.message}`);
    continue;
  }
  const findings = checkLevel(data as Level);
  for (const f of findings) console.log(`  ${f.ok ? '✓' : '✗'} ${f.text}`);
  if (findings.some(f => !f.ok)) failed++;
}
console.log(`\n${files.length - failed}/${files.length} levels pass`);
process.exitCode = failed ? 1 : 0;
