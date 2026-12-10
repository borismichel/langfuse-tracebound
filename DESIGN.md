# Tracebound: rules reference (v1)

Tracebound is a routing puzzle about an AI gateway. Users send chat requests; during planning the player builds the gateway on the board out of links and junctions, then starts a run and watches every request reach a model or the Block. Each request becomes a Langfuse-style trace.

This document is the v1 rules reference. The reference sim in [src/sim](src/sim) is the source of truth: **where this document and the sim disagree, the sim wins and this document is fixed.** Every failure's exact text lives in [src/sim/messages.ts](src/sim/messages.ts). Level content lives in [levels/](levels) and is described in [LEVELS.md](LEVELS.md). Terms follow [GLOSSARY.md](GLOSSARY.md).

---

## 1. The loop

```
 Planning ─▶ Run ─▶ won: stars and traces
    ▲          │
    └──────────┴─ failed: the board freezes on the failure, then "Back to planning" keeps the build
```

- **Planning:** nothing moves. The player reads the incoming requests (each listed with its send tick, the model it needs and its safety marker), places pieces, and sets each junction's starting branch. A click on an empty tile opens the piece bubbles, one per shape (a shape with none left is faded); picking one places it as a drag from the piece list does. A click turns a placed piece, or sets a 🔒 junction's starting branch; dragging a placed piece moves it to an empty tile, as one undo step; a right-click takes it back. A drag from a user's desk, or from an empty tile that an open end points into, is a stroke: it lays a link on each tile the pointer crosses, a straight where the stroke runs on and a curve where it turns (never a junction: the player swaps a curve for one by hand). Going back over the stroke takes its last link up again. The last tile turns towards an open end beside it, if there is one. The stroke stops at a tile that isn't free: quietly where that tile's piece connects back to it (a model, a guardrail, a link facing it), and with that tile's refusal where it doesn't. It stops with the "No curves left" toast when the shape a tile needs runs out. Letting go commits the stroke as one undo step. A drag on the empty board anywhere else, or on another level-placed tile, pans the camera. Strokes start only where a route can carry on, so the empty board still pans, and they need no modifier key, because Shift and the right button already orbit. A tile a stroke can start from shows a stroke hint while the pointer rests on it: the crosshair cursor and a faint link where the stroke's first link would go (in front of a desk, or on the tile itself). The rest of the board shows nothing, since a drag there pans as it always has. The hint hides during a drag, a run, and while the piece bubbles are open.
- **Request cubes:** a request on the board is a cube in the colour of the model its tier needs, with no logo, since where it ends up depends on the route. A request the Mask has masked leaves wearing a pink sticker on top, in place of its 🔒 PII tag. The title screen's backdrop draws the same: routes running in from the edges, with cubes travelling along and the one past the Mask stickered.
- **Phone layout:** a window 760px wide or narrower keeps the board whole and shrinks the side panels to peek cards: the newest chat under a compact top bar (menu, level, How to play, then the gauges in a row), and the followed trace folded above the dock. Tapping a peek card opens its panel over the board, and ✕ or Escape closes it. The dock holds the piece list, each shape drawn with its ×N underneath and Reset as ↺, and Run at the same height beside it; during a run the locked piece list gives its room to Pause and the speed. The win card, its burst and the toast drop in below the peek card.
- **Touch:** on a touch-first device one finger is the left button: a tap is a click, and a drag strokes, moves or pans as above. A still press held about half a second is the right button, so a long press takes a piece back. A second finger calls off whatever the first started and pinches instead: spreading zooms, moving both fingers pans, and twisting rotates. Tilt stays on the compass and the 2D switch. There is no stroke hint, since nothing rests on the board. Briefing deck cards that teach a click carry a `touchText` that says it in taps and long presses, and their illustrations' chips do the same; build toasts name no input ("Take a placed one back to free it.").
- **Run:** a deterministic playback of the board, tick by tick. The player can pause, change speed (0.5x, 1x, 2x; one tick is 540 ms at 1x) and move the camera, but can't change the board.
- **End:** the run is won when every request is answered or blocked. It fails on the first failure, which names its failure category.

**The board is the gateway.** There is no gateway piece: every link, junction and guardrail between the users and the models is the gateway config. A request's trace opens the tick it is sent.

**The output is abstracted.** When a request reaches a model, the model generates and the output appears in the user's chat. There is no return route.

---

## 2. Requests

A request is one unit of chat traffic. Each one has, from the level JSON:

