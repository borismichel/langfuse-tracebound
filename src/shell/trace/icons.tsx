// Observation type icons and hues, as in Langfuse's product UI: one hue and one icon per type.
// Icon shapes are Lucide's (ISC licence): list-tree, fan, circle-dot and shield-check.
import type { Observation } from '../../sim/sim.ts';

export type ObservationType = 'TRACE' | Observation['type'];

/** Sentence-case type names, as Langfuse labels its type badges. */
export const TYPE_LABEL: Record<ObservationType, string> = {
  TRACE: 'Trace', GENERATION: 'Generation', EVENT: 'Event', GUARDRAIL: 'Guardrail',
};

const PATHS: Record<ObservationType, string> = {
  TRACE: '<path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/>',
  GENERATION: '<path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618l1.45-5.412Z"/><path d="M12 12v.01"/>',
  EVENT: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="1"/>',
  GUARDRAIL: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
};

/** The type's icon, stroked in its hue (`.type-<type>` sets the colour). */
export function TypeIcon({ type, size = 16 }: { type: ObservationType; size?: number }) {
  return (
    <svg class={`type-icon type-${type.toLowerCase()}`} data-type={type} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
      role="img" aria-label={TYPE_LABEL[type]} dangerouslySetInnerHTML={{ __html: PATHS[type] }} />
  );
}

/** A filled tile in the type's hue with a white icon, for detail headers. */
export function TypeTile({ type }: { type: ObservationType }) {
  return (
    <span class={`type-tile type-${type.toLowerCase()}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PATHS[type] }} />
    </span>
  );
}
