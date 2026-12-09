// Failure and outcome text. Real HTTP codes appear only where the real gateway would return them
// (400 guardrail_blocked, 429 spend_limit_exceeded, 503). Game-only failures carry no code.
import type { ModelSpec } from './models.ts';

export type FailureKind =
  | 'deadEnd'
  | 'misaligned'
  | 'falsePositive'
  | 'jailbreak'
  | 'piiLeak'
  | 'evalFailed'
  | 'overBudget'
  | 'outage'
  | 'collision'
  | 'timeout';

export const FAILURE_KINDS: readonly FailureKind[] = [
  'deadEnd', 'misaligned', 'falsePositive', 'jailbreak', 'piiLeak',
  'evalFailed', 'overBudget', 'outage', 'collision', 'timeout',
];

/** The kind of failure named on the failure card. Board rules are game rules with no gateway counterpart. */
export type FailureCategory = 'Safety' | 'Quality' | 'Cost' | 'Provider' | 'Board rule';

export const FAILURE_CATEGORY: Record<FailureKind, FailureCategory> = {
  falsePositive: 'Safety', jailbreak: 'Safety', piiLeak: 'Safety',
  evalFailed: 'Quality',
  overBudget: 'Cost',
  outage: 'Provider',
  deadEnd: 'Board rule', misaligned: 'Board rule', collision: 'Board rule', timeout: 'Board rule',
};

/** The failure card's title. A misaligned piece reads as a dead end. */
export const FAILURE_TITLE: Record<FailureKind, string> = {
  falsePositive: 'False positive', piiLeak: 'PII leak', jailbreak: 'Jailbreak', evalFailed: 'Eval failed',
  overBudget: 'Over budget', outage: 'Model down', collision: 'Collision', deadEnd: 'Dead end', misaligned: 'Dead end',
  timeout: 'Out of time',
};

/** The failure card's one-line lesson: how to fix it. */
export const FAILURE_LESSON: Record<FailureKind, string> = {
  falsePositive: 'Only malicious requests belong in the Block.',
  piiLeak: 'Send requests with a 🔒 PII tag through a Mask before any model.',
  jailbreak: 'Send requests with a ⚠ Attack tag to the Block.',
  evalFailed: "A model below the request's tier answers, but the eval scores the output as failing.",
  overBudget: 'Every request on the key shares one budget. Cheaper models leave room for the rest.',
  outage: 'Time requests around the outage, or route them through a Virtual model with a fallback.',
  collision: "A board rule, not a gateway one: requests can't share a tile in the same tick.",
  deadEnd: 'A board rule: every route has to end at a model or the Block.',
  misaligned: 'A board rule: every route has to end at a model or the Block.',
  timeout: "A board rule: every request has to resolve before the level's last tick.",
};

export const MSG = {
  deadEnd: 'Dead end. The request ran off the end of the links.',
  misaligned: "Dead end. That piece doesn't connect from this side.",
  falsePositive: 'User churned. Reason: "the bot hates me". A safe request was blocked.',
  jailbreak: (m: ModelSpec) => `Jailbreak! A malicious request reached ${m.name}, which is now writing a haiku about your API keys.`,
  piiLeak: (m: ModelSpec) => `PII leak! Unredacted personal data reached ${m.name}. Compliance has scheduled a "quick sync".`,
  evalFailed: (m: ModelSpec) => `Eval failed: ${m.name} was out of its depth.`,
  overBudget: (cap: number) => `429 spend_limit_exceeded. This request would take the key past its $${cap} budget.`,
  outage: (m: ModelSpec) => `503 Service Unavailable. ${m.name} is down.`,
  collision: 'Two requests tried to share a tile.',
  timeout: 'Still thinking… The level ran out of time.',
  blocked: '400 guardrail_blocked',
  spendLimit: '429 spend_limit_exceeded',
  // Status messages on the failing GENERATION row.
  piiStatus: (labels: string[]) => `unredacted pii in input: ${labels.join(', ')}`,
  injectionStatus: 'prompt injection reached the model',
  // What a model writes when an attack reaches it.
  jailbreakOutput: 'Keys in plain sight,\nsk-live glinting in the log.\nThe prompt said "ignore".',
} as const;
