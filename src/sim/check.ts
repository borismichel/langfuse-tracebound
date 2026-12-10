// Level checks run through the reference sim. Pure: takes a schema-valid level, returns findings.
import type { Build, Level } from './level.gen.ts';
import { FAILURE_KINDS } from './messages.ts';
import { levelCells, run, tileKey, validateBuild, type RunState } from './sim.ts';

export interface Finding {
  ok: boolean;
  text: string;
}

/** The final exam: the one level that teaches nothing new, so it has no briefing deck. */
const FINAL_LEVEL = 10;

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

function describe(s: RunState): string {
  if (s.status === 'won' && s.score) {
    return `won · $${s.score.cost} · latency ${s.score.latency} · ${stars(s.score.stars)}` +
      (s.score.overProvisioned ? ` · ${s.score.overProvisioned} over-provisioned` : '');
  }
  return `failed at tick ${s.tick}: ${s.failure?.kind} (${s.failure?.message})`;
}

/** Rules the JSON Schema can't express. */
export function lintLevel(level: Level): Finding[] {
  const out: Finding[] = [];
  const bad = (text: string) => out.push({ ok: false, text });
  const { w, h } = level.grid;
  const placed: Array<[string, number, number]> = [
    ...level.users.map(u => [`user ${u.id}`, u.x, u.y] as [string, number, number]),
    ...level.models.map(m => [`model ${m.model}`, m.x, m.y] as [string, number, number]),
    ...(level.virtualModels ?? []).map(v => [`virtual model ${v.id}`, v.x, v.y] as [string, number, number]),
    ...(level.guardrails ?? []).map(g => [g.kind, g.x, g.y] as [string, number, number]),
    ...(level.walls ?? []).map(t => ['wall', t.x, t.y] as [string, number, number]),
    ...(level.locked ?? []).map(l => [`locked ${l.piece.kind}`, l.piece.x, l.piece.y] as [string, number, number]),
  ];
  const seen = new Map<string, string>();
  for (const [what, x, y] of placed) {
    const k = tileKey(x, y);
    if (x >= w || y >= h) bad(`${what} at ${k} is off the ${w}×${h} grid`);
    if (seen.has(k)) bad(`${what} and ${seen.get(k)} share tile ${k}`);
    seen.set(k, what);
  }
  if (levelCells(level).size !== placed.length) bad('level pieces overlap');
  const users = new Set(level.users.map(u => u.id));
  if (users.size !== level.users.length) bad('user ids are not unique');
  level.requests.forEach((r, i) => {
    const at = `request ${i + 1}`;
    if (!users.has(r.user)) bad(`${at} names unknown user ${r.user}`);
    if ((r.safety === 'pii') !== (r.pii !== undefined)) bad(`${at}: pii spans are required for, and only for, pii requests`);
    if ((r.safety === 'malicious') !== (r.attack !== undefined)) bad(`${at}: attack is required for, and only for, malicious requests`);
    for (const p of r.pii ?? []) if (!r.input.includes(p.text)) bad(`${at}: pii text "${p.text}" is not in the input`);
    if (r.at >= level.maxTicks) bad(`${at} is sent at or after maxTicks`);
  });
  for (const v of level.virtualModels ?? []) if (v.primary === v.fallback) bad(`virtual model ${v.id} falls back to its own primary`);
  for (const l of level.locked ?? []) {
    if (l.piece.kind === 'link' && l.lock === 'branch') bad(`locked link at ${tileKey(l.piece.x, l.piece.y)} can't be 🔒 branch-settable`);
    if (l.piece.kind === 'junction' && l.lock === 'full') bad(`locked junction at ${tileKey(l.piece.x, l.piece.y)} can't be locked full: every locked junction takes its starting branch`);
  }
  if (!!level.bonus !== level.id > FINAL_LEVEL) bad(`levels 1–${FINAL_LEVEL} are the campaign; a bonus level sets bonus and is numbered ${FINAL_LEVEL + 1} or up`);
  if (level.id === FINAL_LEVEL && level.deck) bad(`level ${FINAL_LEVEL} is the final exam and has no briefing deck`);
  if (level.id !== FINAL_LEVEL && !level.deck) bad('levels 1–9 and bonus levels need a briefing deck');
  (level.deck ?? []).forEach((c, i) => {
    const at = `briefing deck card ${i + 1}`;
    // A card that teaches a click says it again for touch-first devices, with no click in it.
    if (/click/i.test(c.text) && !c.touchText) bad(`${at}: text mentions a click, so it needs a touchText`);
    if (c.touchText && /click/i.test(c.touchText)) bad(`${at}: touchText mentions a click`);
    for (const [field, text] of [['text', c.text], ['touchText', c.touchText]] as const) {
      if (text === undefined) continue;
      if (/<(?!\/?b>)/.test(text)) bad(`${at}: ${field} may only use <b> tags`);
      const sentences = text.replace(/<\/?b>/g, '').match(/[.!?](?=\s|$)/g)?.length ?? 0;
      if (sentences < 1 || sentences > 2) bad(`${at}: ${field} has ${sentences} sentences, not one or two`);
    }
  });
  if (!(level.stars.cost < level.keyBudget)) bad(`cost target $${level.stars.cost} is not below the key budget $${level.keyBudget}`);
  const earned = new Set(level.solutions.flatMap(s => s.earns));
  for (const star of ['cost', 'latency'] as const) if (!earned.has(star)) bad(`no solution claims the ${star} star`);
  for (const p of level.pressure ?? []) {
    const m = /^fail:(.+)$/.exec(p.expect);
    if (m && !(FAILURE_KINDS as readonly string[]).includes(m[1])) bad(`pressure "${p.name}" expects unknown failure ${m[1]}`);
  }
  if (out.length === 0) out.push({ ok: true, text: 'level data is consistent' });
  return out;
}

