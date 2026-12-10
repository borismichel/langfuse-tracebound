// A level's best stars as three glyphs, for the level select, on the title screen and in a level's menu.
import type { Stars } from './progress.ts';

export function BestStars({ stars }: { stars: Stars }) {
  const label = stars === 0 ? 'Not cleared yet' : `Best ${stars} of 3 stars`;
  return (
    <span class="best-stars" data-testid="best-stars" title={label} aria-label={label} role="img">
      {'★'.repeat(stars) + '☆'.repeat(3 - stars)}
    </span>
  );
}
