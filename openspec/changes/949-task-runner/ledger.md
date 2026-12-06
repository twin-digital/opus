# Ledger of 949-task-runner

Plan: `openspec/changes/949-task-runner/tasks.md`. Sublead 1 runs Tasks 1 to 3. Tasks 4 to 8 wait for #956.

## Setup

- 2026-12-05: branch head 18e18887. Merged `origin/main` bba93583 (no conflict) at 7026bfd7. Install and builds pass.

## Pre-flight

| Pair or task | Shared                                                          | Result                                                               |
| ------------ | --------------------------------------------------------------- | -------------------------------------------------------------------- |
| T1 to T2     | `isTask`, `taskOptions`                                         | T2 consumes the T1 exports. No conflict.                             |
| T2 to T3     | inputs, part `tasks`, `update/src/index.ts`, `update/README.md` | T3 adds to the files of T2. No conflict.                             |
| T1           | own files                                                       | Tests 1.1 match the code of 1.2 and 1.3.                             |
| T2           | own files                                                       | 2.4 touches `construct-manager` proxy; filter `...update` covers it. |
| T3           | own files                                                       | 3.3 needs a break run of the rewind check. Matches the brief.        |

## Tasks

- T1: base 7026bfd7. Implementer 1 stopped on an API limit before its report. WIP commit e0e02c80. Merged `origin/main` 188e9f77 at b160546e (no conflict). #1231 is archived; it changed the main spec `wishem/distribution/product-process`, which the Task 7 delta modifies. Implementer 2 continues from the WIP.
- Task 1: complete (commits 7026bfd7..f92e8591, review approved, T1-M1 deferred). Hook in `scripts-import-hook.ts`, registered from `read-sources.ts` (plan named `node.ts`; same effect).
