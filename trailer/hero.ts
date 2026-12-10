// The trailer's hero shot as a real level: Ada sends one large-tier request carrying an email
// address, the route takes it through the Mask, and it ends on Slopus. The trailer plays it
// back through the sim, so the cube's path, the masking and the trace are the game's own. A junction
// after the Mask sends it up towards Slopus and swings to Tuna's branch behind it. A made-up board,
// so the trailer gives away no level's solution.
import type { Build, Level } from '../src/sim/level.gen.ts';

export const HERO_INPUT = "I'm Ada, ada@lovelace.dev. Plan our Q3 launch, step by step.";
export const HERO_EMAIL = 'ada@lovelace.dev';

export const HERO: Level = {
  id: 0,
  name: 'Trailer',
  grid: { w: 9, h: 5 },
  maxTicks: 30,
  keyBudget: 3,
  pieces: { straight: 5, curve: 4, junction: 1 },
  users: [{ id: 'ada', name: 'Ada', x: 0, y: 2, facing: 'E' }],
  models: [
    { model: 'slopus', x: 8, y: 2 },
    { model: 'sock', x: 8, y: 0 },
    { model: 'tuna', x: 8, y: 4 },
  ],
  guardrails: [{ kind: 'mask', x: 4, y: 3 }, { kind: 'block', x: 4, y: 0 }],
  requests: [{
    user: 'ada', at: 0, tier: 'large', safety: 'pii', input: HERO_INPUT,
    output: 'Here is a 12-week launch plan in four phases: research, build, beta, launch.',
    pii: [{ text: HERO_EMAIL, label: 'EMAIL' }],
  }],
  stars: { cost: 3, latency: 16 },
  solutions: [],
} as unknown as Level;

export const HERO_BUILD: Build = {
  pieces: [
    { kind: 'link', x: 1, y: 2, sides: 'EW' },
    { kind: 'link', x: 2, y: 2, sides: 'SW' },
    { kind: 'link', x: 2, y: 3, sides: 'NE' },
    { kind: 'link', x: 3, y: 3, sides: 'EW' },
    { kind: 'link', x: 5, y: 3, sides: 'EW' },
    { kind: 'junction', x: 6, y: 3, stem: 'W', branches: ['N', 'S'], branch: 0 },
    { kind: 'link', x: 6, y: 4, sides: 'NE' },
    { kind: 'link', x: 7, y: 4, sides: 'EW' },
    { kind: 'link', x: 6, y: 2, sides: 'ES' },
    { kind: 'link', x: 7, y: 2, sides: 'EW' },
  ],
};
