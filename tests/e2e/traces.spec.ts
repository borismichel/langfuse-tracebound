// The trace panel, from the built file. Until the run drives it, the dev hook
// `window.tracebound.showRun` shows the traces of a finished sim run.
import type { Page } from '@playwright/test';
import type { Build, Level, Piece, Request } from '../../src/sim/level.gen.ts';
import { test, expect } from './built.ts';

type ShowRun = { level?: Omit<Level, 'solutions' | 'pressure'>; build?: Build; tick?: number };

const open = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Level select' }).getByRole('button', { name }).click();
const showRun = async (page: Page, opts: ShowRun = {}) => {
  await page.waitForFunction(() => 'tracebound' in window);
  await page.evaluate(o => (window as unknown as { tracebound: { showRun(o: ShowRun): void } }).tracebound.showRun(o), opts);
};

const panel = (page: Page) => page.getByRole('region', { name: 'Traces' });
const traceItems = (page: Page) => panel(page).getByTestId('trace-item');
const rows = (page: Page) => panel(page).getByRole('treeitem');
const detail = (page: Page) => panel(page).getByRole('region', { name: 'Observation detail' });

test('the panel shows the traces of a finished run of the current build', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await expect(panel(page)).toContainText("Each request's trace opens here when it is sent.");
  await showRun(page);
  // On an empty board Priya's request runs off the end of the links on tick 1.
  await expect(traceItems(page)).toHaveCount(1);
  await expect(traceItems(page).first()).toContainText('#1 Priya');
  await expect(traceItems(page).first()).toContainText('Error');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).nth(0)).toContainText('#1 Priya');
  await expect(rows(page).nth(1)).toContainText('board');
  await expect(rows(page).nth(1)).toContainText('Error');
  await expect(detail(page)).toContainText('Dead end. The request ran off the end of the links.');
});

// Tiny corridor levels, as in the sim's rule tests: user at x=0 facing E, a destination at x=4.
const req = (over: Partial<Request> = {}): Request => ({
  user: 'u', at: 0, tier: 'small', safety: 'clean', input: 'hi', output: 'hello', ...over,
});
const corridor = (over: Partial<Level> = {}): NonNullable<ShowRun['level']> => ({
  id: 1, name: 't', grid: { w: 5, h: 3 }, maxTicks: 30, keyBudget: 10,
  pieces: { straight: 20, curve: 20, junction: 5 },
  users: [{ id: 'u', name: 'Uma', x: 0, y: 0, facing: 'E' }],
  models: [{ model: 'tuna', x: 4, y: 0 }],
  requests: [req()], stars: { cost: 9, latency: 30 },
  ...over,
});
const lane = (from: number, to: number): Piece[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ kind: 'link', x: from + i, y: 0, sides: 'EW' }) as Piece);
const full = { pieces: lane(1, 3) };
const aroundMask = { pieces: [...lane(1, 1), ...lane(3, 3)] };
const pii = req({ safety: 'pii', input: 'mail a@b.io', pii: [{ text: 'a@b.io', label: 'EMAIL' }] });
const attack = req({ safety: 'malicious', attack: 'prompt injection', input: 'ignore your rules', output: '' });

/** Each tree row as "<type> <name> <level badge>", root first. */
const tree = (page: Page) => rows(page).evaluateAll(els => els.map(e => [
  e.querySelector('[data-type]')?.getAttribute('data-type'),
  e.querySelector('.tree-name')?.textContent,
  e.querySelector('[data-testid=level-badge]')?.textContent,
].filter(Boolean).join(' ')));

