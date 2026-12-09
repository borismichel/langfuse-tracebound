# Tracebound

A routing puzzle that teaches how an AI gateway handles chat traffic. The player builds the gateway's routes and watches each request become a trace.

## Requests

**Request**:
One unit of chat traffic that travels across the board from a user to a model or the bin.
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

**Redactor**:
A guardrail that masks personal data in a pink request, turning it green.
_Avoid_: Masker, PII filter, sanitiser

**Bin**:
The only correct destination for a red request.
_Avoid_: Trash, blocklist, guardrail sink

**User**:
A person on the board who sends requests on a schedule.
_Avoid_: Client, customer, source

## Models and routing

**Model**:
A destination that answers requests up to its own tier: Tuna (small), Sock (medium), Slopus (large).
_Avoid_: Provider, target, LLM

**Budget**:
The number of calls a model may take in one level.
_Avoid_: Quota, rate limit, capacity

**Over-provisioned**:
A request answered by a model above its tier. Allowed, but flagged and more costly.
_Avoid_: Overkill, overflow, wrong model

**Under-routed**:
A request sent to a model below its tier. A failure.
_Avoid_: Wrong model, underpowered

## Runs and results

**Run**:
One deterministic playback of the player's board, tick by tick, until every request resolves or something fails.
_Avoid_: Simulation, attempt, round

**Tick**:
One step of a run, in which every request moves one tile.
_Avoid_: Turn, frame, step

**Trace**:
The Langfuse-style record of one request's path through a run: its spans, generation, input, output and cost.
_Avoid_: Log, history, path
