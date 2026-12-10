# Tracebound: levels

The campaign is 10 levels, followed by five bonus levels. The level JSON in [levels/](levels) is the source of truth for level content, and [levels/schema.json](levels/schema.json) is the source of truth for the format. Edit the JSON, then re-run `npm run check`. Every number here comes from the JSON and the `npm run check` output; where this document and the JSON disagree, the JSON wins. Rules are in [DESIGN.md](DESIGN.md); terms follow [GLOSSARY.md](GLOSSARY.md).

Request mixes below are written as tier and safety state in send order: S, M and L are small, medium and large; 🔒 is PII and ⚠ is an Attack; `tN` is the send tick.

## Campaign at a glance

| # | Name | New idea | Grid | Pieces (straight / curve / junction) | Budget | Cost ★ | Latency ★ | Last tick | Par (min) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Hello, Gateway | links, reading the request | 9×5 | 13 / 5 / 0 | $10 | $3 | 11 | 30 | 1 |
| 2 | Fork in the Road | junctions, over-provisioning, the budget | 9×5 | 9 / 3 / 1 | $8 | $7 | 16 | 30 | 1 |
| 3 | Handle with Care | the Mask and the Block | 10×7 | 14 / 4 / 2 | $3 | $2 | 17 | 40 | 1 |
| 4 | Morning Standup | chained junctions across three models | 10×7 | 19 / 5 / 2 | $9 | $8 | 20 | 40 | 2 |
| 5 | Merge Lane | two users, merging, collision timing | 10×7 | 17 / 8 / 2 | $8 | $6 | 19 | 40 | 2.5 |
| 6 | Leaky Pipes | mask only what needs it | 10×7 | 18 / 5 / 1 | $7 | $6 | 19 | 40 | 1.5 |
| 7 | Social Engineering | Attacks interleaved with clean requests | 10×7 | 20 / 5 / 2 | $6 | $4 | 19 | 40 | 2 |
| 8 | Sock Is Down | an outage and a level-placed Virtual model | 10×7 | 18 / 5 / 2 | $11 | $10 | 22 | 40 | 3.5 |
| 9 | Legacy Config | locked pieces | 10×7 | 8 / 3 / 1 | $9 | $7 | 23 | 40 | 2 |
| 10 | Black Friday | none: the final exam | 12×8 | 20 / 14 / 4 | $14 | $13 | 32 | 50 | 4 |

"Last tick" is the level's `maxTicks`: a request still unresolved then is out of time.

---

## Level briefs

### 1. Hello, Gateway

- **New idea:** links, and reading a request to pick its model.
- **Combines:** nothing yet.
- **Gateway concept:** the gateway sits between users and models and sends each request to a model.
- **Mix:** two users, one request each. priya `t0` M, max `t1` S. Models: Sock and Tuna. 3 walls.
- **Pressure:** "both to Sock" wins at $4 and latency 14, with one request over-provisioned: ★☆☆.
- **Aha:** a bigger model always answers, but the right-sized one is cheaper and faster.
- **Hard star:** cost and latency fall together; both need Max's small request on Tuna. Reference build: $3, latency 11, 16 pieces.

### 2. Fork in the Road

- **New idea:** junctions, over-provisioning and the budget.
- **Combines:** links and reading tiers.
- **Gateway concept:** an API key with a USD spend limit, shared by every request on it.
- **Mix:** one user, sam: `t0` L, `t2` S, `t4` S. Models: Slopus and Tuna. One way out.
- **Pressure:** "everything to Slopus" fails over budget ($9 against $8). "Junction starts on Tuna" fails the eval on the large request.
- **Aha:** the junction alternates, so L, S, S goes Slopus, Tuna, Slopus. The last small request is over-provisioned and that's fine.
- **Hard star:** the win itself; the reference build earns both stars at $7 and latency 16, with one request over-provisioned.

### 3. Handle with Care