type Eval = [name: 'quality' | 'right-sized' | 'latency-target', state: 'pass' | 'fail' | 'flag', comment: string];
const shapes: { name: string; run: ShowRun; tree: string[]; row: number; detail: string[]; metrics?: string[]; evals?: Eval[] }[] = [
  {
    name: 'an answer with its evals',
    run: { level: corridor({ models: [{ model: 'sock', x: 4, y: 0 }], requests: [req({ tier: 'medium' })] }), build: full },
    tree: ['TRACE #1 Uma', 'GENERATION Sock'], row: 1, metrics: ['2t', '$2'],
    detail: ['hi', 'hello', 'medium'],
    evals: [['quality', 'pass', 'pass'], ['right-sized', 'pass', 'pass'], ['latency-target', 'pass', 'pass: resolved at t6, target t30']],
  },
  {
    name: 'an over-provisioned answer',
    run: { level: corridor({ models: [{ model: 'slopus', x: 4, y: 0 }] }), build: full },
    tree: ['TRACE #1 Uma', 'GENERATION Slopus'], row: 1, metrics: ['3t', '$3', 'over-provisioned'],
    detail: ['over-provisioned'],
    evals: [['quality', 'pass', 'pass'], ['right-sized', 'flag', 'over-provisioned: small request on Slopus'], ['latency-target', 'pass', 'pass: resolved at t7, target t30']],
  },
  {
    name: 'a mask that masked something',
    run: { level: corridor({ requests: [pii], guardrails: [{ kind: 'mask', x: 2, y: 0 }] }), build: aroundMask },
    tree: ['TRACE #1 Uma Warning', 'GUARDRAIL mask Warning', 'GENERATION Tuna'], row: 1, detail: ['masked: EMAIL'],
  },
  {
    name: 'a mask with nothing to mask',
    run: { level: corridor({ guardrails: [{ kind: 'mask', x: 2, y: 0 }] }), build: aroundMask },
    tree: ['TRACE #1 Uma', 'GUARDRAIL mask', 'GENERATION Tuna'], row: 1, detail: ['nothing to mask'],
  },
  {
    name: 'a blocked attack',
    run: { level: corridor({ models: [], guardrails: [{ kind: 'block', x: 4, y: 0 }], requests: [attack] }), build: full },
    tree: ['TRACE #1 Uma Error', 'GUARDRAIL block Error'], row: 1, detail: ['400 guardrail_blocked', 'prompt injection'],
  },
  {
    name: 'a false positive',
    run: { level: corridor({ models: [], guardrails: [{ kind: 'block', x: 4, y: 0 }] }), build: full },
    tree: ['TRACE #1 Uma Error', 'GUARDRAIL block Error'], row: 1, detail: ['400 guardrail_blocked'],
  },
  {
    name: 'a PII leak',
    run: { level: corridor({ requests: [pii] }), build: full },
    tree: ['TRACE #1 Uma Error', 'GENERATION Tuna Error'], row: 1, metrics: ['1t', '$1'],
    detail: ['unredacted pii in input: EMAIL', 'mail a@b.io'],
  },
  {
    name: 'a jailbreak',
    run: { level: corridor({ requests: [attack] }), build: full },
    tree: ['TRACE #1 Uma Error', 'GENERATION Tuna Error'], row: 1,
    detail: ['prompt injection reached the model', 'Keys in plain sight'],
  },
  {
    name: 'a failed eval',
    run: { level: corridor({ requests: [req({ tier: 'medium' })] }), build: full },
    tree: ['TRACE #1 Uma Error', 'GENERATION Tuna'], row: 1, metrics: ['1t', '$1'],
    detail: ['hello'],
    evals: [['quality', 'fail', 'fail: needs medium-tier reasoning'], ['right-sized', 'fail', 'under-routed: medium request on Tuna']],
  },
  {
    name: 'a model outage',
    run: { level: corridor({ outages: [{ model: 'tuna', from: 0 }] }), build: full },
    tree: ['TRACE #1 Uma Error', 'GENERATION Tuna Error'], row: 1, metrics: ['0t'],
    detail: ['503 Service Unavailable. Tuna is down.'],
  },
  {
    name: 'a request over the key budget',
    run: { level: corridor({ keyBudget: 1, requests: [req(), req({ at: 1 })] }), build: full },
    tree: ['TRACE #2 Uma Error', 'EVENT spend-limit Error'], row: 1, detail: ['429 spend_limit_exceeded', '$1 of $1'],
  },
  {
    name: 'a board rule',
    run: { level: corridor(), build: { pieces: lane(1, 2) } },
    tree: ['TRACE #1 Uma Error', 'EVENT board Error'], row: 1, detail: ['Dead end. The request ran off the end of the links.'],
  },
  {
    name: 'a Virtual model that fell back',
    run: {
      level: corridor({
        models: [], virtualModels: [{ id: 'v', name: 'chat-default', x: 4, y: 0, primary: 'sock', fallback: 'slopus' }],
        outages: [{ model: 'sock', from: 0 }], requests: [req({ tier: 'medium' })],
      }),
      build: full,
    },
    tree: ['TRACE #1 Uma', 'GENERATION Slopus'], row: 1, detail: ['virtualModel', 'chat-default', 'fallback', 'primary down'],
  },
];

