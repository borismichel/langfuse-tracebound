// The parody models' logos, shared by the board and the shell so neither depends on the other for art.
import slopus from './slopus.svg?raw';
import sock from './sock.svg?raw';
import tuna from './tuna.svg?raw';
import type { ModelId } from '../../sim/level.gen.ts';

/** Each parody model's logo as SVG markup on a 24×24 view box. */
export const MODEL_LOGOS: Record<ModelId, string> = { slopus, sock, tuna };
