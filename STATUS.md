# Tracebound: Where We Are

*Status as of 9 December 2026.*

Tracebound is a routing puzzle about an AI gateway. Chat requests leave users. Before you press Run, you lay links and set junctions so that every request gets redacted or blocked where it needs to be, and reaches a model that's big enough without blowing the budget. Each run turns into a Langfuse-style trace view.

**Stage:** a playable throwaway prototype of levels 1–3. The design runs to 10 levels; levels 4–10 exist on paper only. The full design is in [DESIGN.md](DESIGN.md).

---

## Files

| File | What it is | State |
|---|---|---|
| [DESIGN.md](DESIGN.md) | Game design, v0.3 | Up to date with the current rules |
| [prototype/tracebound-iso-prototype.html](prototype/tracebound-iso-prototype.html) | **The current prototype.** One self-contained file with an isometric data-centre diorama | Current |
| [prototype/tracebound-logic-prototype.html](prototype/tracebound-logic-prototype.html) | First flat 2D prototype | **Outdated:** it still uses the gateway band and routing by shape. Delete it, or keep it only for reference. |
| [prototype/check-levels.js](prototype/check-levels.js) | Runs each level's built-in solution through the simulation and checks that an empty board fails | Passes for levels 1–3 |

**Running it:** open the iso HTML file in a browser; nothing to install. The Nunito font loads from Google Fonts, and without a network connection it falls back to the system font.

**Checking levels:**

```bash
node prototype/check-levels.js prototype/tracebound-iso-prototype.html
```

The project is under git on `main`, with no remote yet.

---

## Rules as implemented

These live in the pure `<script id="sim">` block, which has no DOM code and can be lifted into a real build unchanged. Level data lives in `<script id="levels">`.

**Board and time**
- Square grid. Every request moves one tile per tick, all at the same time. Runs are fully deterministic.
- **The board is the gateway.** There is no gateway tile. A request gets its trace ID (a `gateway` span) when it leaves its user.

**Pieces**

| Piece | Who places it | Behaviour |
|---|---|---|
| Straight / curve link | Player (limited budget) | A plain connection. Click again to rotate. |
| Junction | Player | Entering from the stem, the request goes down the current branch and the junction then toggles. Entering from a branch, it goes out the stem and the junction doesn't toggle. There are 12 orientations, and the starting branch is set with **Flip**. |
| User | Level | Sends requests at scheduled ticks in a fixed direction. |
| Redactor | Level | Turns pink requests green and masks the PII. Holds every request for 1 extra tick. Red requests stay red. |
| Bin | Level | The only valid end for red requests. |
| Model | Level | Has a tier, a budget (number of calls), a cost per call, and a generation time used in latency. |
| Wall (firewall) | Level | Impassable. |

**Models**

| Model | Tier | Cost | Generation time | Logo (parody) |
|---|---|---|---|---|
| Tuna | small (1) | 1 | 1 tick | ChatGPT-ish green knot |
| Sock | medium (2) | 2 | 2 ticks | Grok-ish black disc with a sock and a slash |
| Slopus | large (3) | 3 | 3 ticks | Claude-ish coral starburst with a drip |

**Routing**
- Each request has a hidden reasoning tier. The player reads the message to judge it.
- A model answers anything at or below its tier.
- A model too small for the request fails the run.
- A model larger than needed still answers, but the request is flagged **💸 over-provisioned**.

**How a run ends**
- **Win:** every request is answered by a big-enough model or ends in the bin (red only).
- **Fail:** the first of these failures stops the run:

| Failure | Message |
|---|---|
| Under-routed | 400: out of its depth |
| Over budget | 402: Finance is typing… |
| PII leak (pink reached a model) | Compliance has scheduled a "quick sync" |
| Jailbreak (red reached a model) | the model writes a haiku about your API keys |
| False positive (a safe request binned) | User churned: "the bot hates me" |
| Collision (same tile in one tick, or two requests swapping places) | 429: rate limited |
| Dead end or misaligned piece | 404: route not found |
| Tick limit reached | 504: still thinking… |

**Scoring:** ★ solved · ★ cost ≤ target · ★ latency ≤ target.
- Cost is the sum of the per-call costs.
- Latency is the latest end tick, counting each model's generation time.
- Over-provisioning has no star of its own; it costs you through the cost star.
- The piece budget is a hard limit, not a star.

---

## Levels built (1–3)