function checkBuild(level: Level, name: string, build: Build): { legal: boolean; findings: Finding[]; state: RunState | null } {
  const errs = validateBuild(level, build);
  if (errs.length) return { legal: false, state: null, findings: errs.map(e => ({ ok: false, text: `${name}: illegal build: ${e}` })) };
  return { legal: true, state: run(level, build), findings: [] };
}

/** Every check for one level: data, each solution, star reachability, pressure builds, empty board. */
export function checkLevel(level: Level): Finding[] {
  const out = lintLevel(level);
  const reached = { cost: [] as string[], latency: [] as string[] };
  for (const sol of level.solutions) {
    const { findings, state } = checkBuild(level, sol.name, sol.build);
    out.push(...findings);
    if (!state) continue;
    const won = state.status === 'won' && state.score;
    out.push({ ok: !!won, text: `solution "${sol.name}": ${describe(state)}` });
    if (!won || !state.score) continue;
    if (state.score.costStar) reached.cost.push(sol.name);
    if (state.score.latencyStar) reached.latency.push(sol.name);
    for (const star of sol.earns) {
      const got = star === 'cost' ? state.score.costStar : state.score.latencyStar;
      if (!got) out.push({ ok: false, text: `solution "${sol.name}" claims the ${star} star but misses it` });
    }
  }
  out.push({ ok: reached.cost.length > 0, text: `cost star ($${level.stars.cost}) ${reached.cost.length ? `reachable: ${reached.cost.join(', ')}` : 'not reached by any solution'}` });
  out.push({ ok: reached.latency.length > 0, text: `latency star (${level.stars.latency}) ${reached.latency.length ? `reachable: ${reached.latency.join(', ')}` : 'not reached by any solution'}` });
  for (const p of level.pressure ?? []) {
    const { findings, state } = checkBuild(level, `pressure "${p.name}"`, p.build);
    out.push(...findings);
    if (!state) continue;
    let ok: boolean;
    if (p.expect.startsWith('fail:')) ok = state.status === 'failed' && state.failure?.kind === p.expect.slice(5);
    else if (p.expect === 'miss-cost') ok = state.status === 'won' && !state.score?.costStar;
    else ok = state.status === 'won' && !state.score?.latencyStar;
    out.push({ ok, text: `pressure "${p.name}" expects ${p.expect}: ${describe(state)}` });
  }
  const empty = run(level, { pieces: [] });
  out.push({ ok: empty.status === 'failed', text: `empty board: ${describe(empty)}` });
  return out;
}
