# Ledger of change 955

Resume point of the task loop. Base head of the apply: dd349b15. Branch: 955-asset-list-field.

| Task | State                       | Head     | Review                                                | Notes                                                                            |
| ---- | --------------------------- | -------- | ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1    | done                        | 677e3608 | 0 C, 0 I, 3 M (deferred)                              | core 959 tests, docs-check 42, Node 26 only (no processes)                       |
| 2    | done                        | (fix)    | 0 C, 2 I fixed, 1 M                                   | fix round per A2, A3; re-review 0 findings; Node 26 only                         |
| 3    | done                        | (ship)   | 0 C, 2 I fixed, 2 M fixed                             | agent 1146 tests, Node 24 and 26                                                 |
| 4    | done                        | (ship)   | 0 C, 3 I fixed, 3 M fixed, 3 M deferred               | workbench-app 1753 tests Node 24+26, e2e asset-list Node 24+26, port 4202        |
| 5    | fix done, re-review pending | (ship)   | 0 C, 1 I and 3 M fixed, re-review not run (resources) | start.workbench-assets.guide.test.ts 6 tests pass, Node 26; no source fault (R8) |

## Rulings

- A1 (lead): the e2e mode `--asset-list` uses port 4202, not 4201. Reason: #1239 (`--stage-fit`) takes 4201. Checked on 2026-12-05: 4202 is free on `origin/main`, `origin/1232-stage-fit`, and `origin/969-package-inputs`. Task 4 changes the plan text (design and tasks) from 4201 to 4202 and checks the ports again before it starts.
- A2 (lead, T2-I2): the code is right. A removed owner gives remove-entity, then remove-asset, no clear-field. Spec scenario changed. Done.
- A3 (lead, T2-I1): a test that fails without the asset-list branch of namedBy. Done (new test; 3 tests fail with the branch off).
- A4 (lead): T1-M1 to T1-M3 and T2-M1 are deferred to follow-up #1244. Done in triage.md.