- **New idea:** the Mask and the Block.
- **Combines:** junctions.
- **Gateway concept:** guardrails: masking personal data before a model sees it, and blocking prompt injection.
- **Mix:** one user, jo: `t0` S clean, `t2` S 🔒 (an email), `t4` S ⚠. Model: Tuna only.
- **Pressure:** "no guardrails" fails on a PII leak. "Attack not blocked" fails on a jailbreak. "Clean request blocked" fails on a false positive.
- **Aha:** the Block is a destination, not a filter: whatever goes in stays there, so only the Attack may.
- **Hard star:** latency (17). Sending the clean request through the Mask is allowed but costs an extra tick. Reference build: $2, latency 17, 17 pieces with 2 junctions.

### 4. Morning Standup

- **New idea:** chaining junctions across three models.
- **Combines:** junctions, tiers and the budget.
- **Gateway concept:** choosing a model per request across a catalogue, trading cost against quality.
- **Mix:** one user, lena: `t0` M, `t2` S, `t4` M, `t6` L. Models: Sock, Tuna and Slopus.
- **Pressure:** "everything to Slopus" and "one junction: Sock and Slopus" fail over budget. "Everything to Sock" and "first junction starts on the wrong branch" fail the eval.
- **Aha:** a junction can feed another junction, and the two starting branches together decide the whole sequence.
- **Hard star:** cost ($8 against a $9 budget): every request on its exact tier, with no slack. Reference build: $8, latency 20, 20 pieces.

### 5. Merge Lane

- **New idea:** two users, merging junctions and collision timing.
- **Combines:** junctions and tiers.
- **Gateway concept:** many clients sharing one gateway.
- **Mix:** kai `t0` S, mia `t1` M, kai `t3` S, mia `t4` M. Models: Tuna and Sock. 6 walls leave one way through.
- **Pressure:** "shortest lanes" collides. "Delay Mia's lane by two" wins but misses latency (20). "Everything to Sock" wins at $8 and misses cost.
- **Aha:** a merging junction doesn't toggle, and lengthening one lane by two tiles is enough to interleave the users.
- **Hard star:** latency (19): only delaying Kai's lane, not Mia's, makes it. Reference build: $6, latency 19, 22 pieces.

### 6. Leaky Pipes

- **New idea:** mask only the requests that need it.
- **Combines:** the Mask, junctions and the budget.
- **Gateway concept:** guardrails add latency, so guard only the traffic that needs them.
- **Mix:** one user, noor: `t0` S 🔒 (a phone number), `t2` M, `t4` S 🔒 (a name), `t6` M. Models: Tuna and Sock. A Mask, no Block.
- **Pressure:** "everything through the Mask" wins at latency 20 and misses latency. "No Mask" fails on a PII leak. "Everything through the Mask to Sock" fails over budget.
- **Aha:** split first, by tier, and the small requests are exactly the PII ones; only their lane needs the Mask.
- **Hard star:** latency (19). Reference build: $6, latency 19, 17 pieces with one junction: a dip in pieces placed.

### 7. Social Engineering

- **New idea:** Attacks interleaved with clean requests.
- **Combines:** the Block, chained junctions and tiers.
- **Gateway concept:** prompt injection hides among ordinary traffic.
- **Mix:** one user, theo: `t0` S ⚠, `t2` S, `t4` M, `t6` S, `t8` S ⚠. Models: Sock and Tuna. A Block, no Mask.
- **Pressure:** "no Block" and "second junction starts on Sock" fail on a jailbreak. "One junction into the Block" fails on a false positive. "Small requests to Sock" wins at $6 and misses cost.
- **Aha:** the first and fifth requests are the Attacks, so the Block's junction has to line up with the toggle sequence.
- **Hard star:** cost ($4): the small clean requests have to reach Tuna. Reference build: $4, latency 19, 21 pieces.

### 8. Sock Is Down

