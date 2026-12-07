# Ledger of #1264

Resume point of the sublead. Branch `1264-task-chains`. Base: merge of `origin/main` (95a77023) at 67a8de4b.

| Task | Status  | Head               | Notes                                                       |
| ---- | ------- | ------------------ | ----------------------------------------------------------- |
| 1    | done    | 7bdb266f           | T1-M1 rejected (equivalent mutant)                          |
| 2    | done    | e6e0aeb8, 3c2bc8a3 | T2-I1 fixed per R12                                         |
| 3    | done    | e3c0643e           | T3-I2, I3, I4 escalated to the lead; the sublead stops here |
| 4    | pending |                    |                                                             |

- R12 (lead): under `refuse`, a bad reference in a handler that a `tasks/result` input runs fails the task (no write, entry `failed`, no fault). Fixed in Task 2.
