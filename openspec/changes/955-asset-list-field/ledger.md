# Ledger of change 955

Resume point of the task loop. Base head of the apply: dd349b15. Branch: 955-asset-list-field.

| Task | State | Head     | Review                   | Notes                                                      |
| ---- | ----- | -------- | ------------------------ | ---------------------------------------------------------- |
| 1    | done  | 677e3608 | 0 C, 0 I, 3 M (deferred) | core 959 tests, docs-check 42, Node 26 only (no processes) |
| 2    | todo  |          |                          |                                                            |
| 3    | todo  |          |                          |                                                            |
| 4    | todo  |          |                          |                                                            |
| 5    | todo  |          |                          |                                                            |

## Rulings

- A1 (lead): the e2e mode `--asset-list` uses port 4202, not 4201. Reason: #1239 (`--stage-fit`) takes 4201. Checked on 2026-12-05: 4202 is free on `origin/main`, `origin/1232-stage-fit`, and `origin/969-package-inputs`. Task 4 changes the plan text (design and tasks) from 4201 to 4202 and checks the ports again before it starts.
- A2 (open for the lead): T2-I2. The scenario "A removed asset and a removed owner of the list" must say remove-entity then remove-asset, with no clear-field. The code and its test already do this.