- **New idea:** an outage, and a Virtual model placed by the level.
- **Combines:** chained junctions, tiers and the budget.
- **Gateway concept:** a provider outage, and a virtual model with a fallback.
- **Mix:** one user, ravi: `t0` M, `t2` S, `t4` M, `t6` S, `t8` M, `t10` S. Models: Sock and Tuna, plus the Virtual model `sock-backup` (primary Sock, fallback Slopus). Sock is down `t10` to `t16` (`to` is 17). 17 walls.
- **Pressure:** "mediums straight to Sock" and "second junction starts on the Virtual model" fail with Sock down. "Everything through the Virtual model" fails over budget. "Every medium through the Virtual model" wins at $11 and misses cost.
- **Aha:** only the medium that arrives inside the outage needs the Virtual model; the others go straight to Sock.
- **Hard star:** cost ($10). Reference build: $10, latency 22, 19 pieces, with one request over-provisioned (the medium Slopus answers).

### 9. Legacy Config

- **New idea:** locked pieces.
- **Combines:** the Mask, the Block, tiers and the budget.
- **Gateway concept:** inheriting someone else's gateway config.
- **Mix:** one user, hana: `t0` L 🔒, `t2` S, `t4` M, `t6` S ⚠, `t8` S 🔒. Models: Sock, Slopus and Tuna. 23 locked pieces: 20 links locked `full` and three junctions locked `branch`. Flipping the two junctions on Hana's line away from their starting branch sends good requests into the Block.
- **Pressure:** "as found, patched through to Slopus" fails on a PII leak. "Fix the starting branch only" wins at $9 and misses cost. "Split after the Mask starts on Tuna" fails the eval. "Split after the Mask, starting branch not fixed" fails on a PII leak. The empty board also fails on a PII leak, because the locked pieces already route requests.
- **Aha:** the layout almost works: set the 🔒 junction's starting branch, then add one junction after the Mask.
- **Hard star:** cost ($7). Reference build: $7, latency 23, only 7 pieces: a dip in pieces placed.

### 10. Black Friday

- **New idea:** none. The final exam.
- **Combines:** everything: two users merging, the Mask, the Block, tiers, the budget, an outage and a Virtual model.
- **Gateway concept:** a whole gateway under load.
- **Mix:** ines `t2` S 🔒, omar `t4` M, ines `t6` S ⚠, omar `t8` L, ines `t10` S 🔒, omar `t10` S, omar `t12` M, ines `t14` S ⚠, omar `t16` L. Models: Slopus and Tuna, plus `sock-backup` (primary Sock, fallback Slopus). Sock is down `t26` to `t28` (`to` is 29). 7 walls leave one gap, so the users must merge.
- **Pressure:** "shortest lanes" and "delay Omar instead of Ines" collide. "Guardrail junction starts on the Block" fails on a false positive. "Second tier junction starts on Slopus" fails the eval. "Shortest Virtual model lane" wins at $14 and misses cost. "Delay the whole stream after the merge" wins at latency 34 and misses latency.
- **Aha:** delay Ines to merge, and lengthen only the Virtual model lane so its requests miss the outage.
- **Hard star:** both. Reference build: $13, latency 32, 29 pieces with 4 junctions.

## Bonus levels

Bonus levels sit outside the campaign. They are listed after level 10 and open once the player holds 25 stars across the campaign levels. They have no par time, take no part in the desk review or the playtest gate, and don't appear on campaign complete.

| # | Name | New idea | Grid | Pieces (straight / curve / junction) | Budget | Cost ★ | Latency ★ | Last tick |
|---|---|---|---|---|---|---|---|---|
| 11 | Rush Hour | the cost star and the latency star pull against each other | 9×5 | 17 / 7 / 1 | $9 | $6 | 12 | 30 |
| 12 | Crossroads | the Mask is the only place two routes can cross | 7×7 | 8 / 4 / 0 | $9 | $6 | 14 | 30 |
| 13 | Holding Pattern | a loop of two junctions delays a request where no detour fits | 9×4 | 12 / 5 / 3 | $7 | $6 | 15 | 30 |
| 14 | Sacrifice | over-provision on purpose: no build gives every request its own tier | 9×7 | 11 / 1 / 2 | $14 | $13 | 21 | 40 |
| 15 | Gauntlet | none: the Mask crossing and the holding pattern at once | 9×9 | 12 / 4 / 2 | $7 | $6 | 19 | 40 |

