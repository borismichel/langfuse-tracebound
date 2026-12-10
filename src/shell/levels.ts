// The campaign as shipped: every levels/NN-*.json, inlined at build time, in file order.
// vite.config.ts strips `solutions` and `pressure` before they reach the bundle, so the type says so too.
import type { Level } from '../sim/level.gen.ts';

export type ShippedLevel = Omit<Level, 'solutions' | 'pressure'>;

const files = import.meta.glob<ShippedLevel>('../../levels/[0-9][0-9]-*.json', { eager: true, import: 'default' });

export const levels: readonly ShippedLevel[] = Object.keys(files).sort().map(path => files[path]!);
