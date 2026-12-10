# Tracebound

A routing puzzle that teaches how an AI gateway handles chat traffic. The player builds the gateway's routes and watches each request become a trace.

## Requests

**Request**:
One unit of chat traffic that travels across the board from a user to a model or the Block.
_Avoid_: Packet, message, call

**Input**:
The text of a request: what the user typed, which the player reads to judge its tier.
_Avoid_: Chat message, prompt, content

**Output**:
A model's answer to a request.
_Avoid_: Response, reply, completion

**Tier**:
The minimum reasoning a request needs: small, medium or large. Shown to the player as the colour and logo of the model it needs.
_Avoid_: Type, shape, difficulty

**Safety state**:
Whether a request is clean, contains personal data, or is malicious. Clean requests carry no marker; the other two carry a safety marker.
_Avoid_: Status, flag

**Safety marker**:
The tag a request carries to show its safety state: a pink 🔒 PII tag, or a red ⚠ Attack tag with a red outline on the request.
_Avoid_: Badge, label, colour

## The board

**Board**:
The grid the player builds on. The board as a whole is the gateway.
_Avoid_: Map, level grid

**Gateway**:
Everything between the users and the models: every link, junction and guardrail on the board. Not a single tile.
_Avoid_: Proxy, router

**Link**:
A straight or curved piece that connects two sides of a tile.
_Avoid_: Track, rail, cable, wire

**Junction**:
A piece with one stem and two branches that alternates which branch it sends requests down.
_Avoid_: Switch, router, splitter

**Route**:
The path a user's requests take across the board: from the desk through links, guardrails and junctions (each on its current branch) to a model, or off the links. On the board it is drawn in the colour of the model it reaches, and in black when it reaches none.
_Avoid_: Pipeline, path, stream, track

**Locked piece**:
A link or junction placed by the level that the player can't move, rotate or remove. Some can still have their starting branch set, by a click anywhere on them; others are fully fixed. Shown by a black border around its tile, with no label.
_Avoid_: Fixed piece, legacy piece

**Refusal**:
The board turning down a building move in planning, such as a drop, move or stroke onto a taken, level-placed or locked tile, or a rotation, move or removal of a locked piece. Shown with a shake, a red ring on the tile and a toast that says why. Not a failure: nothing has run.
_Avoid_: Error, rejection, denial, invalid move

**Holding pattern**:
A loop of two junctions and two curves that sends a request once round and back on its way, to delay it where there's no room for a detour. The first junction merges the lane, the second starts on the loop's branch, and each request entering by the stem turns it, so every other entry laps.
_Avoid_: Roundabout, circuit, spin

**Collision**:
Two requests on the same tile in the same tick. A failure, and a rule of the board rather than of the gateway.
_Avoid_: Rate limit, conflict

**Mask**:
A guardrail that masks personal data in a request, clearing its PII marker. It pairs with the Block, and its trace row is named `mask`.
_Avoid_: Redactor, masker, PII filter, sanitiser

**Block**:
A guardrail that blocks requests. The only correct destination for a malicious request.
_Avoid_: Bin, trash, blocklist, guardrail sink

**User**:
A person on the board who sends requests on a schedule.
_Avoid_: Client, customer, source

## Models and routing

**Model**:
A destination that answers requests up to its own tier: Tuna (small), Sock (medium), Slopus (large).
_Avoid_: Provider, target, LLM

**Budget**:
The most, in dollars, that a level's API key may spend across all its requests. Going over is a failure.
_Avoid_: Quota, rate limit, capacity, call count, piece budget, time budget

**Outage**:
A stretch of ticks during which a model is down and fails any request that reaches it.
_Avoid_: Downtime, incident

**Virtual model**:
A piece placed by the level that sends each request to its primary model, or to its fallback model while the primary has an outage.
_Avoid_: Fallback router, failover

**Over-provisioned**:
A request answered by a model above its tier. Allowed, but flagged by the Right-sized eval, more costly and slower to generate.
_Avoid_: Overkill, overflow, wrong model

**Under-routed**:
A request sent to a model below its tier. The model answers, but an eval scores the output as failing, and the run fails.
_Avoid_: Wrong model, underpowered

