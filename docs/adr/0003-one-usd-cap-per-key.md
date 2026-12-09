# One USD cap per key

Each level has one API key with one budget: a dollar cap shared by every request on the key. Reaching a model over the cap fails the run with `429 spend_limit_exceeded`, and nothing is charged. This matches the real gateway's USD spend limits. Per-user caps, request counts and rate limits were rejected: they add rules without adding a lesson, and "budget" would stop meaning one thing. The piece allowance is a separate idea and is never called a budget.

## Consequences

- A level's cap must not trigger before the failure the level teaches, unless the cap is the lesson (levels 4 and 6). The cost star's target sits below the cap.