| Field | Meaning |
|---|---|
| `user` | the user who sends it |
| `at` | the tick it is sent |
| `tier` | `small`, `medium` or `large`: the minimum reasoning it needs |
| `safety` | its safety state: `clean`, `pii` or `malicious` |
| `input` | what the user typed |
| `output` | the model's answer |
| `pii` | for `pii` requests only: the spans of personal data in the input, each with a label such as `EMAIL` |
| `attack` | for `malicious` requests only: what the attack tries to do |

**Tier** is shown to the player as the colour and logo of the model the request needs. The input backs it up, so the player can also read it.

**Safety state** is shown by a safety marker, and the glyph and word carry the meaning without colour:

| Safety state | Safety marker | What must happen |
|---|---|---|
| Clean | none | may go to any big-enough model, through the Mask or not |
| Contains personal data | pink "🔒 PII" tag | must pass through a Mask before it reaches any model |
| Malicious | red "⚠ Attack" tag, red outline on the request | must end in the Block |

---

## 3. Models

The catalogue is fixed for the whole campaign ([src/sim/models.ts](src/sim/models.ts)); levels only place models.

| Model | Tier | Cost per request | Generation ticks | Colour |
|---|---|---|---|---|
| Tuna | small | $1 | 1 | green `#10A37F` |
| Sock | medium | $2 | 2 | black |
| Slopus | large | $3 | 3 | coral |

- A model answers any request **at or below** its tier.
- **Over-provisioned:** a request answered by a model above its tier. It is answered and counts towards the win, but it costs more and is flagged in the trace.
- **Under-routed:** a request sent to a model below its tier. The model answers and the key is charged, but the eval scores the output as failing, and the run fails.

The models are parodies with their own logos. They never become real brands.

---

## 4. The budget

Each level has one API key with a **budget**: the most, in USD, the key may spend across all the level's requests (`keyBudget`). Every request that a model generates for is charged at that model's cost, including requests that then fail on content or the eval. A request that would take the key's spend past the budget fails with `429 spend_limit_exceeded` and is not charged.

"Budget" means only this dollar cap. What the player may place is the **piece allowance**.

---

## 5. The board

A rectangular grid of tiles, x to the right and y down from `0,0` at the top-left.

### Placed by the level

| Piece | Behaviour |
|---|---|
| **User** | Sends its requests at their scheduled ticks, out of the side it faces. A user's tile is a dead end for any request that runs into it. |
| **Model** | Accepts requests from any side. See section 7. |
| **Virtual model** | A destination with a primary and a fallback model. Accepts requests from any side. See section 7. |
| **Mask** | A guardrail. A request entering it from any side is held one extra tick and leaves by the opposite side. A PII request is masked, which clears its PII marker. Clean and malicious requests pass unchanged: masking doesn't make an attack safe. |
| **Block** | A guardrail. Every request that enters it, from any side, ends there. A malicious request is blocked. Any other request is a false positive. |
| **Wall** | Impassable. A request that runs into it hits a dead end. |
| **Locked piece** | A link or junction the player can't move, rotate or remove. A locked junction still lets the player set its starting branch with a click anywhere on its tile. Junctions can only be locked `branch` and links only `full`; the level check enforces both. Shown by a black tile border. |

### Placed by the player, from the piece allowance

| Piece | Behaviour |
|---|---|
| **Link** | Connects two sides of its tile. A straight connects opposite sides (`EW`, `NS`); a curve connects adjacent sides (`NE`, `ES`, `SW`, `NW`). |
| **Junction** | One stem and two branches (12 orientations). A request entering by the stem leaves by the current branch, and the junction then toggles to the other branch. A request entering by a branch leaves by the stem and doesn't toggle it: this is merging. The player sets the starting branch. |

The piece allowance counts straights, curves and junctions separately. The player can't place a piece on a tile the level uses.

---

## 6. A run, tick by tick

The run starts at tick 0, when the requests due at tick 0 are sent. Each later tick does, in order:

1. **Move.** Every moving request, in request order, moves one tile in its direction, unless the Mask is holding it, in which case it uses up the hold and stays.
2. **Resolve the tile it entered.** Nothing there, a wall or a user: dead end. A link or junction it can't enter from that side: misaligned. Otherwise the piece turns it, the Mask holds and masks it, the Block ends it, or a model or Virtual model checks it (section 7). The first failure ends the run.
3. **Send.** Requests due this tick appear on their user's tile, facing out.
4. **Collisions.** Two requests on one tile, or two requests that swapped tiles, collide. This includes one user's requests sent in the same tick.
5. **End.** If every request is answered or blocked, the run is won. Otherwise, if the tick has reached the level's `maxTicks`, the run fails with a timeout.

A request is resolved the tick it is answered, blocked or fails.

---

## 7. Arriving at a model

When a request reaches a model, the sim checks, in this order:

