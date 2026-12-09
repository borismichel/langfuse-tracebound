// The incoming-request panel: every request in send order, with its send tick, the model its
// tier needs and its safety marker. In planning all are dimmed. During a run each lights up as a
// chat when it is sent, shows what happens to it, and folds to one line about two seconds after
// it resolves (a click reopens it). Failed chats stay open with a red ring, their status and a red
// card, plus each failure's own change (spec: Failure presentation, its table).
import { useEffect, useState } from 'preact/hooks';
import type { Request } from '../sim/level.gen.ts';
import { FAILURE_TITLE, MSG, type FailureKind } from '../sim/messages.ts';
import { MODELS } from '../sim/models.ts';
import type { Playback } from '../sim/playback.ts';
import { maskPii } from '../sim/sim.ts';
import type { ShippedLevel } from './levels.ts';
import { OUTCOME_TEXT } from './outcomes.ts';
import { ModelLogo, modelForTier } from './models.tsx';
import { TICK_MS, useRunning } from './running.ts';

type Props = { level: ShippedLevel };

/** About two seconds, on the run clock. */
const FOLD_TICKS = Math.ceil(2000 / TICK_MS);

/** What has happened to one request by tick `t`. */
interface Chat {
  sent: boolean;
  masked: boolean;
  status: string;
  /** The model's output, once it has landed. */
  output: string | null;
  blocked: boolean;
  failed: boolean;
  /** The tick it was answered or blocked. */
  resolvedAt: number | null;
  /** The one line it folds to. */
  summary: string;
  /** The failure that ended the run on this request (the culprit, or the request it collided with). */
  failure: FailedChat | null;
}

interface FailedChat {
  kind: FailureKind;
  title: string;
  /** The HTTP code line of the red card, where the real gateway returns one (429, 503). */
  code: string | null;
  /** The red card's text. */
  text: string;
}

/** The red card of a failed chat: the sim's text, its HTTP code on a line of its own, and who a collision hit. */
function failedChat(p: Playback, id: number): FailedChat {
  const f = p.final.failure!;
  let code: string | null = null, text = f.message;
  if (f.kind === 'overBudget' || f.kind === 'outage') {
    const at = f.message.indexOf('. ');
    code = f.message.slice(0, at);
    text = f.message.slice(at + 2);
  }
  if (f.kind === 'collision') {
    const mate = f.request === id ? f.other : f.request;
    if (mate !== null) text += ` Collided with #${mate + 1}.`;
  }
  return { kind: f.kind, title: FAILURE_TITLE[f.kind], code, text };
}

function chatAt(p: Playback, id: number, t: number): Chat {
  const chat: Chat = { sent: false, masked: false, status: '', output: null, blocked: false, failed: false, resolvedAt: null, summary: '', failure: null };
  for (const e of p.events) {
    if (e.t > t) break;
    if ('request' in e && e.request !== id && e.kind !== 'failed') continue;
    switch (e.kind) {
      case 'sent': chat.sent = true; chat.status = OUTCOME_TEXT.sent; break;
      case 'masked': if (e.masked.length) { chat.masked = true; chat.status = OUTCOME_TEXT.maskedStatus; } break;
      case 'charged': chat.status = OUTCOME_TEXT.generating(MODELS[e.model].name); break;
      case 'answered':
        chat.output = p.final.requests[id]!.req.output;
        chat.status = OUTCOME_TEXT.answeredStatus(e.overProvisioned);
        chat.summary = OUTCOME_TEXT.answered;
        chat.resolvedAt = e.t;
        break;
      case 'blocked': chat.blocked = true; chat.status = OUTCOME_TEXT.blocked; break;
      case 'failed': {
        const f = p.final.failure;
        if (!f || (e.request !== id && f.other !== id)) break;
        chat.failed = true;
        chat.failure = failedChat(p, id);
        chat.status = OUTCOME_TEXT.failed(chat.failure.title);
        // A content or eval failure: the model answered anyway.
        if (e.request === id && (f.kind === 'piiLeak' || f.kind === 'evalFailed')) chat.output = p.final.requests[id]!.req.output;
        if (e.request === id && f.kind === 'jailbreak') chat.output = MSG.jailbreakOutput;
        break;
      }
      default: break;
    }
  }
  if (chat.blocked && !chat.failed) { chat.resolvedAt = p.events.find(e => e.kind === 'blocked' && e.request === id)!.t; chat.summary = OUTCOME_TEXT.blockedSummary; }
  return chat;
}

