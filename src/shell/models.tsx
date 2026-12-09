// How the shell shows a model: its parody logo (inline SVG) and the model a tier needs.
import { MODEL_LOGOS } from '../assets/models/logos.ts';
import { MODELS, type ModelSpec } from '../sim/models.ts';
import type { ModelId, Tier } from '../sim/level.gen.ts';

/** The smallest model that answers a request of this tier: how the shell shows a tier. */
export function modelForTier(tier: Tier): ModelSpec {
  return Object.values(MODELS).find(m => m.tier === tier)!;
}

export function ModelLogo({ model, size = 14 }: { model: ModelId; size?: number }) {
  return (
    <span class="model-logo" aria-hidden="true" style={{ width: `${size}px`, height: `${size}px` }}
      dangerouslySetInnerHTML={{ __html: MODEL_LOGOS[model] }} />
  );
}
