// Every level as shipped, campaign then bonus levels: each levels/NN-*.json, inlined at build time, in file order.
// vite.config.ts strips `solutions` and `pressure` before they reach the bundle, so the type says so too.
import type { Level } from '../sim/level.gen.ts';

export type ShippedLevel = Omit<Level, 'solutions' | 'pressure'>;

const files = import.meta.glob<ShippedLevel>('../../levels/[0-9][0-9]-*.json', { eager: true, import: 'default' });

export const levels: readonly ShippedLevel[] = Object.keys(files).sort().map(path => files[path]!);

/** Levels 1–10, in order. Campaign complete opens after the last of them. */
export const campaign: readonly ShippedLevel[] = levels.filter(l => !l.bonus);

/** The bonus levels, listed after the campaign. */
export const bonusLevels: readonly ShippedLevel[] = levels.filter(l => l.bonus);

/** Campaign stars a player must hold before the bonus levels open. */
export const BONUS_UNLOCK_STARS = 25;

/** The player's best stars summed over the campaign levels. */
export function campaignStars(bestStars: (id: number) => number): number {
  return campaign.reduce((sum, l) => sum + bestStars(l.id), 0);
}