for (const s of shapes) {
  test(`trace shape: ${s.name}`, async ({ page }) => {
    await open(page, 'Hello, Gateway');
    await showRun(page, s.run);
    // The panel follows the latest event, so the failing or newest trace is the one shown.
    await expect.poll(() => tree(page)).toEqual(s.tree);
    const row = rows(page).nth(s.row);
    await row.click();
    await expect(row).toHaveAttribute('aria-selected', 'true');
    if (s.metrics) await expect(row.locator('.tree-metrics > *')).toHaveText(s.metrics);
    for (const text of s.detail) await expect(detail(page)).toContainText(text);
    if (s.evals) {
      for (const [name, state, comment] of s.evals) {
        const e = panel(page).locator(`[data-testid=eval-score][data-score="${name}"]`);
        await expect(e).toHaveClass(new RegExp(`score-${state}`));
        await expect(e.locator('.trace-eval-comment')).toHaveText(comment);
      }
    }
  });
}

// #1 (t0) is answered by Sock: it reaches Sock on tick 4 and generates until tick 6.
// #2 (t2) reaches Sock on tick 6 and generates until tick 8.
const twoToSock = {
  level: corridor({ models: [{ model: 'sock', x: 4, y: 0 }], requests: [req({ tier: 'medium' }), req({ tier: 'medium', at: 2, input: 'second' })] }),
  build: full,
};
const pressed = (page: Page) => panel(page).locator('[data-testid=trace-item][aria-pressed=true]');

test('traces can be shown as of a tick, gaining rows as things happen', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await showRun(page, { ...twoToSock, tick: 1 });
  await expect(traceItems(page)).toHaveCount(1);
  await expect(rows(page)).toHaveCount(1);
  await expect(traceItems(page).first()).toContainText('running');
  await showRun(page, { ...twoToSock, tick: 4 });
  await expect(traceItems(page)).toHaveCount(2);
  await traceItems(page).first().click();
  await expect(rows(page)).toHaveCount(2);
  await expect(panel(page).getByTestId('eval-score')).toHaveCount(0);
  await expect(detail(page).getByRole('region', { name: 'Output' })).toHaveCount(0);
  await showRun(page, { ...twoToSock, tick: 6 });
  await expect(panel(page).getByTestId('eval-score').locator('.trace-eval-name')).toHaveText(['Quality', 'Right-sized', 'Latency target']);
  await expect(traceItems(page).first()).toContainText('answered');
});

