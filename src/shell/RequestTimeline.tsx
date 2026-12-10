// The request timeline, floating on the left of a level: every request in send order on a tick
// ruler, with its send tick, the model its tier needs and its safety marker, and the gaps between
// send ticks drawn. In planning all are dimmed. During a run each lights up as a chat when it is
// sent and shows what happens to it; the output answers it in a bubble in the colour of the model
// that answered. Chats never fold, so nothing jumps, and the timeline stays at the newest chat.
// Failed chats get a red ring, their status and a red card, plus each failure's own change
// (spec: Failure presentation, its table).
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ModelId, Request } from '../sim/level.gen.ts';
import { FAILURE_TITLE, MSG, type FailureKind } from '../sim/messages.ts';
import { MODELS } from '../sim/models.ts';
import type { Playback } from '../sim/playback.ts';
import { maskPii } from '../sim/sim.ts';
import type { ShippedLevel } from './levels.ts';
import { OUTCOME_TEXT } from './outcomes.ts';
import { ModelLogo, modelForTier } from './models.tsx';
import { useRunning } from './running.ts';

type Props = { level: ShippedLevel };

/** What has happened to one request by tick `t`. */
interface Chat {
  sent: boolean;
  masked: boolean;
  status: string;
  /** The model's output, once it has landed. */
  output: string | null;
  /** The model that was charged for it: the one that answers, bigger than the tier needs when over-provisioned. */
  model: ModelId | null;
  blocked: boolean;
  failed: boolean;
  /** Sent and not yet answered, blocked or failed. */
  inFlight: boolean;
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
  const chat: Chat = { sent: false, masked: false, status: '', output: null, model: null, blocked: false, failed: false, inFlight: false, failure: null };
  let resolved = false;
  for (const e of p.events) {
    if (e.t > t) break;
    if ('request' in e && e.request !== id && e.kind !== 'failed') continue;
    switch (e.kind) {
      case 'sent': chat.sent = true; chat.status = OUTCOME_TEXT.sent; break;
      case 'masked': if (e.masked.length) { chat.masked = true; chat.status = OUTCOME_TEXT.maskedStatus; } break;
      case 'charged': chat.model = e.model; chat.status = OUTCOME_TEXT.generating(MODELS[e.model].name); break;
      case 'answered':
        chat.output = p.final.requests[id]!.req.output;
        chat.status = OUTCOME_TEXT.answeredStatus(e.overProvisioned);
        resolved = true;
        break;
      case 'blocked': chat.blocked = true; chat.status = OUTCOME_TEXT.blocked; resolved = true; break;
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
  chat.inFlight = chat.sent && !resolved && !chat.failed;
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

export function RequestTimeline({ level }: Props) {
  const run = useRunning();
  const p = run.playback;
  const order = level.requests.map((req, id) => ({ req, id })).sort((a, b) => a.req.at - b.req.at || a.id - b.id);
  const chats = order.map(({ req, id }) => ({ req, id, chat: p ? chatAt(p, id, run.tick) : null }));

  // During a run the timeline stays at the newest chat, like a chat app, as answers grow the chats above it.
  const scroller = useRef<HTMLOListElement>(null);
  const newest = chats.filter(c => c.chat?.sent).length;
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box || !p || !newest) return;
    const el = box.querySelectorAll<HTMLElement>('.request-sent')[newest - 1];
    if (el) box.scrollTo({ top: el.offsetTop + el.offsetHeight - box.clientHeight + 12, behavior: 'smooth' });
  });

  let prev = order[0]?.req.at ?? 0;
  return (
    <section class="timeline" aria-label="Incoming requests">
      <header class="timeline-head">
        <h2>Incoming requests</h2>
        {p && <span class="timeline-now">now <span class="mono">t{run.tick}</span></span>}
      </header>
      <ol class="timeline-list" ref={scroller}>
        {chats.map(({ req, id, chat }) => {
          const needed = modelForTier(req.tier);
          const answeredBy = chat?.model ?? needed.id;
          const user = level.users.find(u => u.id === req.user);
          const name = user?.name ?? req.user;
          const gap = req.at - prev;
          prev = req.at;
          const sent = chat?.sent ?? false;
          const cls = ['request', sent ? 'request-sent' : 'request-unsent', chat?.inFlight ? 'request-in-flight' : '', chat?.failed ? 'request-failed' : ''];
          return (
            <li key={id} class={cls.filter(Boolean).join(' ')} data-request={id + 1} data-sent={String(sent)}>
              {gap > 0 && <span class="timeline-gap mono" aria-hidden="true">+{gap}t</span>}
              <span class="timeline-tick mono">t{req.at}</span>
              <span class={`timeline-dot timeline-dot-${needed.id}`} aria-hidden="true">{id + 1}</span>
              <div class="chat">
                <div class={`chat-bubble chat-input${chat?.blocked ? ' request-blocked' : ''}`}>
                  <div class="request-head">
                    <span class="request-user">{name}</span>
                    <span class="request-number mono">#{id + 1}</span>
                    <span class={`chip chip-model chip-${needed.id}`} data-testid="needed-model">
                      <ModelLogo model={needed.id} size={12} />{needed.name}
                    </span>
                    {req.safety === 'pii' && !chat?.masked && <span class="chip chip-pii" data-testid="safety-marker">🔒 PII</span>}
                    {req.safety === 'malicious' && <span class="chip chip-attack" data-testid="safety-marker">⚠ Attack</span>}
                  </div>
                  <p class="request-input"><Input req={req} masked={chat?.masked ?? false} leaked={chat?.failure?.kind === 'piiLeak'} /></p>
                  {!chat?.output && chat?.status && <p class="request-status" data-testid="chat-status">{chat.status}</p>}
                  {chat?.failure?.kind === 'falsePositive' && <p class="request-output request-output-error mono">{MSG.blocked}</p>}
                </div>
                {chat?.output && (
                  <div class={`chat-answer chat-answer-${answeredBy}`}>
                    <div class={`chat-bubble${chat.failure?.kind === 'jailbreak' ? ' request-output-jailbreak mono' : chat.failure?.kind === 'evalFailed' ? ' request-output-weak' : ''}`}>
                      <p class="request-output" data-testid="chat-output">{chat.output}</p>
                      <p class="request-status" data-testid="chat-status">{chat.status}</p>
                    </div>
                    <span class="chat-avatar"><ModelLogo model={answeredBy} size={16} /></span>
                  </div>
                )}
                {chat?.failure?.kind === 'evalFailed' && (
                  <span class="chip request-eval mono">quality 0: needs {req.tier}-tier reasoning</span>
                )}
                {chat?.failure && (
                  <p class="request-failure" data-testid="chat-failure">
                    <b>{chat.failure.title}.</b>{' '}
                    {chat.failure.code && <><span class="mono">{chat.failure.code}</span><br /></>}
                    {chat.failure.text}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
