# Ledger of #1264

Resume point of the sublead. Branch `1264-task-chains`. Base: merge of `origin/main` (95a77023) at 67a8de4b.

| Task | Status  | Head               | Notes                                                             |
| ---- | ------- | ------------------ | ----------------------------------------------------------------- |
| 1    | done    | 7bdb266f           | T1-M1 rejected (equivalent mutant)                                |
| 2    | done    | e6e0aeb8, 3c2bc8a3 | T2-I1 fixed per R12                                               |
| 3    | done    | see push           | T3-I2 fixed per R13, T3-I3 per R14, T3-I4 per R15, T3-I5 text fix |
| 4    | pending |                    |                                                                   |

- R12 (lead): under `refuse`, a bad reference in a handler that a `tasks/result` input runs fails the task (no write, entry `failed`, no fault). Fixed in Task 2.
- R13 (lead): no task starts while a fault is held at the end of the input of a `tasks/result`. Fixed in Task 3.
- R14 (lead): `UpdatePart.taskResult` has no `target` field. A new entry of a target with no entry has `entity` and `script` empty text (no real flow reaches it). Fixed in Task 3.
- R15 (lead): the rewind scenario of the pending mark describes a rewind to the input of the pending mark. Fixed in Task 3.