Bonus levels 12–15 set their piece allowances exactly: the most any reference or pressure build needs, without the 3 extra straights and 2 extra curves the campaign gives. The constraint is the puzzle.

### 11. Rush Hour

- **New idea:** the cost star and the latency star pull against each other, so no build earns both. The best clear is ★★☆, and the player picks which star.
- **Combines:** merging and collision timing (level 5) with over-provisioning (level 2).
- **Gateway concept:** a burst of cheap traffic waits its turn at one small model, while a bigger model sits idle. Paying for the bigger model buys latency.
- **Mix:** ravi `t0`–`t3` S, four in a row; lena `t0` S, `t1` S. Models: Tuna and Sock. Two walls leave Tuna one open side, at (7,1), so every request bound for Tuna passes there one tick at a time.
- **Pressure:** "shortest lanes into Tuna" collides. "Hold Lena behind the burst" wins at $6 and misses latency (14). "Over-provision Lena to Sock" wins at latency 12 and misses cost ($8).
- **Why no build earns both:** the cost star ($6) needs all six requests on Tuna. They cross (7,1) at different ticks, the first no sooner than `t7`, so the last one reaches Tuna at `t13` at the earliest and resolves at 14. Any request on Sock costs at least $7.
- **Aha:** lengthen Lena's lane by two to wait behind Ravi's burst for the cost star, or send her to Sock for the latency star.
- **Hard star:** either; both is impossible. Reference builds: $6, latency 14, 17 pieces with one junction; $8, latency 12, 14 pieces.
- **Design note:** models take requests from any side, and answered requests never collide, so the two walls beside Tuna carry the level. Without them, two lanes reach Tuna side by side and both stars come back.

### 12. Crossroads

- **New idea:** no piece lets one route cross another, but the Mask passes a request straight through from any side, so it's the only crossing on the board. It also holds every request for an extra tick, clean or not.
- **Combines:** collision timing (level 5) with the Mask (level 3).
- **Mix:** ana `t0` S, `t4` S, from the west to Tuna in the east; ben `t0` M, `t4` M, from the north to Sock in the south. No junctions. Walls leave Tuna open only to the west and Sock only to the north, so neither user can reach the other's model.
- **Pressure:** "straight across" collides in the Mask. "Delay Ben's lane by two" wins at latency 15 and misses latency.
- **Aha:** two clean streams share the Mask by taking turns, two ticks each, and delaying Ana rather than Ben puts the faster model last.
- **Hard star:** latency (14), which is the floor: four requests hold the Mask for eight ticks from `t3`, so the last leaves at `t11`, and only a Tuna request can resolve by 14. Reference build: $6, latency 14, 10 pieces.

### 13. Holding Pattern

- **New idea:** the holding pattern. Two junctions and two curves make a loop that delays a request by four ticks where the walls leave room only for a two-tick detour.
- **Combines:** merging junctions and collision timing (level 5).
- **Mix:** eli `t0`–`t4` S, five in a row along the top corridor; fay `t0` S along the corridor below, which has one 2×1 pocket. Fay merges into Eli's lane at (6,0), next to Tuna. Model: Tuna.
- **Pressure:** "shortest lanes" and "a two-tile detour" collide at the merge. "Holding pattern starts on the way out" sends Fay straight through and collides too.
- **Aha:** a junction entered by a branch leaves by its stem without turning, so a merge junction and a split junction side by side make a loop, and the split's starting branch decides who laps.
- **Hard star:** none beyond the clear: every win is ★★★. Reference build: $6, latency 15, 16 pieces with three junctions.

### 14. Sacrifice

