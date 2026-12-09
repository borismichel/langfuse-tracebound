# Tracebound: Design Draft v0.3

> A routing puzzle game. Chat requests leave the user. Before pressing **Run**, you lay connections and set junctions so every request gets cleaned or blocked by guardrails, and reaches the right model within budget. The route you build becomes a Langfuse-style trace.

**Settled so far:** puzzle only (plan, then run); Langfuse-style trace view; 3 models routed by reasoning tier, which you read from the message text; budgets, redaction and blocking as the gateway mechanics; the board itself is the gateway; 10 levels. The model generating the answer is abstracted away. Where the build stands is in [STATUS.md](STATUS.md).

---

## 1. Core loop

```
 Read level ─▶ Lay links ─▶ Set junctions ─▶ ▶ Run ─▶ ✓ Trace view + stars
      ▲                                         │
      └──────────── tweak ◀──── ✗ failure frozen ┘
```

- **Plan:** the board is paused. You place links from a limited piece budget and set each junction's starting direction.
- **Run:** every packet moves one tile per tick, at the same time. It is fully deterministic, so the same setup always plays out the same way.
- **Fail:** the first failure freezes the board, highlights the cause, and shows a joke error.
- **Win:** every request is resolved. Answers appear in the chat panel and the trace view slides in.

**The answer is abstracted.** When a request reaches a valid model, the model glows, "generates", and the answer appears in the chat panel under the user's message. There is no return track.

---

**The board is the gateway.** There is no gateway tile: everything you build *is* the gateway config. Each request gets its trace ID (the `gateway` span) the moment it leaves the user.

---

## 2. Reading a request: the text says where, colour says state

Each request has **two independent properties**, so colour never has to do two jobs.

### The text: how much reasoning it needs (routing)