| # | Name | Teaches | Requests | Budgets | Solution: cost · latency | Star targets |
|---|---|---|---|---|---|---|
| 1 | Hello, Gateway | Links; routing by reading the request | Priya: "useEffect runs twice…" (M); Max: "Translate 'thank you'" (S) | Sock 5, Tuna 5 | 3 · 11 | cost ≤ 3, latency ≤ 11 |
| 2 | Fork in the Road | Junctions, budgets, forced over-provisioning | Sam: churn analysis (L), "15% of 240" (S), "Translate 'good morning'" (S) | Slopus 2, Tuna 1 | 7 · 16 (1 💸) | cost ≤ 7, latency ≤ 16 |
| 3 | Handle with Care | Redactor (pink → green), Bin (red) | Jo: translate (S 🟢), out-of-office with an email (S 🩷), prompt injection (🔴) | Tuna 3 | 2 · 17 | cost ≤ 2, latency ≤ 17 |

Each level has a built-in "Show a solution". All three solutions win with 3 stars. Broken setups fail with the expected messages:
- flipping the level 2 junction → under-routed
- flipping either level 3 junction → false positive or PII leak
- rotating a level 1 curve wrongly → 404

---

## The prototype UI

- **Board:** a low-poly isometric data-centre diorama on slate, with raised tiles and gaps between them, and a clean low rim with no clutter.
  - Links are metal plates carrying a cyan cable.
  - Junctions have a gold lever, and the inactive branch fades.
  - Users sit at terminal desks.
  - The Redactor is a low pink canopy, the Bin a dark pit with red barriers, and walls are firewall blocks.
  - Models are short GPU towers with the logo lying flat on the roof and a sign showing name and budget.
- **Requests** are coloured cubes (green, pink or red) labelled with their chat number, and they glide between tiles. Pink ones pulse while they wait in the Redactor.
- **HUD:**
  - Round buttons: Run/Pause, Step, Back to planning, 👁 reasoning hints, 💡 solution, 🧹 clear.
  - A tick counter, a "resolved" progress bar and three stars.
  - Tool buttons with piece counts.
  - A message box for status and failures. The tile where a run failed pulses red.
- **Incoming chats panel:** a numbered thread in send order showing sender, send tick, PII highlighting and status. Model replies come back with the model's logo, plus 💸 feedback when over-provisioned. Blocked and failed requests get system notes.
- **State panel:** phase, tick, budget bars and spend, where each request is, and which way each junction points. Whatever changed on the last tick is highlighted.
- **Trace view:** per-request traces with TRACE / SPAN / GENERATION / EVENT rows and timeline bars in ticks. Shows redacted input, output, cost, tags (tier, pii, over-provisioned) and budget use per model.

---

## Decisions so far

1. **Puzzle only** (plan, then run). Real-time switching is parked as a possible "Rush Hour" mode.
2. **Safety is shown by colour:** green is clean, pink needs redaction (turns green), red must go to the bin.
3. **Three models: Slopus, Sock, Tuna.** The names are puns on Opus, Grok and Luna, and the logos are parody marks drawn from scratch.
4. **Routing by reading the request.** Tiers are hidden. Over-provisioning is allowed and flagged; under-routing fails.
5. **Budgets** cap calls per model.
6. **The board is the gateway**, with no gateway tile.
7. **The answer is abstracted:** it appears in the chat when the model is reached, with no return track.
8. **Visual style:** the low-poly diorama look from the reference, applied to tech objects instead of a town, with fixed pieces kept low so they don't hide tracks.
9. **MCP tool round-trips are parked.** They're a possible "Agents" expansion.

---

## Known gaps

- Levels 4–10 aren't built. None of the built levels yet uses Sock and Slopus together, two users merging into one corridor, locked pieces, or a medium-tier request that could be over-routed by choice.
- The design calls for colour-blind icons and patterns on request colours. The prototype doesn't have them yet.
- The trace export (real Langfuse trace JSON) and the "generating…" beat on models aren't done.
- The layout has only been checked in a narrow browser pane, not at full desktop width or on a phone.
- The logos sit close to the real brands and need a decision before anything goes public.

## Suggested next steps

1. Build levels 4–10 on the current rules, with each solution and star target checked by `check-levels.js`.
2. Playtest whether tiers can be read fairly from the message text, and decide whether the 👁 hint stays as an easy mode.
3. Add colour-blind markers to request cubes and chat numbers.
4. Decide what happens to the flat prototype.
