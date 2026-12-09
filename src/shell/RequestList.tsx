// The incoming-request panel: every request in send order, with its send tick, the model its
// tier needs and its safety marker. A request stays dimmed until it is sent, so in planning all are.
import type { ShippedLevel } from './levels.ts';
import { ModelLogo, modelForTier } from './models.tsx';

type Props = {
  level: ShippedLevel;
  /** Ids (indexes into level.requests) of requests already sent. Empty during planning. */
  sent?: ReadonlySet<number>;
};

export function RequestList({ level, sent = new Set() }: Props) {
  const order = level.requests.map((req, id) => ({ req, id })).sort((a, b) => a.req.at - b.req.at || a.id - b.id);
  return (
    <section class="request-panel" aria-label="Incoming requests">
      <h2 class="panel-heading">Incoming requests</h2>
      <ol class="request-list">
        {order.map(({ req, id }) => {
          const model = modelForTier(req.tier);
          const user = level.users.find(u => u.id === req.user);
          return (
            <li key={id} class={sent.has(id) ? 'request' : 'request request-unsent'} data-sent={String(sent.has(id))}>
              <div class="request-head">
                <span class="request-number mono">#{id + 1}</span>
                <span class="request-user">{user?.name ?? req.user}</span>
                <span class="request-at mono">t{req.at}</span>
              </div>
              <div class="request-tags">
                <span class={`chip chip-model chip-${model.id}`} data-testid="needed-model">
                  <ModelLogo model={model.id} size={12} />{model.name}
                </span>
                {req.safety === 'pii' && <span class="chip chip-pii" data-testid="safety-marker">🔒 PII</span>}
                {req.safety === 'malicious' && <span class="chip chip-attack" data-testid="safety-marker">⚠ Attack</span>}
              </div>
              <p class="request-input">{req.input}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
