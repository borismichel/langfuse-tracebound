// The bonus levels, listed after the campaign in the level select, on the title screen and in a level's menu.
// They open once the player holds BONUS_UNLOCK_STARS stars across the campaign levels.
import type { ComponentChildren } from 'preact';
import { BONUS_UNLOCK_STARS, bonusLevels, campaignStars, type ShippedLevel } from './levels.ts';
import { useProgress } from './progress.ts';

type Props = {
  /** Class prefix of the list it follows: `level-select` (the title screen) or `level-menu` (a level's top bar). */
  variant: 'level-select' | 'level-menu';
  /** Draws one bonus level's button content; `open` says whether it can be played. */
  item: (level: ShippedLevel, open: boolean) => ComponentChildren;
};

export function BonusLevels({ variant, item }: Props) {
  const progress = useProgress();
  if (bonusLevels.length === 0) return null;
  const held = campaignStars(id => progress.get(id).stars);
  const open = held >= BONUS_UNLOCK_STARS;
  return (
    <section class={`${variant}-bonus`} aria-label="Bonus levels">
      <h2 class={`${variant}-bonus-heading`}>Bonus levels</h2>
      {!open && (
        <p class={`${variant}-bonus-lock`} data-testid="bonus-lock">
          Opens at <span class="mono">{BONUS_UNLOCK_STARS}</span> ★. You have <span class="mono">{held}</span>.
        </p>
      )}
      <ol class={variant === 'level-menu' ? 'level-menu-list' : 'level-select'} aria-label="Bonus levels">
        {bonusLevels.map(l => <li key={l.id}>{item(l, open)}</li>)}
      </ol>
    </section>
  );
}