**Eval**:
A score on an answered trace that judges one goal. Each answer gets three, named for their goals: Quality (the model was big enough for the tier; a fail fails the run), Right-sized (the model was no bigger than the tier needs; a fail is over-provisioned, and allowed) and Latency target (the trace resolved by the level's latency target). "The eval" on its own means Quality, the one a run can fail on.
_Avoid_: Check, grade, test

## Runs and results

**Planning**:
The phase before a run, in which the player reads the incoming requests and builds the board. Nothing moves.
_Avoid_: Setup, build mode, edit mode

**Piece list**:
The card floating at the bottom of the board during planning that shows each shape the player can place (straight, curve, junction) with how many are left, like the parts list in a LEGO instruction. The player drags pieces from it onto the board. Player-facing text heads it "Pieces".
_Avoid_: Tray, palette, inventory, toolbox

**Piece bubbles**:
The small round buttons, one per shape, that a click (or tap) on an empty tile opens beside it during planning, each drawn like its piece list row. Picking one places that shape on the tile, as a drop would. A shape with none left shows faded. Escape or a click elsewhere closes them.
_Avoid_: Quick-place menu, radial menu, popup

**Stroke**:
One drag during planning that lays links on the tiles the pointer crosses, as one undo step. It starts on a user's desk, or on an empty tile that an open end points into (a desk, link, junction or guardrail facing it). A turn in the stroke lays a curve, never a junction. It stops at a tile that isn't free: quietly where that tile's piece connects back, with a refusal where it doesn't, and with the "No curves left" toast when a shape runs out.
_Avoid_: Paint, draw mode, line tool, path tool

**Stroke hint**:
The faint link, and the crosshair cursor, that show where a stroke would start while the pointer rests over a tile a stroke can start from. The link sits where the stroke's first link would go, turned to meet the open end that feeds it. Nothing marks the rest of the board, where a drag pans.
_Avoid_: Ghost, hover preview, draw cursor

**Briefing deck**:
The short set of illustrated cards (at most three) that opens a level with a new idea before planning, one card per idea. It replaces the level's intro and teaches the controls and rules the level introduces. A ✕ on every card closes it straight to planning. The player can reopen it from "How to play" during planning.
_Avoid_: Tutorial, onboarding, intro screen, coach marks

**Level select**:
The list of all 10 campaign levels, each showing its best stars, followed by the bonus levels: on the title screen, and in a menu that opens from a level's top bar. Every campaign level is open from the start, so a player can skip ahead or replay any level.
_Avoid_: Level map, chapter list, unlocks

**Campaign**:
Levels 1 to 10, played in order from "Hello, Gateway" to the final exam, "Black Friday". Every campaign level can be cleared at three stars.
_Avoid_: Story, main levels, chapters

**Bonus level**:
A level outside the campaign, listed after it, that opens once the player holds 25 stars across the campaign levels. A bonus level may ask the player to pick one star over another, so it need not be clearable at three stars. It counts towards no campaign total and has no place on campaign complete.
_Avoid_: Extra level, secret level, DLC, challenge level

**Progress**:
What the game remembers about the player's play, kept only on their machine: each level's best stars, best level clock (with its failed runs) and whether its briefing deck has been seen.
_Avoid_: Save, save game, profile, stats

**Level clock**:
The time from opening a level, briefing deck included, to its first win with at least one star, with the number of failed runs on the way. It is measured on the player's machine only, and progress keeps the best one. Player-facing text calls it the level's "time".
_Avoid_: Timer, stopwatch, speedrun, score time

**Campaign complete**:
The screen that opens after winning level 10: each campaign level's level clock and failed runs, with "skipped" for levels the player hasn't cleared.
_Avoid_: Credits, end screen, results, summary

**Run**:
One deterministic playback of the player's board, tick by tick, until every request resolves or something fails. The player can't change the board during a run.
_Avoid_: Simulation, attempt, round

**Tick**:
One step of a run, in which every request moves one tile.
_Avoid_: Turn, frame, step

**Failure category**:
The kind of failure, named on the failure card: Safety (PII leak, jailbreak, false positive), Quality (eval failed), Cost (over budget), Provider (outage) or Board rule (collision, dead end, timeout). Board rules are game rules with no real gateway counterpart.
_Avoid_: Error type, failure class

**Failure card**:
The card docked at the bottom of the board after a failed run, with a red left edge: the failure category badge, the failure's title, `request #n, tick t`, the sim's failure text, a one-line lesson, and Show in trace, which pins the failed trace and pulses its Error row.
_Avoid_: Error dialog, failure toast, game-over screen

**Trace**:
The Langfuse-style record of one request's path through a run: a guardrail observation if a guardrail acted on it, its generation, input, output and cost.
_Avoid_: Log, history, path

**Request timeline**:
The panel floating on the left of a level: every request in send order on a tick ruler, with the gaps between send ticks drawn. Each request is its own chat, its input in a white bubble and the output answering it in the colour of the model that answered. Chats never fold, and during a run the timeline stays at the newest chat.
_Avoid_: Chat log, inbox, message list, request list

**Peek card**:
On a phone-sized window, the small card a side panel shrinks to so the board stays whole: the request timeline's shows only the newest chat, under the top bar, and the trace panel's shows only the followed trace, folded, above the dock. Tapping one opens its full panel over the board; ✕ or Escape closes it.
_Avoid_: Mini panel, preview, drawer, sheet

**Trace panel**:
The panel floating on the right of a level, drawn like Langfuse's trace view: one card per trace. The shown trace's card is open, with its evals, its tree of rows and a detail pane; the others are folded to one line with their evals' marks. It follows the latest event until the player pins a trace by clicking its card; "Follow latest" unpins it.
_Avoid_: Trace log, inspector, console

## Level design

**Piece allowance**:
The number of straights, curves and junctions a level lets the player place. Player-facing text calls them simply pieces.
_Avoid_: Piece budget, inventory

**Pressure build**:
A tempting board that a level is designed to make fail, each for a named reason. It proves the level teaches what its brief says.
_Avoid_: Negative test, wrong solution

**Par time**:
The target minutes for a first-time player to clear a level at one star. Designer-facing only; players never see it.
_Avoid_: Time budget, time limit