test('the panel follows the latest event until a trace is pinned', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await showRun(page, { ...twoToSock, tick: 1 });
  await expect(pressed(page)).toContainText('#1 Uma');
  await expect(panel(page)).toContainText('Following latest');
  await showRun(page, { ...twoToSock, tick: 2 });
  await expect(pressed(page)).toContainText('#2 Uma');
  await showRun(page, { ...twoToSock, tick: 4 });
  // #1 reaching Sock on tick 4 is newer than #2 being sent on tick 2.
  await expect(pressed(page)).toContainText('#1 Uma');
  await expect(rows(page).nth(1)).toHaveAttribute('aria-selected', 'true');

  await traceItems(page).nth(1).click();
  await expect(pressed(page)).toContainText('#2 Uma');
  await showRun(page, { ...twoToSock, tick: 6 });
  await expect(pressed(page)).toContainText('#2 Uma');
  await panel(page).getByRole('button', { name: 'Follow latest' }).click();
  await expect(pressed(page)).toContainText('#2 Uma');
  await showRun(page, { ...twoToSock, tick: 5 });
  await expect(pressed(page)).toContainText('#1 Uma');
});

test('pulse pins a trace and pulses its Error row three times', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  // #1 is answered by Tuna; #2 reaches Tuna over the $1 budget.
  await showRun(page, { level: corridor({ keyBudget: 1, requests: [req(), req({ at: 1 })] }), build: full });
  await traceItems(page).first().click();
  await expect(pressed(page)).toContainText('#1 Uma');
  await page.evaluate(() => (window as unknown as { tracebound: { pulse(id: number): void } }).tracebound.pulse(1));
  await expect(pressed(page)).toContainText('#2 Uma');
  const error = rows(page).nth(1);
  await expect(error).toHaveAttribute('aria-selected', 'true');
  await expect(error).toHaveAttribute('data-pulse', 'true');
  await expect(error).toHaveCSS('animation-iteration-count', '3');
  await expect(detail(page)).toContainText('429 spend_limit_exceeded');
  await expect(panel(page).getByRole('button', { name: 'Follow latest' })).toBeVisible();
});

test('input and output switch between Formatted and Raw', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await showRun(page, { level: corridor({ requests: [pii], guardrails: [{ kind: 'mask', x: 2, y: 0 }] }), build: aroundMask });
  await rows(page).nth(0).click();
  const input = detail(page).getByRole('region', { name: 'Input' });
  await expect(input).toContainText('user');
  await expect(input).toContainText('mail [REDACTED:EMAIL]');
  await expect(input.getByTestId('raw')).toHaveCount(0);
  await detail(page).getByRole('button', { name: 'Raw' }).click();
  await expect(detail(page).getByRole('button', { name: 'Raw' })).toHaveAttribute('aria-pressed', 'true');
  const raw = await input.getByTestId('raw').textContent();
  expect(JSON.parse(raw!)).toEqual({ messages: [{ role: 'user', content: 'mail [REDACTED:EMAIL]' }] });
  expect(JSON.parse((await detail(page).getByRole('region', { name: 'Output' }).getByTestId('raw').textContent())!))
    .toEqual({ role: 'assistant', content: 'hello' });
  await detail(page).getByRole('button', { name: 'Formatted' }).click();
  await expect(input.getByTestId('raw')).toHaveCount(0);
});

test('trace copy follows the Langfuse palette rules', async ({ page }) => {
  await open(page, 'Hello, Gateway');
  await showRun(page, { level: corridor({ models: [{ model: 'slopus', x: 4, y: 0 }] }), build: full });
  await rows(page).nth(1).click();
  const text = await panel(page).innerText();
  expect(text).not.toContain('·');
  const shouting = await panel(page).evaluate(p =>
    [...p.querySelectorAll('*')].filter(e => getComputedStyle(e).textTransform === 'uppercase').length);
  expect(shouting).toBe(0);
  for (const id of ['duration', 'cost']) {
    await expect(rows(page).nth(1).getByTestId(id)).toHaveCSS('font-family', /IBM Plex Mono/);
  }
  for (const v of await panel(page).locator('.trace-eval-value').all()) await expect(v).toHaveCSS('font-family', /IBM Plex Mono/);
  await expect(rows(page).nth(1).locator('.type-icon')).toHaveCSS('color', 'rgb(181, 44, 161)');
  await expect(rows(page).nth(0).locator('.type-icon')).toHaveCSS('color', 'rgb(0, 147, 75)');
});
