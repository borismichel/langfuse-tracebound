// What the shell says about each playback event, shared by the chats (RequestList.tsx) and the
// board's floating labels (Run.tsx), so the two never drift apart. Failure and status text comes
// from the sim's messages module.
import { MSG } from '../sim/messages.ts';

export const OUTCOME_TEXT = {
  sent: 'in flight',
  masked: (labels: readonly string[]) => `${labels.join(', ')} masked`,
  maskedStatus: 'masked, in flight',
  generating: (model: string) => `${model} is generating…`,
  /** The cap float when a request reaches a model. */
  charged: (cost: number) => `+$${cost}`,
  answered: '✓ answered',
  answeredStatus: (overProvisioned: boolean) => (overProvisioned ? 'answered, over-provisioned' : 'answered'),
  blocked: MSG.blocked,
  blockedSummary: 'blocked',
  failed: (title: string) => `failed: ${title}`,
} as const;
