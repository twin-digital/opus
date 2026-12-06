# Ledger

Sublead apply 1. Branch `1275-project-views`. Merge of `origin/main` (#950): ef77b6b3, no conflict.

| Task | State                                            | Head        | Notes                                                                                                                                                                      |
| ---- | ------------------------------------------------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | implemented, reviewed, fixed; RE-REVIEW NOT DONE | see git log | review: 0C 2I 2M, all fixed (tests only, no production code). Re-review of the fix not run: disk in /tmp stayed under 10 GB for 10 checks. Reports in .superpowers/1-*.txt |
| 2    | open                                             |             |                                                                                                                                                                            |
| 3    | open                                             |             |                                                                                                                                                                            |
| 4    | open                                             |             |                                                                                                                                                                            |
| 5    | open                                             |             |                                                                                                                                                                            |

Plan facts changed by the merge of #950: the start prints the extra line `wishem: secret store at <path>` before the workbench line; the Playwright config has 28 projects (plan: 27); line numbers moved in `docs/architecture/README.md` (207, 213, 414 for 202, 208, 395). Deviations of Task 1: the shared list factory also reloads on a product sidecar change; the workbench views line follows the scripts line; `start.test.ts` passes `src/views/` explicitly for the no-fs-list check.
