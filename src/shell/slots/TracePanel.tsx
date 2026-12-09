// The trace panel in the product chrome: the trace tree and its detail pane.
// The trace view (#31) owns this file and fills the panel's body.
import type { ShippedLevel } from '../levels.ts';

type Props = { level: ShippedLevel };

export function TracePanel({ level }: Props) {
  return (
    <section class="trace-panel" aria-label="Traces" data-testid="trace-panel" data-level={level.id}>
      <h2 class="panel-heading">Traces</h2>
      <p class="panel-empty">Each request's trace opens here when it is sent.</p>
    </section>
  );
}