- **New idea:** over-provision on purpose. No build with two junctions sends every request to its own tier, and the budget leaves no room for a second mistake.
- **Combines:** chained junctions across three models (level 4) with the budget.
- **Mix:** one user, gus, every two ticks from `t0`: S, L, M, S, M, S. Models: Sock, Slopus and Tuna.
- **Pressure:** "everything to Slopus" and "one junction: Sock and Slopus" ($15) fail over budget. "Second junction starts on Tuna" and "first junction starts on the chain" fail the eval.
- **Why it's the only win:** over every junction tree with up to two junctions, the cheapest valid build is $13, and only one tree reaches it: the first junction alternates Sock and the second junction, and the second alternates Slopus and Tuna, starting on Slopus. Requests 1 and 6 are over-provisioned. A third junction would bring it down to $11.
- **Aha:** stop looking for the build where every request gets its own tier; look for the cheapest one that's wrong.
- **Hard star:** none beyond the clear: the only win is $13 at latency 21. Reference build: $13, latency 21, 14 pieces with two junctions.

### 15. Gauntlet

- **New idea:** none. The bonus finale: the Mask crossing (level 12) and the holding pattern (level 13) at once.
- **Mix:** ana `t0` S, `t5` S, west to Tuna along a walled corridor with one 2×1 pocket; ben `t0` M, `t2` M, north to Sock down a walled corridor with none. The Mask sits where they cross.
- **Pressure:** "straight across" collides in the Mask. "Ana's two-tile detour" collides with Ben's second request. "Holding pattern starts on the way out" collides in the Mask.
- **Aha:** Ben can't wait, so Ana must: a two-tick detour still meets Ben in the Mask, and only a lap of the holding pattern clears it. Ana's second request laps too, because each request turns the loop's junction once.
- **Hard star:** none beyond the clear. Reference build: $6, latency 19, 14 pieces with two junctions.

---

## Par times

Par time is the target minutes for a first-time player to clear a level at one star, including reading the briefing deck, failed runs and reading traces. Players never see it.

| # | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Par (min) | 1 | 1 | 1 | 2 | 2.5 | 1.5 | 2 | 3.5 | 2 | 4 | 20.5 |

The campaign is about 20 minutes: a one-star clear from the title screen to the first ⭐ on level 10.

---

## Desk review

Measured on each level's leanest winning build (its reference solution):

