// How the shell shows a model: its parody logo (inline SVG) and the model a tier needs.
import slopus from '../assets/models/slopus.svg?raw';
import sock from '../assets/models/sock.svg?raw';
import tuna from '../assets/models/tuna.svg?raw';
import { MODELS, type ModelSpec } from '../sim/models.ts';
import type { ModelId, Tier } from '../sim/level.gen.ts';

/** Each parody model's logo as SVG markup on a 24×24 view box. The board draws the same markup. */
export const MODEL_LOGOS: Record<ModelId, string> = { slopus, sock, tuna };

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
