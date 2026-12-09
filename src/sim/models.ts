// The parody model catalogue. Fixed for the whole campaign; levels only place models.
import type { ModelId, Tier } from './level.gen.ts';

export interface ModelSpec {
  id: ModelId;
  name: string;
  tier: Tier;
  /** USD charged to the key per request the model receives. */
  cost: number;
  /** Ticks the model spends generating; counts towards latency. */
  genTicks: number;
}

export const MODELS: Record<ModelId, ModelSpec> = {
  tuna: { id: 'tuna', name: 'Tuna', tier: 'small', cost: 1, genTicks: 1 },
  sock: { id: 'sock', name: 'Sock', tier: 'medium', cost: 2, genTicks: 2 },
  slopus: { id: 'slopus', name: 'Slopus', tier: 'large', cost: 3, genTicks: 3 },
};

export const TIER_RANK: Record<Tier, number> = { small: 1, medium: 2, large: 3 };