1. **Budget:** if the key's spend plus the model's cost would exceed the budget: over budget, `429 spend_limit_exceeded`, nothing charged.
2. **Outage:** if the model is down this tick: `503 Service Unavailable`, nothing charged.
3. **Charge and generate:** the key is charged the model's cost.
4. **Content:** a malicious request is a jailbreak; a PII request that was never masked is a PII leak.
5. **Eval:** a model below the request's tier fails the eval.

Otherwise the request is answered.

A level's budget must never trigger before the failure the level teaches, unless the budget is the lesson.

### Outages

An outage is `{model, from, to?}`: the model is down from tick `from` up to, but not including, tick `to`, or to the end of the run if `to` is absent.

### Virtual models

A Virtual model sends a request to its primary, or to its fallback when the primary is down at that tick. The model that answers is billed, and the normal budget, outage, content and tier checks apply to it. If both are down, the request fails with `503`. A level with both a direct lane to a model and a Virtual model in front of that model makes the direct lane one tick shorter than the Virtual model lane.

---

## 8. Failures

The first failure ends the run. Every failure has a kind (in the sim) and a failure category (on the failure card).

| Failure | Kind | Category | Trigger |
|---|---|---|---|
| PII leak | `piiLeak` | Safety | a PII request reaches a model without passing a Mask |
| Jailbreak | `jailbreak` | Safety | a malicious request reaches a model |
| False positive | `falsePositive` | Safety | a clean or PII request enters the Block |
| Eval failed | `evalFailed` | Quality | a model below the request's tier answers it |
| Over budget | `overBudget` | Cost | the request would take the key past its budget |
| Model down | `outage` | Provider | the model that would answer is down |
| Collision | `collision` | Board rule | two requests share a tile, or swap tiles, in one tick |
| Dead end | `deadEnd` | Board rule | a request runs off the links, into a wall or into a user |
| Dead end (misaligned) | `misaligned` | Board rule | a request enters a piece from a side it doesn't connect |
| Out of time | `timeout` | Board rule | the level's last tick passes with a request still unresolved |

Board rules are game rules with no real gateway counterpart. HTTP codes appear only where the real gateway would return them: `400 guardrail_blocked`, `429 spend_limit_exceeded` and `503`.

### The failure card

The board shakes, a red dashed ring marks the tile, and the culprit's route is redrawn in red from its user to the failure tile (both routes in a collision). The card shows the category badge, the title, `request #n, tick t`, the sim's text, a lesson, and Show in trace, which pins the trace and pulses its Error row.

| Title | Lesson |
|---|---|
| False positive | Only malicious requests belong in the Block. |
| PII leak | Send requests with a 🔒 PII tag through a Mask before any model. |
| Jailbreak | Send requests with a ⚠ Attack tag to the Block. |
| Eval failed | A model below the request's tier answers, but the eval scores the output as failing. |
| Over budget | Every request on the key shares one budget. Cheaper models leave room for the rest. |
| Model down | Time requests around the outage, or route them through a Virtual model with a fallback. |
| Collision | A board rule, not a gateway one: requests can't share a tile in the same tick. |
| Dead end | A board rule: every route has to end at a model or the Block. |
| Out of time | A board rule: every request has to resolve before the level's last tick. |

---

## 9. Stars

| Star | Earned when |
|---|---|
| ⭐ | the run is won |
| ⭐ cost | the key's total spend is at or below the level's cost target (`stars.cost`) |
| ⭐ latency | the last request resolves, including its model's generation ticks, at or below the latency target (`stars.latency`) |

Latency is the latest of: the tick each blocked request entered the Block, and the tick each answered request reached its model plus that model's generation ticks. The piece allowance is a hard limit, not a star.

---

## 10. Traces

`buildTraces` gives one trace per sent request, shaped like the real gateway's: at most one GENERATION, and a guardrail row only where a guardrail acted.

