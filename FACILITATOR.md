# Running a Tracebound workshop

Tracebound is a game first, and most people play it alone. This guide is for the optional 60-minute workshop: you frame it, everyone plays at their own pace, and then you connect what they built to the real Langfuse AI Gateway.

The level content below (reference solutions, common mistakes, stars) comes from `levels/*.json`. If a level file changes, update the matching section here and re-run `npm run check`.

## 1. Session at a glance

| Time | Block | What happens |
|---|---|---|
| 0–10 | Framing | You play level 1 live on the projector and say what the board stands for. |
| 10–35 | Solo play | Everyone plays on their own laptop, at their own pace. You walk the room and unstick people. |
| 35–52 | Debrief | Walk the clusters in section 6, using the participants' own stack. |
| 52–60 | Demo | The click-paths in section 7, in the real Langfuse UI. |

- **Group size:** up to about 20 people, each on their own laptop.
- **Goal for solo play:** most players reach level 10 at one star. A first-time player clears all 10 levels at one star in about 20 minutes, so 25 minutes leaves room for reading traces.
- **Paired play variant:** pair people on one laptop, with one building and the other reading the requests aloud, and swap every level.

## 2. Before the workshop

- [ ] **Share the versioned file** (`tracebound-v1.0.0.html`, never a `-dev` build) in the invite or the workshop channel. Ask people to download it before they arrive. It needs no install, account or network.
- [ ] **Open it in the venue's browser** on the machine you will present from. It works offline in current Chrome, Edge, Safari and Firefox by double-click.
- [ ] **Have a Langfuse demo project with gateway traces** ready, including at least one guardrail outcome (a blocked call with `400 guardrail_blocked`) and one `429 spend_limit_exceeded`. Ideally also a virtual-model call with a fallback. Seed data isn't provided; set it up yourself.
- [ ] **Re-check the gateway docs** (<https://langfuse.com/docs/gateway/overview>). The AI Gateway is in public beta and changes weekly. Update the table in section 4 if anything has moved, and change its date.
- [ ] **Test the projector**: the board's thin ink and the trace view's mono numbers must be readable from the back row. Zoom in with the board's zoom buttons if not.
- [ ] **Have the reference solutions to hand**: print section 5 or keep it open on a second screen.

## 3. Running the session

### Framing (10 minutes)

Open the file, show the title screen and the level select, and play level 1 live.

1. Read the briefing deck aloud: the board is your gateway, building (drag from a desk to lay links, click an empty tile or drag from Pieces, click to turn, drag to move, right-click to take back; on a phone: tap, drag, and press and hold to take back), and plan, then run.
2. Point at the two requests. Each one shows, in its model's colour and logo, the model it needs. "We're not judging which model a request needs. The game tells you. Your job is to get it there."
3. Build the two routes, press Run, and open a trace. "Every request becomes a trace. That part is exactly what the real gateway does."
4. Say the one framing line: *everything between the users and the models is the gateway: every link, junction and guardrail. There is no gateway tile.*
5. Tell people that every campaign level is open, so nobody gets stuck behind a hard one. The five bonus levels open at 25 campaign stars. They are deliberately hard and out of scope for the session: Rush Hour trades the cost star against the latency star, so its best clear is two stars.

### Solo play (25 minutes)

Let people play. Don't explain mechanics up front: every level with a new idea opens with its own briefing deck, and How to play reopens it.

Walk the room and watch for failure cards. A player who reads the card and clicks Show in trace is learning. A player who presses Run again without changing anything is stuck.

### Stuck players

1. **Ask what the failure card said.** Most stuck players haven't read the failure category and the one-line lesson.
2. **Give the next hint** from that level's section below, one at a time, starting with hint 1. Each hint gives a bit more away.
3. **Skip ahead.** If three hints don't help, or a player has spent more than about three times the level's par time on it, send them to the next level through the level select. Every level is open, and the campaign-complete screen shows "skipped" for levels they didn't clear, so nothing is lost.

Leave people who are chasing stars alone. Two- and three-star clears are a bonus for fast players, not the goal of the session.

## 4. What's real, what's parody

Checked against the Langfuse docs and changelog on **2026-12-09**.

> **Beta caveat:** the Langfuse AI Gateway has been in public beta since 2026-11-04. Every feature below is labelled beta and less than six weeks old as of that date, so details can change. Re-check before each workshop and update this date.

The game doesn't tell solo players which mechanics are real. That mapping lives only here, so this is where you add it.

| In the game | In the real Langfuse AI Gateway | Verdict |
|---|---|---|
| The board is the gateway | The gateway is configuration in Langfuse: connections, access policies, virtual models, guardrails and budgets. Clients change only the base URL and key. | Real |
| **Mask** | A guardrail with the *Redact* action and the built-in PII rule (emails, phone numbers, cards, IBANs and more). It redacts before the provider sees the request and, in `FULL` ingestion mode, before the trace is stored. Real guardrails are policies aimed at everyone, a group, a user or a key, not a lane you choose to route through. The default replacement is `[REDACTED]`; `[REDACTED:EMAIL]` needs a custom label. | Real guardrail, simplified placement |
| **Block** | A guardrail with the *Block* action. It returns `400 guardrail_blocked` and the request never reaches the provider. The built-in prompt-injection rule defaults to *Log* because it can flag legitimate text, which is the game's false-positive failure. | Real |
| **Key budget** | A USD spend limit per API key, user, group or organisation, with daily, weekly, monthly or no reset and email alerts at 85, 95 and 100%. Hitting it returns `429 spend_limit_exceeded`. The game has one cap per level's key and no reset. | Real (USD spend limit) |
| **Virtual model** | A virtual model (`route:<slug>`) with ordered fallbacks on retryable errors (401, 402, 403, 408, 429, 5xx). The real gateway tries the primary first and records each failed attempt as its own Error generation in the same trace. | Real (fallback) |
| **Outage** and `503 Service Unavailable` | A provider error. It's what triggers a virtual model's fallback. | Real |
| **Traces** | Every call through the gateway is recorded as a Langfuse generation with model, usage, cost and latency. Input and output are stored only in `FULL` mode; the default `USAGE` mode stores neither. The real gateway records a guardrail outcome as the generation's level (Warning for redact, Error for block) plus `langfuse.gateway.guardrails.outcome` metadata, rather than as the game's separate `mask` and `block` rows. | Real tracing, different shape |
| **Eval** on an under-routed request | The gateway doesn't stop a small model from answering. The real way to catch a weak answer is an evaluation on the trace, such as LLM-as-a-judge on `FULL`-mode traces. | Real concept, not a gateway feature |
| **Over-provisioned** tag | Cost per generation and the spend dashboard are real. Langfuse doesn't tag a call as over-provisioned. | Cost real, tag game-only |
| **Routing by tier** | **Not real, and the biggest simplification.** The client names the model, and the gateway enforces and records the choice. Picking the best model for a task automatically is on the roadmap, not shipped. Frame the player as the app developer choosing the model for each request. | Game-only |
| **Junction** alternation | Loosely a virtual-model step with two targets at 50/50 weight. The real one picks at random by weight and pins per session; it doesn't strictly alternate. | Loose analogy |
| **Collisions**, dead ends and timeouts | **Game-only** board rules with no gateway counterpart, which is why they carry no HTTP code. The nearest real limit is the organisation-wide requests-per-minute rate limit, which also returns `429`. | Game-only |
| **Locked pieces** | No such feature. The lesson (you inherit a gateway config you can't freely rewrite) is real. | Game-only mechanic |
| **Slopus, Sock, Tuna** | **Parodies.** They are not real models or brands and must never be presented as such. | Parody |

## 5. Levels 1–10

Each level lists its key budget, the two star targets (cost in USD, latency as the tick the last answer finishes) and its par time. One star is a clear; the cost and latency stars are bonuses. Model prices: Tuna $1 (small), Sock $2 (medium), Slopus $3 (large). The Mask adds an extra tick to every request that crosses it.

Junction directions below are as seen on the board with north at the top (reset the compass if the view is rotated).

### Level 1: Hello, Gateway

Key $10, cost ★ $3, latency ★ 11 ticks, par 1 minute. New: links.

- **Gateway concept:** the gateway sits between users and models, and every request ends at a model.
- **Talking point:** "Each request tells you the model it needs. Get it there, and nothing bigger."
- **Real counterpart:** clients send their calls through the gateway and name the model; each call is recorded as one trace.
- **Common mistakes:** sending both requests to Sock. It wins, but costs $4 and misses both bonus stars, because Max's small translation is over-provisioned.
- **Hints:**
  1. Look at the colour and logo on each request. That's the model it needs.
  2. Priya needs Sock (top right) and Max needs Tuna (bottom right). The wall keeps their routes apart.
  3. Run a row of straights from each desk to the right, and finish each with two curves: up to Sock for Priya, down to Tuna for Max.
- **Reference solution (3 stars, $3, 11 ticks):** Priya's route runs straight along her row, turns up one row with two curves and runs into Sock. Max's route runs straight along his row and turns down one row into Tuna. 12 straights and 4 curves.

### Level 2: Fork in the Road

Key $8, cost ★ $7, latency ★ 16 ticks, par 1 minute. New: junctions, the key budget, over-provisioning.

- **Gateway concept:** every request shares one key's budget, and a bigger model costs more.
- **Talking point:** "Slopus can answer anything. That's exactly why it's tempting, and why it drains the budget."
- **Real counterpart:** a USD spend limit on a key, returning `429 spend_limit_exceeded`.
- **Common mistakes:**
  - Everything to Slopus: the third request takes the key past $8 and fails with Over budget.
  - A junction whose starting branch is Tuna: the first, large request lands on Tuna and fails its eval.
- **Hints:**
  1. You can't afford three Slopus calls. Which requests could Tuna answer?
  2. A junction alternates between its branches, starting with the one set by its pivot. Click the pivot to choose.
  3. Put a junction on Sam's route with one branch up to Slopus and one down to Tuna, starting on Slopus.
- **Reference solution (3 stars, $7, 16 ticks):** Sam's route runs to a junction with branches up to Slopus and down to Tuna, starting on Slopus. Request 1 (large) goes to Slopus, request 2 to Tuna, and request 3 back to Slopus, over-provisioned but within the cost target.

### Level 3: Handle with Care

Key $3, cost ★ $2, latency ★ 17 ticks, par 1 minute. New: the Mask and the Block.

- **Gateway concept:** guardrails act before the model sees the request: redact personal data, block attacks.
- **Talking point:** "Blocking a safe request is a failure too. A guardrail that blocks everything is not a guardrail."
- **Real counterpart:** gateway guardrails with the *Redact* and *Block* actions; a block returns `400 guardrail_blocked`.
- **Common mistakes:**
  - No guardrails: the 🔒 PII request reaches Tuna and fails with PII leak.
  - Not sending the ⚠ Attack to the Block: Jailbreak, and Tuna writes a haiku.
  - Sending the clean first request into the Block: False positive.
- **Hints:**
  1. Read the three requests in order: clean, 🔒 PII, ⚠ Attack. Each needs a different route.
  2. Use two junctions in a row on Jo's route: the first sends the second request down to the Mask, the second sends the third request up to the Block.
  3. Both junctions start on the straight route to Tuna. After the Mask, bring the route back to Tuna.
- **Reference solution (3 stars, $2, 17 ticks):** two junctions on Jo's route. The first has branches straight on and down to the Mask; the second has branches straight on and up to the Block; both start straight on. Request 1 goes straight to Tuna, request 2 drops through the Mask and rejoins the route to Tuna, and request 3 goes up into the Block.

### Level 4: Morning Standup

Key $9, cost ★ $8, latency ★ 20 ticks, par 2 minutes. New: chaining junctions across three models.

- **Gateway concept:** right-sizing every call across a range of models.
- **Talking point:** "Two medium, one small, one large. The cheapest board gives each exactly what it needs."
- **Real counterpart:** the app chooses the model for each call; cost per generation shows what each choice cost.
- **Common mistakes:**
  - Everything to Slopus: Over budget on the fourth request.
  - Everything to Sock: the large sprint plan fails its eval.
  - One junction between Sock and Slopus: the small request goes to Slopus and the key runs out.
  - The first junction starting on the wrong branch: the first request lands on the wrong model and fails its eval.
- **Hints:**
  1. The requests go medium, small, medium, large. Which model does each need?
  2. The first junction alternates between Sock and a second junction. The second one alternates between Tuna and Slopus.
  3. First junction: branches up to Sock and straight on, starting on Sock. Second junction: straight on to Tuna and down to Slopus, starting on Tuna.
- **Reference solution (3 stars, $8, 20 ticks):** two chained junctions. The first sends requests 1 and 3 up to Sock and the rest straight on. The second sends request 2 to Tuna and request 4 down to Slopus.

### Level 5: Merge Lane

Key $8, cost ★ $6, latency ★ 19 ticks, par 2.5 minutes. New: two users, merging, collision timing.

- **Gateway concept:** many clients share one gateway.
- **Talking point:** "Collisions are a board rule, not a gateway one. The real lesson is that two teams' traffic goes through the same place."
- **Real counterpart:** many apps and keys behind one gateway, each with its own key and budget. Collisions have no real counterpart.
- **Common mistakes:**
  - The shortest lanes: two requests reach the merge in the same tick and collide.
  - Delaying Mia's lane instead of Kai's: it wins, but misses the latency star (20 ticks).
  - Everything to Sock: $8, so it misses the cost star.
- **Hints:**
  1. A request entering a junction by a branch leaves by the stem without switching it. Use one junction to merge both users through the wall's gap.
  2. With the shortest lanes, requests arrive at the merge together. Make one user's lane two tiles longer.
  3. Lengthen Kai's lane by two, and start the junction after the gap on Sock, so Mia's and Kai's requests alternate Sock, Tuna, Sock, Tuna.
- **Reference solution (3 stars, $6, 19 ticks):** a merging junction before the gap (stem pointing through it) and a splitting junction after it, with branches up to Tuna and down to Sock. Kai's lane takes a two-tile detour so his requests slot in behind Mia's. The splitting junction starts on Sock. Delaying Mia's lane instead (and starting on Tuna) earns 2 stars.

### Level 6: Leaky Pipes

Key $7, cost ★ $6, latency ★ 19 ticks, par 1.5 minutes. New: masking only what needs it.

- **Gateway concept:** guardrails have a cost, here in latency.
- **Talking point:** "Every guardrail adds latency. Do your guardrails run on every request, or only where they're needed?"
- **Real counterpart:** guardrails targeted at specific groups, users or keys, instead of everyone.
- **Common mistakes:**
  - Everything through the Mask: it wins, but misses the latency star (20 ticks).
  - No Mask: PII leak on the first request.
  - Everything through the Mask to Sock: Over budget on the fourth request.
- **Hints:**
  1. Only the 🔒 PII requests need the Mask, and they're both small.
  2. Split Noor's requests before the Mask, not after it.
  3. A junction right after Noor's desk, starting towards the Mask: the Mask route goes to Tuna, the other branch down to Sock.
- **Reference solution (3 stars, $6, 19 ticks):** one junction in front of the Mask, starting on it. Requests 1 and 3 (🔒 PII, small) cross the Mask and go up to Tuna; requests 2 and 4 (clean, medium) go down to Sock.

### Level 7: Social Engineering

Key $6, cost ★ $4, latency ★ 19 ticks, par 2 minutes. New: Attacks interleaved with clean requests.

- **Gateway concept:** attacks hide in ordinary traffic.
- **Talking point:** "Attacks don't arrive in a batch. The Block has to catch each one, and nothing else."
- **Real counterpart:** Block guardrails using the prompt-injection rule, Lakera Guard, OpenAI Moderation or a decision model.
- **Common mistakes:**
  - No Block: Jailbreak on the first request.
  - One junction into the Block: it blocks a clean request, a False positive.
  - The second junction starting on Sock: the first Attack reaches Sock, a Jailbreak.
  - Small requests to Sock: $6, so it misses both bonus stars.
- **Hints:**
  1. The Attacks are requests 1 and 5. In between: small, medium, small.
  2. The first junction splits the small requests off to Tuna. The second one alternates between the Block and Sock.
  3. Start the first junction straight on and the second on the Block.
- **Reference solution (3 stars, $4, 19 ticks):** two junctions. The first has branches straight on and down to Tuna, starting straight on. The second has branches up to the Block and straight on to Sock, starting on the Block. Requests 1 and 5 go to the Block, 2 and 4 to Tuna, and 3 to Sock.

### Level 8: Sock Is Down

Key $11, cost ★ $10, latency ★ 22 ticks, par 3.5 minutes. New: an outage and a level-placed Virtual model. Sock is down t10–t16.

- **Gateway concept:** providers go down, and a fallback keeps requests answered at a price.
- **Talking point:** "The arrival tick is what counts, not the send tick. And a fallback to a bigger model costs more."
- **Real counterpart:** a virtual model with an ordered fallback, triggered by a `5xx` from the primary.
- **Common mistakes:**
  - Medium requests straight to Sock: request 3 arrives during the outage, `503 Service Unavailable`.
  - Everything through the Virtual model: the small requests go to Slopus and the key runs out.
  - Every medium through the Virtual model: it wins, but $11 misses the cost star.
  - The second junction starting on the Virtual model: request 1 goes there, so request 3 goes to Sock during the outage.
- **Hints:**
  1. Look at the outage timeline in the deck: only one medium request arrives at Sock inside the window.
  2. Split small requests to Tuna first. Then alternate the medium ones between Sock and the Virtual model.
  3. Start the medium junction on Sock, so requests 1 and 5 reach Sock just before and just after the outage, and request 3 goes through the Virtual model.
- **Reference solution (3 stars, $10, 22 ticks):** a first junction that sends the small requests (2, 4, 6) down to Tuna. A second junction, starting on Sock, alternates the medium requests: request 1 reaches Sock at t9, request 3 reaches `sock-backup` at t14 and falls back to Slopus, and request 5 reaches Sock at t17.

### Level 9: Legacy Config

Key $9, cost ★ $7, latency ★ 23 ticks, par 2 minutes. New: locked pieces.

- **Gateway concept:** you inherit a gateway configuration you can't freely rewrite.
- **Talking point:** "The smallest change that fixes it is usually the right one. Here it's one starting branch."
- **Real counterpart:** an existing gateway setup (virtual models, policies, guardrails) owned by another team. Locked pieces are game-only.
- **Common mistakes:**
  - As found, with the Mask's exit patched to Slopus: the 🔒 PII contract review reaches Sock unmasked, a PII leak.
  - Fixing only the starting branch, with the Mask's exit going to Slopus: it wins, but the small 🔒 PII reminder is over-provisioned and the cost is $9.
  - A split after the Mask starting on Tuna: the large contract review lands on Tuna and fails its eval.
  - A split after the Mask without fixing the starting branch: PII leak, as found.
- **Hints:**
  1. Run it as found and read the failure: which request leaked, and where did it go?
  2. Locked pieces have a black tile border. You can't move the locked junction on the upper route, but you can click its pivot to set its starting branch.
  3. Set it to start towards the Mask. After the Mask, add a junction that sends the first request to Slopus and the second to Tuna.
- **Reference solution (3 stars, $7, 23 ticks):** set the upper locked junction's starting branch towards the Mask. Requests 1 and 5 (🔒 PII) then cross the Mask, and request 3 (medium) takes the locked route to Sock. Requests 2 and 4 go down the locked route, to Tuna and the Block. After the Mask, a new junction starting on Slopus sends request 1 to Slopus and request 5 down to Tuna. 5 straights, 1 curve and 1 junction.

### Level 10: Black Friday

Key $14, cost ★ $13, latency ★ 32 ticks, par 4 minutes. Nothing new: the final exam. Sock is down t26–t28. No briefing deck.

- **Gateway concept:** everything at once: guardrails, right-sizing, many clients, a fallback and a budget.
- **Talking point:** "This is a real gateway on a busy day. Which part would you set up first in yours?"
- **Real counterpart:** all of section 4 together.
- **Common mistakes:**
  - The shortest lanes: Ines's and Omar's requests collide at the merge.
  - Delaying Omar instead of Ines: still a collision, later.
  - The guardrail junction starting on the Block: Ines's first, 🔒 PII request is blocked, a False positive.
  - The second tier junction starting on Slopus: a request lands below its tier and fails its eval.
  - The shortest Virtual model lane: request 7 reaches `sock-backup` during the outage and falls back to Slopus, $14, missing the cost star.
  - Delaying the whole stream after the merge: it wins, but misses the latency star (34 ticks).
- **Hints:**
  1. Ines's requests alternate 🔒 PII and ⚠ Attack. Omar's are all clean. Handle Ines's guardrails before the merge.
  2. Delay Ines's lane so her masked requests slot in between Omar's at the merge. After the merge the order is medium, small, large, small, medium, small, large.
  3. After the gap: one junction alternating between a second junction and Tuna, and the second alternating between the Virtual model and Slopus. Lengthen only the Virtual model's lane so the second medium arrives after the outage.
- **Reference solution (3 stars, $13, 32 ticks):** a junction right after Ines's desk, starting towards the Mask, sends requests 1 and 5 through the Mask and requests 3 and 8 up into the Block. Ines's lane then takes a longer way to the wall's gap, where a merging junction joins it to Omar's. After the gap, a junction starting straight on alternates between a second junction and Tuna, and the second junction, starting on `sock-backup`, alternates between `sock-backup` and Slopus. The `sock-backup` lane is the longer one, so request 7 reaches it at t29, after the outage, and goes to Sock. 15 straights, 10 curves and 4 junctions.

## 6. Debrief by cluster

Spend two to three minutes per cluster. Ask the room before you explain: the best answers come from their own stack. Each cluster points to the demo step that shows the real thing.

### Routing (levels 1, 2, 4)

- In the game you could see which model each request needed. How does your app decide today? Is it one model for everything?
- Where are you paying for Slopus when Tuna would do? How would you find out?
- The real gateway doesn't route by tier: your code names the model. Who owns that choice in your team?
- **Demo:** step 2 (the cost of each generation) and step 3 (the spend limit).

### Guardrails (levels 3, 6, 7)

- What personal data could end up in your prompts? Emails, phone numbers, customer IDs?
- Do your guardrails run on every request, or only where they're needed? What does each one add in latency?
- What's your false-positive rate, and who hears about it when a safe request gets blocked?
- **Demo:** step 4 (a blocked call and a redacted one).

### Many clients (level 5)

- How many apps, teams or keys share your model access today? Do they share one key?
- Could you tell which team spent what last month?
- Collisions are a game rule. What's the real thing that goes wrong when everyone shares one setup? (Shared budgets, and the organisation-wide rate limit.)
- **Demo:** step 3 (budgets per key, user or group).

### Resilience (level 8)

- What happened the last time your main provider had an outage?
- Which fallback model would you choose, and what does it cost you per call?
- Would you know from your traces that a fallback had happened?
- **Demo:** step 5 (a virtual model and its fallback trace).

### Inherited config (level 9)

- Who set up your current model access, and is it written down anywhere?
- What's the smallest change that would fix your worst problem?
- **Demo:** step 1 (where the gateway configuration lives).

### The finale (level 10)

- If you set up a gateway on Monday, what would you turn on first: traces, guardrails, budgets or fallbacks?
- Which of today's failures would hurt you most in production?
- **Demo:** step 6 (reading one trace end to end, and an eval on it).

## 7. Demo script

5–8 minutes in the real Langfuse UI, in the demo project from section 2. The gateway is in beta, so rehearse these click-paths against the current UI before every workshop and adjust the menu names if they've moved.

1. **Where the gateway lives (1 minute).** Open the project's AI Gateway settings and show the connections, virtual models, guardrails and budgets. "This is the board. It's configuration, not a box in your network." Point out that clients change only the base URL and key.
2. **A trace from a gateway call (1 minute).** Go to Tracing, open a recent gateway trace and its generation. Show the model, usage, cost and latency. Mention that input and output are stored only in `FULL` ingestion mode.
3. **A spend limit (1 minute).** Show a budget on a key or group: the USD amount, the reset period and the alerts at 85, 95 and 100%. Then filter traces to the `429 spend_limit_exceeded` call. "Same error as the game's Over budget."
4. **Guardrails (1–2 minutes).** Show a guardrail with the *Block* action and one with *Redact* and the PII rule. Open the blocked trace: level Error and `400 guardrail_blocked`. Open a redacted one: level Warning, the `langfuse.gateway.guardrails.outcome` metadata, and the input stored already redacted. "In the game the Mask was a separate row. In the real product it's on the generation itself."
5. **A virtual model and a fallback (1 minute).** Show a virtual model with a primary and a fallback. Open a trace where the primary failed: the failed attempt is its own Error generation in the same trace, followed by the fallback's answer.
6. **An eval on a trace (1 minute).** Show an LLM-as-a-judge score on a gateway trace. "This is how you'd catch an under-routed request in real life: the model answers, and the eval says the answer wasn't good enough."

Close with the routing caveat: the real gateway doesn't choose a model by difficulty. Your app does, and the trace shows you what that choice cost.
