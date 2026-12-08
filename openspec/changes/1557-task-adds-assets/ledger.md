# Ledger

Sublead apply1. Branch 1557-task-adds-assets, plan reviewed, `main` merged at bc2e3c962 (has #1418).

## Pre-flight

- T1 produces the types that T2, T3, and T4 consume. T2 needs T1; T3 needs T1 and #1418 (merged); T4 needs T1 and T2. No conflict between tasks found.

## Tasks

- T1: implementer dispatched at base bc2e3c962 (report .superpowers/1-implementer.txt).
- T1: complete (commits 2bc4dab57..3cc23f783; review 0 C, 1 I, 1 M, both fixed by a text-only fix, no re-review).
- Ruling: box 1.3 stays unchecked until T2, which adds `newId` to `update/src/run-task.ts` — the 1.3 verify command fails only there — costs one box if wrong. T2 also adds `newId` to the context-keys test of `update`.
- T2: implementer dispatched at base 84f132478 (report .superpowers/2-implementer.txt).
- T2: complete (commits 5ce796ce5..7240cea55; review 0 C, 0 I, 4 M; M2-M4 fixed text-only, M1 deferred, needs a follow-up issue). Box 1.3 is checked.
- Ruling: a non-boolean `product` or `enabled` gets the item text of an asset or the component text of a component — D5, the reviewer agrees — one message text if wrong.
- T3: implementer dispatched at base 61b6730e9 (report .superpowers/3-implementer.txt).
- T3: complete (fix b562b9867, re-review approved with 0 findings). First pass: implemented and reviewed (commits b892cbf75..8a3efe64; review 0 C, 1 I, 3 M; M2 fixed text-only, M3 deferred). Rulings R1 and R2 settle T3-I1 and T3-M1.
- Follow-up issues to make: T2-M1, T3-M3.
- Next: T4 (needs only T1 and T2), not started.
- Sublead apply2: Task 4 only.
- T4: implementer dispatched at base 99aab6101 (report .superpowers/4-implementer.txt).
- T4: complete (commits e94fec1d9..9d6a59341; review 0 C, 1 I, 4 M; I1 and M4 fixed text-only, no re-review; M1-M3 deferred).
- Follow-up issues to make: T4-M1, T4-M2, T4-M3 (also T2-M1, T3-M3).
- Next: ruling on T3-I1 and T3-M1. Then the gate runner (main has #1585, not merged into the branch).
- Ruling: R1 (T3-I1): the check also reads the inferred return type of each function in the object literal of the variable of the default export, so an annotated pure handler gets the problem. The topic `script-api` teaches that form.
- Ruling: R2 (T3-M1): the spec and D8 give the problem only when the code has no TypeScript error. The check order stays, because the check refuses the code in each case.
- Ruling: R3: the requirement of the check names only the forms that the check reads. The update subsystem refuses the result of the other forms at run time. Follow-up issue #1590.
