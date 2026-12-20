# Architecture-aware review: evaluation setup

The question: does an agent find more real problems when it gets the exact architecture and the
blast radius of a change, instead of the diff alone?

This is context for an agent, not training a model. "An agent taught by the diagram" here means
the agent gets the graph as structured context and tools.

## Cases

Seeded bugs, made by mutating a clean change in the demo-shop style (generic names only):

| id | mutation | rule |
| --- | --- | --- |
| unregistered-consumer | add a consumer and omit `AddConsumer<T>` | `consumer-not-registered` |
| publish-before-save | publish, then `SaveChanges` | `publish-before-save` |
| missing-auth | new endpoint without the sibling admin check | `endpoint-missing-auth` |
| route-one-side | rename the frontend route only | `frontend-unknown-route` |
| enum-unhandled | add an enum value and leave the switch unchanged | `enum-unhandled` |
| status-unguarded | set a status without checking the current one | `status-without-guard` |

The cases live as pytest fixtures in `archlens/tests/test_rules.py`. Each rule has a positive and
a negative case. Scripts are under `archlens/tools/eval/`.

Past pull requests of private applications are for local use only and are not fixtures here.

## Arms

The same agent and model, three contexts:

1. the diff only;
2. the diff plus `archlens review` (blast radius, siblings, rule findings);
3. the diff plus the `archlens mcp` tools.

## Measures

- recall: seeded bugs found / seeded bugs;
- precision: confirmed problems / reported problems;
- tokens and time.

## Results

The deterministic rules were run through `tests/test_rules.py`. Every rule's positive case fired
and every negative case stayed quiet (35 tests in the suite, including the original 15).

| arm | recall | precision | cost |
| --- | --- | --- | --- |
| rules inside the review pack | 6 / 6 seeded rule bugs in the fixture suite | 6 / 6 on the matching negative cases | local, no model |
| diff only | not run: needs an agent session | — | — |
| diff plus review pack, with an agent | not run: needs an agent session | — | — |
| diff plus MCP tools, with an agent | not run: needs an agent session | — | — |

To repeat the rules measurement:

```powershell
cd archlens
.venv\Scripts\python tools\eval\run_rules_eval.py
```

An agent comparison needs a chosen model and a recorded transcript for each arm. Until that run
exists, the table above is the measured part: the map's rules catch the seeded bugs without a model.
