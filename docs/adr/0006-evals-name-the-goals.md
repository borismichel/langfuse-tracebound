# Evals name the goals

An answered trace is scored on three evals named for the goals a player is chasing: `quality` (the model is big enough for the request's tier), `right-sized` (the model is no bigger than the tier needs) and `latency-target` (the trace resolved by the level's latency target). An earlier design gave every answer one score, `eval`, that was 1 for any model big enough. Over-provisioning then passed with a 1 and showed only as a tag, so the trace panel never said why a run that won missed its cost star, and nothing on a trace spoke to latency at all. Named scores keep the trace Langfuse-shaped (a real project scores traces under names like these) while making each star's goal readable on the trace that broke it.

## Consequences

- Only `quality` can fail a run (Eval failed). A `right-sized` 0 is allowed: over-provisioning stays a cost and latency trade-off, not a mistake. The UI marks it amber, not red.
- `latency-target` judges a single trace against the level-wide target, so every answered trace passing it is the latency star. Blocked requests have no generation, so they carry no scores; they resolve at the Block, early.
- Content failures (PII leak, jailbreak) still end the run before any eval runs, so their traces carry no scores.
- "The eval" in failure copy, levels and facilitator notes still means `quality`.