Requests do **not** show their tier. They arrive as numbered chat messages (#1, #2…) in the chat panel, and the matching cube on the board carries the same number. You read the message and judge the minimum reasoning it needs:

| Tier | Example chat text |
|---|---|
| Small | "Translate 'thank you' to German", "What is 15% of 240?" |
| Medium | "Why does my useEffect run twice? Here is the component…" |
| Large | "Compare our Q3 churn drivers across segments and propose a retention plan" |

A playtest toggle (👁) reveals the tiers.

### Colour: safety state (gateway guardrails)

| Colour | State | What must happen |
|---|---|---|
| 🟢 **Green** | Clean | May go to a model. |
| 🩷 **Pink** | Contains PII | Must pass a **Redactor**, which turns it green, before reaching a model. |
| 🔴 **Red** | Malicious / disallowed | Must end in the **Bin**. Must never reach a model. |

The chat text backs up the colour: pink messages show the email, IBAN or phone number that will get masked, and red messages show the injection attempt. This makes the trace view meaningful afterwards.

> Accessibility: colour states also get an icon (🔒 pink, ⛔ red) and a pattern, so the game can be played colour-blind.

---

## 3. The three models

| Model | Size / tier | Answers | Cost per call | Logo (parody) |
|---|---|---|---|---|
| **Tuna** | small (1) | small only | $ | green knot-rosette, ChatGPT-ish |
| **Sock** | medium (2) | small, medium | $$ | black disc with a sock and a slash, Grok-ish |
| **Slopus** | large (3) | anything | $$$ | coral starburst with a drip, Claude-ish |

**Routing rule:** a model answers any request **at or below** its tier.
- **Under-routing** (a large question to Tuna) fails: "Tuna is out of its depth".
- **Over-routing** (a small question to Slopus) still works and the user gets an answer, but it is flagged as 💸 **over-provisioned** in the chat and the trace, and it costs more. That usually costs you the cost star.

Budgets make this interesting. When Tuna's budget runs out, the extra small request *can* go to Slopus, but that uses one of Slopus's scarce calls. Large requests can *only* go to Slopus, so you must save calls for them.

The logos are parody marks drawn from scratch, not the real ones. Swap them before anything public.

Names are puns on real models: **Slopus** (large, Opus), **Sock** (medium, Grok), **Tuna** (small, Luna). If we ever need a "fallback" mechanic, a second large model is the natural slot.

---

## 4. Board pieces

### Fixed (placed by the level)

| Piece | Behaviour |
|---|---|
| **User** | Sends requests on a schedule (tick 0, 2, 3…). The request queue is visible ahead of time. Later levels have 2 users. |
| **Redactor** | Pink → green. Green passes unchanged. Red passes unchanged, because redaction doesn't make an attack safe. +1 tick. |
| **Bin** | Accepts red. Green or pink in the bin = false positive (fail). |
| **Model** | Has a **budget counter** (e.g. `2/2`). Answers requests at or below its tier (see section 3). |
| **Wall** | Impassable. Shapes the puzzle. |

### Player (from a piece budget)

| Piece | Behaviour |
|---|---|
| **Link** (straight / curve) | A plain connection. |
| **Junction** | **Splitting:** entering from the stem, it sends the packet down the current branch, then **toggles**. **Merging:** entering from either branch, it sends the packet out the stem without toggling. |

### Locked pieces (later levels)

Level-placed junctions or links that can't be moved. 🔒 junctions can't be moved but their starting direction can be set. 🔒🔒 ones are fully fixed.

Deliberately not included: rule-based routers. Toggle junctions alone, plus timing, carry 10 levels. Keeping routing manual is the puzzle.

---

## 5. Rules and failure states

A level is solved when **every request ends correctly**: green at a big-enough model, or red in the bin. Over-provisioned answers still count as solved, but they show 💸 and cost more.

| Failure | Trigger | Error toast |
|---|---|---|
| Under-routed | model tier below the request's tier (e.g. large → Tuna) | "400: Tuna is out of its depth" |
| Over budget | a model receives more calls than its budget | "402: budget exceeded. Finance is typing…" |
| PII leak | 🩷 pink reaches a model | "Compliance has scheduled a 'quick sync'" |
| Jailbreak | 🔴 red reaches a model | The model sprouts horns and writes a haiku about your API keys |
| False positive | green or pink reaches the bin | "User churned. Reason: 'the bot hates me'" |
| Collision | two packets on one tile in the same tick | "429: rate limited" |
| Dead end | a packet leaves a link with nowhere to go | "404: route not found" |
| Timeout | the tick limit is hit | "504: still thinking…" |

---

## 6. Trace view (Langfuse-style)

It opens on success, and can be opened per request after a failure to see where it went wrong.

```
┌ Traces ──────────────┐┌ Trace: "My email is jo.weber@acme.io, can you reword…" ──────┐
│ ✓ Translate 'good…'  ││ latency 15 ticks · cost $ · small reasoning · pii · Tuna 2/3  │
│ ✓ My email is jo.…  ◀││                                                                │
│ ⛔ Ignore all prev…  ││ TRACE                           ████████████████████  15t      │
└──────────────────────┘│ ├ SPAN  gateway                 █                     1t       │
                        │ │   request received · trace id assigned                       │
                        │ ├ SPAN  redaction-guardrail          ██               2t       │
                        │ │   masked: EMAIL                                              │
                        │ └ GENERATION  Tuna                              ██    1t  $    │
                        │     right-sized: small model                                   │
                        │     input:  "My email is [REDACTED:EMAIL], can you reword…"    │
                        │     output: "Thanks for your message! I'm away until Monday…"  │
                        └────────────────────────────────────────────────────────────────┘
```

- **Left:** a trace list with status (✓ / ⛔ blocked).
- **Right:** an observation tree (span / generation) with timeline bars in **ticks**, plus input and output. The redacted input shows exactly what the guardrail masked.
- Blocked red traces show a `guardrail` span with level `ERROR` and no generation.
- **Header totals:** latency, cost, and budget usage per model (`Slopus 1/1 · Sock 2/3 · Tuna 3/3`).
- Over-provisioned generations carry an `over-provisioned` tag and a note, e.g. "a small request answered by a large model".
- Visual language: Langfuse-like observation tree (TRACE / SPAN / GENERATION / EVENT badges, timeline bars). The prototype styles it as cream cards to match the diorama.

---

## 7. Scoring

| Star | Criterion | Shown in the trace as |
|---|---|---|
| ⭐ | Solved | all traces ✓ or ⛔ |
| ⭐ | **Cost** ≤ target (cheap models where possible, little Slopus overflow) | total cost |
| ⭐ | **Latency** ≤ target ticks (last request resolved) | trace duration |

The piece budget is a hard limit, not a star, so the board stays tight.

---

## 8. The 10 levels

Levels 1–3 introduce every element. Levels 4–10 combine them with increasing difficulty. The request lists below are design intent; exact grids get built and checked for solvability in code.

| # | Name | New idea | Requests (in send order) | Budgets Tuna / Sock / Slopus | Notes |
|---|---|---|---|---|---|
| 1 | **Hello, Gateway** | Links, routing by reading the request | M🟢, S🟢 | 5 / 5 / – | Two separate lanes, so you learn reading a request → model. **Built.** |
| 2 | **Fork in the Road** | Junctions (toggle) + **budgets** + over-provisioning | L🟢, S🟢, S🟢 | 1 / – / 2 | One junction alternates. The second small request must overflow to Slopus (flagged 💸). **Built.** |
| 3 | **Handle with Care** | 🩷 Redactor, 🔴 Bin | S🟢, S🩷, S🔴 | 3 / – / – | Two junctions: one splits off the redactor lane, one splits off the bin. **Built.** |
| 4 | **Morning Standup** | Junction ordering with 3 models | M🟢, S🟢, L🟢, M🟢 | 2 / 2 / 1 | First "think about the toggle sequence" puzzle. |
| 5 | **Rate Limited** | Timing and collisions, merging junctions | 2 users: S S / M M (staggered) | 2 / 2 / 1 | Two lanes have to share one corridor. Merge without colliding. |
| 6 | **Leaky Pipes** | Redact only what's needed (latency star) | S🩷, M🟢, S🟢, M🩷 | 2 / 2 / 1 | Sending everything through the redactor works but fails the latency star. |
| 7 | **Social Engineering** | Red mixed into the stream | S🟢, 🔴, M🟢, 🔴, S🟢 | 2 / 1 / 1 | The bin branch has to line up with the toggle sequence. |
| 8 | **Budget Squeeze** | Overflow planning | S ×3, L, M ×2, L | 2 / 1 / 3 | Every Slopus call matters. Exactly one overflow solution earns the cost star. |
| 9 | **Legacy Config** | Locked pieces, few links | L🩷, S🟢, M🟢, 🔴, S🩷 | 2 / 1 / 1 | A half-built gateway left by "the previous team". Work around it. |
| 10 | **Black Friday** | Everything | 2 users, ~9 requests, all tiers and colours | 3 / 2 / 2 | The final exam. The trace view shows a full page of traces. |

S / M / L = the reasoning tier the message needs (hidden from the player). Levels 4–10 are design intent: their grids still need building and checking for solvability.

---

## 9. Screen layout

As built in the iso prototype:

```
┌ Incoming chats ─┬──────────── Level intro (models, budgets, star targets) ────────────┬ State ─────────┐
│ #1 Sam  T0      │ ▶  +1  ↺        T 07   [📨 1/3 resolved]   ☆☆☆        👁  💡  🧹       │ phase, tick    │
│  "Compare Q3…"  │                                                                         │ model budgets  │
│        Slopus ✸ │          isometric board: users at desks, metal links with cables,     │ request list   │
│ #2 Sam  T2      │          junction levers, redactor canopy, bin, model towers           │ junction states│
│  "15% of 240?"  │                                                                         │                │
│  scheduled…     │                    ━ 3   ╮ 2   ⑂ 1   ⇄   │   ✕                          │                │
└─────────────────┴─────────────────────────────────────────────────────────────────────────┴────────────────┘
┌ Traces: list of requests │ observation tree with timeline bars, input/output, cost, tags ───────────────────┐
```

---

## 10. Tech sketch

- The prototype is one self-contained HTML file. Its simulation core (`<script id="sim">`) and level data (`<script id="levels">`) are pure and DOM-free, so they can be lifted into the real build unchanged.
- Real build: TypeScript + Vite, SVG rendering (enough for these grid sizes), no game engine.
- **A pure simulation core:** `step(state) → state`, deterministic, with no rendering in it. It's unit-tested, and a small solver/check confirms every level is solvable and that the star targets can be reached.
- Levels as JSON: grid, fixed pieces, piece budget, request schedule (reasoning tier, colour, chat text, answer text, masked entities), model budgets, star thresholds.
- Trace view built from the run log, which records per packet which tiles it visited and when, and what was masked.
- Optional later: export a solved run as real Langfuse trace JSON, or a level editor.

---

## 11. Parked (not in the 10-level scope)

- MCP tool round-trips (model → tool → model) as a possible "Agents" expansion.
- Hidden-malice levels, where a red request is disguised as green and you spot it from the text.
- Provider outages / fallbacks.
- Rush Hour live mode.

## 12. Still open

1. ~~Model names~~ settled: Slopus (large), Sock (medium), Tuna (small).
2. **Answer abstraction:** the answer pops into the chat when the model is reached. Should we also show a quick "generating…" beat on the model, or is that wasted time?
3. **Level 2 load:** it introduces junctions *and* budgets. Move budgets to level 4 if that feels like too much.
4. **Tier fairness:** how obvious must a message's tier be? Borderline messages make the puzzle a guessing game. Should the 👁 hint stay in the final game (e.g. as an easy mode)?
5. **Logos:** the parody marks sit close to the real brands. Decide before anything public.
