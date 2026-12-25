# Architecture findings

What `archlens review`, **Worth checking** on the map and `/review-changes` find without any model, when each rule speaks, and how this was measured.

A finding always has a file and a line. It says what the code shows, not what to do: whether it is a mistake is for you to decide. The rules look only at what the **change** caused, so an old problem that the change did not touch stays quiet.

- [The rules](#the-rules)
- [What they cannot see](#what-they-cannot-see)
- [The measurement](#the-measurement)

## The rules

| finding | weight | when it speaks |
| --- | --- | --- |
| `message-no-consumer` | high | a message is published, no consumer in the repository handles it, and the change touched the publisher or the consumer there was |
| `consumer-not-registered` | high | a changed consumer has no `AddConsumer<T>`, while others in the repository have one |
| `consumer-never-published` | medium | a changed consumer waits for a message that nothing publishes |
| `registered-not-consumer` | low | a changed type is registered as a consumer and consumes nothing |
| `publish-before-save` | high | a changed member publishes or sends before `SaveChanges`, and no transactional outbox is set up |
| `entity-without-migration` | high | a type held in a `DbSet` is new or has other properties, and the change brings no migration, no `.sql` and no snapshot |
| `endpoint-missing-auth` | high | a new endpoint has no authorization, and the endpoints beside it do |
| `removed-still-referenced` | high | a method was removed or renamed, and code that stayed still calls it |
| `signature-callers-stale` | high | a method changed, and a caller that was not changed passes another number of arguments than it has parameters |
| `enum-unhandled` | medium | an enum got a new value, and a `switch` over it does not name it |
| `frontend-unknown-route` | high | the frontend calls a route that the backend of this repository does not define, and the change touched that file or a route |
| `removed-route-still-called` | high | a route was removed, and the frontend still calls it |
| `status-without-guard` | high | a changed consumer or endpoint sets a status without looking at the present one, and the change adds a new status or touches a place that does look |

The rules about messages, saving and entities know the idioms of .NET (MassTransit, MediatR, EF Core). The ones about removed code, signatures and routes also work for other languages.
On the map the findings are a layer of their own: **View → Notes and rules on the map**.

## What they cannot see

- **Optional parameters.** `signature-callers-stale` counts all parameters. After `total(amount)` becomes `total(amount, tax=1)`, the old call `total(10)` still works and is reported all the same.
- Another repository. A message handled by a different service looks like one that nobody handles.
- What is put together while the program runs: registration by scanning an assembly, routes made of variables, reflection.
- Whether the business rule is right. This is what `/review-changes` is for: an agent goes through the pack, confirms or rejects each finding in the code, and looks for what the rules do not know.

## The measurement

The question behind it: does an agent find more real problems when it gets the exact architecture and the
blast radius of a change, instead of the diff alone? This is context for an agent, not training a model.

### Seeded mistakes

Each one is a clean change with one mistake added, in the style of the demo shop (generic names only). The list is in `archlens/tools/eval/seeded.py`:

| id | the mistake | the rule that has to find it | tested |
| --- | --- | --- | --- |
| unregistered-consumer | add a consumer and omit `AddConsumer<T>` | `consumer-not-registered` | not yet |
| publish-before-save | publish, then `SaveChanges` | `publish-before-save` | yes |
| missing-auth | new endpoint without the sibling admin check | `endpoint-missing-auth` | yes |
| route-one-side | rename the frontend route only | `frontend-unknown-route` | yes |
| enum-unhandled | add an enum value and leave the switch unchanged | `enum-unhandled` | yes |
| status-unguarded | set a status without checking the current one | `status-without-guard` | yes |

### Results of the rules

`archlens/tests/test_rules.py` has nine tests, one for each function in `rules.py`. Each makes a change that has to be found and one that must stay quiet, and all of them pass:

```powershell
cd archlens
.venv\Scripts\python tools\eval\run_rules_eval.py
```

Nine of the 13 findings are covered this way. `consumer-not-registered`, `consumer-never-published`, `registered-not-consumer` and `removed-route-still-called` have no test of their own yet.

These are small cases written together with the rules. They show that a rule does what it says, not how often it is right in a big application.

### With an agent: not measured yet

The plan is the same agent and model with three contexts:

1. the diff only;
2. the diff and `archlens review` (blast radius, siblings, findings);
3. the diff and the tools of `archlens mcp`.

For each: recall (mistakes found of those seeded), precision (real problems of those reported), tokens and time. This needs a chosen model and a kept transcript of each run. Until then nothing here says that an agent
does better with the map.

Past pull requests of private applications are for local use only and are not in this repository.