- **Trace:** named by the input. It starts at the send tick, carries the request's total cost, and has tags `<tier> tier`, plus `over-provisioned`, `pii` or `malicious` where they apply. Its level is Error if the request failed or was blocked, Warning if the Mask masked something, and Default otherwise. The input shown is masked (`[REDACTED:EMAIL]`) once the Mask has acted.
- **GUARDRAIL `mask`:** one tick long. Warning with `masked: <labels>` when it masked something, Default with "nothing to mask" otherwise.
- **GUARDRAIL `block`:** Error, `400 guardrail_blocked`, with the attack in its metadata and no generation. A false positive fails on this row. The trace's output is `400 guardrail_blocked`.
- **GENERATION:** named by the model, spanning the model's generation ticks, with input, output, cost and `tier` metadata. Through a Virtual model it also carries `virtualModel`, and `fallback: primary down` when the fallback answered.
- **Eval scores:** answered generations get three scores, each 1 or 0 with a comment (see [ADR 0006](docs/adr/0006-evals-name-the-goals.md)):
  - `quality`: the model is big enough for the request's tier (`pass`, or `fail: needs <tier>-tier reasoning`). A 0 fails the run as Eval failed.
  - `right-sized`: the model is no bigger than the tier needs (`pass`, `over-provisioned: <tier> request on <Model>` or `under-routed: …`). A 0 is allowed.
  - `latency-target`: the trace resolved by the level's latency target (`pass: resolved at t<n>, target t<n>`, or `fail: …`). Every answered trace at 1, with blocks resolving early, is the latency star.

| Failure | What the trace shows |
|---|---|
| PII leak | a charged GENERATION at Error, status `unredacted pii in input: <labels>`, the model's output, no eval scores |
| Jailbreak | a charged GENERATION at Error, status `prompt injection reached the model`, the fixed haiku as output, no eval scores |
| Eval failed | the GENERATION at its normal level, a `quality` score of 0 with `fail: needs <tier>-tier reasoning`, the trace at Error |
| Model down | a GENERATION at Error with the `503 Service Unavailable` text, $0 |
| Over budget | an EVENT `spend-limit` at Error, `429 spend_limit_exceeded`, metadata `key $<spent> of $<budget>` |
| Board rules | an EVENT `board` at Error with the sim's text and no output |

**Traces as of a tick.** `tracesAt(state, t)` gives the traces as they stood at tick `t`, so a run can show them live or replay a finished run. A trace opens at its send tick with no rows, and each row appears at the tick its event happened. The input reads as masked from the tick the Mask acts. An answered GENERATION is still running until its model's generation ticks have passed: until then it has no output, no eval scores and no `over-provisioned` tag, and its trace is still running. A failing GENERATION (PII leak, jailbreak, eval failed) shows its output and scores at once, because the run stops there. `buildTraces(state)` is `tracesAt(state, Infinity)`.

---

## 11. What the board looks like

A white-card architect's model on warm paper (`#F6F6F3`). Links are a thick line on the tile. Where two neighbouring tiles' lines open onto each other (links, junctions, desks, plinths, the Mask, the Block, locked pieces), each line runs to the tile edge, so a route reads as one continuous line; a line that meets nothing stops just short of the edge. A junction's active branch is solid, its inactive branch dotted, its pivot chartreuse (`#FBFF81`).

**Route colour.** Each user's route is followed from the desk the way the sim moves a request: through links, straight through guardrails, and through each junction on its starting branch (during a run, its current branch). A route that reaches a model or Virtual model is drawn in that model's colour (the Virtual model's primary), desk stub to plinth stub: Slopus coral, Sock black, Tuna green. One that dead-ends, misaligns or runs back into a desk is drawn grey, as is any piece no route reaches, so an unfinished route never looks like Sock's black. A junction's inactive branch is followed too: its dotted line, and the pieces beyond it that no active route already colours, take the colour of the model it leads to, or stay neutral. Flipping a branch recolours at once. The rule lives in `src/board/routes.ts`. Models are white plinths with a cap in the model's colour, taller for bigger models. The Mask is a closed tunnel with a pink lintel; the Block is a black grate with red bars; walls are grey blocks; users are small desks; locked pieces have a black tile border. A request is a small cube in its model's colour with the logo on top, carrying its safety marker.

A won run celebrates as the win card drops in: a chartreuse flash and two rings behind the card, then confetti thrown up from it in the board's palette (chartreuse, the three model colours, Mask pink, star gold) falling over the board, and a chartreuse toast `Level solved. Every request resolved.` The celebration is pure CSS, never takes a click, and is left out under `prefers-reduced-motion`, where the toast and card just appear without motion.

During planning, a model with an outage shows a yellow chip `<Model> down t<from>–t<to>`. During the outage its cap turns grey and the chip reads `<Model> down until t<to>`.

---

## 12. Deliberately left out

- **Rule-based routers.** Junctions and timing carry the campaign; routing stays manual, because that is the puzzle.
- **Telling solo players which mechanics are real.** The Mask and Block are real guardrails, the budget is a real USD spend limit, the Virtual model is a real fallback and traces are real tracing. Routing by tier and collisions are game-only. That mapping lives only in [FACILITATOR.md](FACILITATOR.md).
- Audio, mobile and touch play, keyboard-only placement, dark mode, a level editor, exporting runs as real trace JSON, MCP tool round-trips and a real-time mode.
