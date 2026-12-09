// THROWAWAY: inlines the real src/sim and levels 1 and 8 into prototype/teaching-prototype.html.
// Run: node prototype/teaching/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const root = new URL('../../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const js = ['models', 'messages', 'sim'].map(f => stripTypeScriptTypes(read(`src/sim/${f}.ts`))
  .replace(/^import[^;]*;\s*$/gm, '').replace(/^export (?=const|function|let)/gm, '')).join('\n');
const levels = { 1: JSON.parse(read('levels/01-hello-gateway.json')), 8: JSON.parse(read('levels/08-sock-is-down.json')) };
const sim = `const SIM = (() => {\n${js}\nreturn { createRun, step, MODELS, MSG };\n})();\nconst LEVELS = ${JSON.stringify(levels)};`;
const html = read('prototype/teaching/template.html').replace('/*__SIM__*/', () => sim);
writeFileSync(new URL('prototype/teaching-prototype.html', root), html);
console.log('wrote prototype/teaching-prototype.html');