- **Pieces placed:** pieces in the reference build.
- **Decisions:** choices the build has to get right beyond laying a route: each junction's starting branch the player sets (player junctions that split, and 🔒 junctions), plus each lane deliberately lengthened for timing.
- **Concerns:** the things the board must satisfy at once, from tier, cost (the budget or the cost star bites), PII, Attack, timing (collisions or the latency star bites through the Mask's hold), outage and locked pieces. A concern counts when a pressure build or a star target exercises it.

| # | Pieces placed | Decisions | Concerns | New idea needed for ⭐ |
|---|---|---|---|---|
| 1 | 16 | 0 | 2: tier, cost | yes: without links nothing is answered |
| 2 | 11 | 1: junction branch | 2: tier, cost | yes: without the junction the key runs out |
| 3 | 17 | 2: two junction branches | 2: PII, Attack | yes: PII leak, jailbreak or false positive without both guardrails |
| 4 | 20 | 2: two junction branches | 2: tier, cost | yes: one junction fails over budget |
| 5 | 22 | 2: split branch, delay Kai's lane | 3: tier, cost, timing | yes: the shortest lanes collide |
| 6 | 17 | 1: junction branch | 3: tier, cost, PII and timing | **no:** everything through the Mask still wins ★★☆; the idea is needed for the latency star |
| 7 | 21 | 2: two junction branches | 3: tier, cost, Attack | yes: one junction into the Block fails on a false positive |
| 8 | 19 | 2: two junction branches | 3: tier, cost, outage | yes: straight to Sock fails with Sock down |
| 9 | 7 | 2: 🔒 junction branch, new junction branch | 5: tier, cost, PII, Attack, locked | yes: the locked layout as found leaks PII |
| 10 | 29 | 6: four junction branches, two delayed lanes | 6: tier, cost, PII, Attack, timing, outage | (no new idea) |

**Pass rule:**

1. Each new idea is needed for ⭐. **Level 6 fails this today**: see the table.
2. Level 10 has the most decisions and concerns. Passes.
3. Levels 2–9 ask for 1–2 decisions each. Passes.
4. Concerns never fall two levels in a row. Passes: 2, 2, 2, 2, 3, 3, 3, 3, 5, 6.
5. Levels 6 and 9 dip in pieces placed. Passes: 22 → 17 and 19 → 7.

---

## Easing levers

When a level is too hard, ease it with these, mildest first:

1. Deck copy.
2. Extra straights and curves.
3. Walls that close off tempting dead ends.
4. Changing the request count by ±1.

Never change the junction count or a level's new idea. Never move a budget so that a pressure build passes. A change counts only once `npm run check` passes again.

---

## Playtest gate

v1 ships on the playtest: five first-time players from GTM, solutions engineering or new hires, with a silent observer. A player stuck past 3× a level's par time gets the next easing-lever hint, and that level counts as a fail. v1 ships when:

- the median time from the title screen to the first ⭐ on level 10 is 22 minutes or less,
- no level's median runs past 1.5× its par time, and
- at least 4 of 5 players clear the campaign.

On failure, ease the levels with the levers, re-check, and playtest again with fresh players.

---

## Level-design rules

**Campaign**

- Levels 4–9 each add exactly one new idea, and that idea is needed for a ⭐ clear. Level 10 adds none and is the only peak.
- Locked pieces appear only in level 9.
- Every campaign level can be cleared at three stars. A level whose stars pull against each other is a bonus level.

**Bonus levels**

- Bonus levels set `bonus: true` and are numbered 11 and up. They open at 25 campaign stars.
- Each has a briefing deck. Its solutions together still earn both stars, and its pressure builds show why no single build does.
- A level's budget never triggers before the failure it teaches, unless the budget is the lesson (levels 4 and 6).
- A level with both a direct lane to a model and a Virtual model in front of that model makes the direct lane one tick shorter than the Virtual model lane.

**Format**

- One JSON file per level, valid against the schema. The `Level` type is generated from the schema and committed.
- Pieces are named by their sides. A link is `{kind: "link", x, y, sides}` with sides `EW`, `NS`, `NE`, `ES`, `SW` or `NW`. A junction is `{kind: "junction", x, y, stem, branches: [a, b], branch: 0 | 1}`.
- `solutions` each name the stars they earn, and together they cover both stars. `pressure` builds each expect `fail:<kind>`, `miss-cost` or `miss-latency`. Neither ships in the game file.
- Piece allowances are the most any reference or pressure build needs, plus 3 straights and 2 curves. Junction allowances are exact.
- Briefing decks (`deck`, 1–3 cards of `heading`, `text` and `illustration`) describe what is on screen, so re-check them after any UI change. Levels 1–9 and bonus levels get one; level 10 doesn't. Each card's text is one or two sentences, and its illustration id names a drawing in `src/board/illustrations.ts`. `npm run check` enforces all of this.

**What `npm run check` enforces** beyond the schema: no overlapping tiles; `pii` and `attack` present exactly when the safety state needs them; PII text present in the input; the cost target below the budget; every solution winning and earning the stars it names; both stars reachable; `bonus` set exactly on levels numbered after the campaign; every pressure build failing for its labelled reason; and an empty board failing.

**Known gap against these rules** (the JSON passes `npm run check`, which doesn't enforce it): levels 1–3 have smaller straight and curve allowances than the +3 / +2 rule gives. Level 1 has 13 / 5 against 16 / 7, level 2 has 9 / 3 against 11 / 4, and level 3 has 14 straights against 16.
