// The failure card's title and lesson for every failure (spec #26: Failure presentation, its table).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAILURE_KINDS, FAILURE_LESSON, FAILURE_TITLE } from '../src/sim/messages.ts';

const TABLE = {
  falsePositive: ['False positive', 'Only malicious requests belong in the Block.'],
  piiLeak: ['PII leak', 'Send requests with a 🔒 PII tag through a Mask before any model.'],
  jailbreak: ['Jailbreak', 'Send requests with a ⚠ Attack tag to the Block.'],
  evalFailed: ['Eval failed', "A model below the request's tier answers, but the eval scores the output as failing."],
  overBudget: ['Over budget', 'Every request on the key shares one budget. Cheaper models leave room for the rest.'],
  outage: ['Model down', 'Time requests around the outage, or route them through a Virtual model with a fallback.'],
  collision: ['Collision', "A board rule, not a gateway one: requests can't share a tile in the same tick."],
  deadEnd: ['Dead end', 'A board rule: every route has to end at a model or the Block.'],
  misaligned: ['Dead end', 'A board rule: every route has to end at a model or the Block.'],
  timeout: ['Out of time', "A board rule: every request has to resolve before the level's last tick."],
} as const;

test('every failure has the title and lesson of the failure table', () => {
  for (const kind of FAILURE_KINDS) {
    assert.deepEqual([FAILURE_TITLE[kind], FAILURE_LESSON[kind]], TABLE[kind], kind);
  }
});
