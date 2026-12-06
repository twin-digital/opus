# Ledger

Sublead apply 1. Branch `1275-project-views`. Merge of `origin/main` (#950): ef77b6b3, no conflict.

| Task | State              | Head    | Notes                                                                                      |
| ---- | ------------------ | ------- | ------------------------------------------------------------------------------------------ |
| 1    | done (re-reviewed) | see log | review 0C 2I 2M fixed; re-review 1M fixed (hook timeout). Reports in .superpowers/1-*.txt  |
| 2    | done               | see log | review 0C 0I 2M (1 fixed, 1 rejected as not reproducible). Reports in .superpowers/2-*.txt |
| 3    | open               |         |                                                                                            |
| 4    | open               |         |                                                                                            |
| 5    | open               |         |                                                                                            |

Plan facts changed by the merge of #950: the start prints the extra line `wishem: secret store at <path>` before the workbench line; the Playwright config has 28 projects (plan: 27); line numbers moved in `docs/architecture/README.md` (207, 213, 414 for 202, 208, 395). Deviations of Task 1: the shared list factory also reloads on a product sidecar change; the workbench views line follows the scripts line; `start.test.ts` passes `src/views/` explicitly for the no-fs-list check.
Sublead apply 2: Task 1 re-review done; main has no new commit.
Merge of origin/main (#1284: tmp guard, strict mode in workbench-app) at Task 3 start: no conflict. Tests of Task 1 fixed to remove their folders (the optimizer of the server writes after close). Flake seen once: start.scripts.child.test.ts SIGTERM test (tmp guard, 1 entry left on Node 26); passed on re-run.