/** The input, with personal data highlighted, overwritten character by character once masked. */
function Input({ req, masked, leaked }: { req: Request; masked: boolean; leaked: boolean }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!masked) { setShown(0); return; }
    const longest = Math.max(0, ...(req.pii ?? []).map(p => p.text.length));
    let i = 0;
    const iv = window.setInterval(() => { i += 2; setShown(i); if (i >= longest) clearInterval(iv); }, 30);
    return () => clearInterval(iv);
  }, [masked]);
  const pii = req.pii ?? [];
  if (!pii.length) return <>{req.input}</>;
  const parts: (string | { text: string; label: string })[] = [];
  let rest = req.input;
  for (const p of pii) {
    const at = rest.indexOf(p.text);
    if (at === -1) continue;
    parts.push(rest.slice(0, at), p);
    rest = rest.slice(at + p.text.length);
  }
  parts.push(rest);
  return (
    <>
      {parts.map((part, i) => {
        if (typeof part === 'string') return part;
        if (!masked) return <span key={i} class={leaked ? 'request-pii request-pii-leak' : 'request-pii'}>{part.text}</span>;
        const done = shown >= part.text.length;
        const text = done ? maskPii(part.text, [part]) : '█'.repeat(shown) + part.text.slice(shown);
        return <span key={i} class={done ? 'request-pii request-pii-masked mono' : 'request-pii request-pii-masking'}>{text}</span>;
      })}
    </>
  );
}

export function RequestList({ level }: Props) {
  const run = useRunning();
  const p = run.playback;
  // Chats the player has opened or closed by hand, which overrides the automatic fold.
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  useEffect(() => setToggled({}), [p]);
  const order = level.requests.map((req, id) => ({ req, id })).sort((a, b) => a.req.at - b.req.at || a.id - b.id);
  return (
    <section class="request-panel" aria-label="Incoming requests">
      <h2 class="panel-heading">Incoming requests</h2>
      <ol class="request-list">
        {order.map(({ req, id }) => {
          const model = modelForTier(req.tier);
          const user = level.users.find(u => u.id === req.user);
          const name = user?.name ?? req.user;
          const chat = p ? chatAt(p, id, run.tick) : null;
          const sent = chat?.sent ?? false;
          const autoFold = chat?.resolvedAt != null && !chat.failed && run.clock >= chat.resolvedAt + FOLD_TICKS;
          const folded = chat?.resolvedAt != null && !chat.failed ? toggled[id] ?? autoFold : false;
          const cls = ['request', sent ? 'request-sent' : 'request-unsent', chat?.failed ? 'request-failed' : '', folded ? 'request-folded' : ''].filter(Boolean).join(' ');
          return (
            <li key={id} class={cls} data-request={id + 1} data-sent={String(sent)} data-folded={chat?.resolvedAt != null ? String(folded) : undefined}>
              {folded ? (
                <button type="button" class="request-summary" onClick={() => setToggled(t => ({ ...t, [id]: false }))}>
                  <ModelLogo model={model.id} size={12} />{name} <span class="mono">#{id + 1}</span> {chat!.summary}
                </button>
              ) : (
                <>
                  <div class="request-head">
                    {chat?.resolvedAt != null && !chat.failed
                      ? <button type="button" class="request-summary request-fold" aria-label={`${name} #${id + 1}, fold`}
                          onClick={() => setToggled(t => ({ ...t, [id]: true }))}>
                          <span class="request-number mono">#{id + 1}</span><span class="request-user">{name}</span>
                        </button>
                      : <><span class="request-number mono">#{id + 1}</span><span class="request-user">{name}</span></>}
                    <span class="request-at mono">t{req.at}</span>
                  </div>
                  <div class="request-tags">
                    <span class={`chip chip-model chip-${model.id}`} data-testid="needed-model">
                      <ModelLogo model={model.id} size={12} />{model.name}
                    </span>
                    {req.safety === 'pii' && !chat?.masked && <span class="chip chip-pii" data-testid="safety-marker">🔒 PII</span>}
                    {req.safety === 'malicious' && <span class="chip chip-attack" data-testid="safety-marker">⚠ Attack</span>}
                  </div>
                  <p class={`request-input request-bubble-${model.id}${chat?.blocked ? ' request-blocked' : ''}`}>
                    <Input req={req} masked={chat?.masked ?? false} leaked={chat?.failure?.kind === 'piiLeak'} />
                  </p>
                  {chat?.status && <p class="request-status" data-testid="chat-status">{chat.status}</p>}
                  {chat?.failure?.kind === 'falsePositive' && <p class="request-output request-output-error mono">{MSG.blocked}</p>}
                  {chat?.output && (
                    <p class={`request-output${chat.failure?.kind === 'jailbreak' ? ' request-output-jailbreak mono' : chat.failure?.kind === 'evalFailed' ? ' request-output-weak' : ''}`}
                      data-testid="chat-output">{chat.output}</p>
                  )}
                  {chat?.failure?.kind === 'evalFailed' && (
                    <span class="chip request-eval mono">eval 0.0 needs {req.tier}-tier reasoning</span>
                  )}
                  {chat?.failure && (
                    <p class="request-failure" data-testid="chat-failure">
                      <b>{chat.failure.title}.</b>{' '}
                      {chat.failure.code && <><span class="mono">{chat.failure.code}</span><br /></>}
                      {chat.failure.text}
                    </p>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
