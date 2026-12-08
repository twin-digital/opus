# Ledger

Sublead apply1. Branch 1358-tasks-guide. Merge of origin/main at 36ce2505 (no conflicts). Node.js 26.13.1; Node.js 24 not run: not installed.

## Merge facts (plan facts that the merge makes false)

- `tasks.md` of the guide already has the #1272 text: "How a task reads a secret", "The secret guard", and an example that declares `fake-image`.
- Main spec `wishem/agent/guide` has two requirements that the delta does not modify: "The topic tasks says how a task reads a secret" and "The topic tasks gives the secret guard and its limits".
- Delta scenario "The topic says where the call runs" now holds the facts of main too.

## Rulings

- Ruling: the two main requirements stay true. Task 1 keeps the text `context.secrets['fake-image']`, the #1356 facts, and the Node.js network facts of the topic; only the `ts` example changes to `pixellab` — "follow main" — a later spec change removes the second secret name.

## Tasks

- T1: done (commit 46b2f31a, review: spec pass, 0 findings). The example uses `satisfies Script<Props, 'generate', Record<string, never>, 'pixellab'>` (D2 fallback: `guide-examples.test.ts` has no generated file). Task 3 compares with the block of the topic, not the D2 listing.
- T2: done (commits 9cdf9cc8, 852154a8; review 3 Minor, all fixed; re-review clean). The topic follows main where D3 differs: out of date also ends when the recorded values return. Two changesets (status, chain).
- T3: done (commits 86f5528d, 605ab3f9; review 3 Minor, 2 fixed, 1 deferred; re-review clean). The `image` field has `accept: ["image/png"]`. The view draws `<img alt="picture">` of 64 by 64. The test passed 5 of 5 runs.
- Seen (not of this change): `turbo run lint test` of `workbench-app` can fail in the format check when a test removes `.e2e-code-guide/run-*` at the same time; it passed with `--concurrency=1`.
