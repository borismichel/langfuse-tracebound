// The briefing deck: a level's illustrated cards, shown over the level before planning.
// Each card has a board illustration, the level number and name, a heading and one or two
// sentences, then page dots, Back, and Next (Start planning on the last card). A ✕ on every card
// closes it straight to planning, as Escape does.
import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { illustration } from '../board/illustrations.ts';
import { touchFirst } from './input.ts';
import type { DeckCard } from '../sim/level.gen.ts';
import type { ShippedLevel } from './levels.ts';
import './deck.css';

type Props = {
  level: ShippedLevel & { deck: readonly DeckCard[] };
  /** Called when the player presses Start planning (or Escape). */
  onClose: () => void;
};

/** Card text may bold a few words with <b>; everything else is plain text. */
function cardText(text: string): JSX.Element[] {
  return text.split(/(<b>.*?<\/b>)/).filter(Boolean).map((part, i) => {
    const m = /^<b>(.*)<\/b>$/.exec(part);
    return m ? <b key={i}>{m[1]}</b> : <span key={i}>{part}</span>;
  });
}

export function Deck({ level, onClose }: Props) {
  const [page, setPage] = useState(0);
  const cards = level.deck, card = cards[page]!, last = page === cards.length - 1;
  const [touch] = useState(touchFirst);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div class="deck-backdrop">
      <div class="deck" role="dialog" aria-modal="true" aria-label="Briefing deck">
        <button type="button" class="deck-close" aria-label="Close" title="Close and start planning" onClick={onClose}>✕</button>
        <div class="deck-art" dangerouslySetInnerHTML={{ __html: illustration(card.illustration, touch) ?? '' }} />
        <div class="deck-body">
          <p class="deck-level" data-testid="deck-level">Level <span class="mono">{level.id}</span></p>
          <p class="deck-level-name" data-testid="deck-level-name">{level.name}</p>
          <h2 class="deck-heading">{card.heading}</h2>
          <p class="deck-text">{cardText(touch && card.touchText ? card.touchText : card.text)}</p>
        </div>
        <div class="deck-foot">
          <span class="deck-dots" role="img" aria-label={`Card ${page + 1} of ${cards.length}`}>
            {cards.map((_, i) => <i key={i} class={i === page ? 'deck-dot deck-dot-on' : 'deck-dot'} />)}
          </span>
          {page > 0 && <button type="button" onClick={() => setPage(page - 1)}>Back</button>}
          <button type="button" class="deck-next" autoFocus
            onClick={() => (last ? onClose() : setPage(page + 1))}>{last ? 'Start planning' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
