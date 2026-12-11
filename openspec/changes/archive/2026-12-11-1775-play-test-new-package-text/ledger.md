# Ledger

Plan of #1775. Base: `origin/main` at `281e35ffa`.

## Decisions of the planner

- Ruling: one change with 2 tasks. Task 1 (the loader option) changes no behavior that a person sees without Task 2.
- Ruling: the texts of a play-test and of the check are the texts of D2. Cost if wrong: two texts in two packages.
- Ruling: the option is `productProcess` with the default `'play'` (D1). The check of the product scripts is in the scope: the issue asks for the text of `play` only in a process that restarts, and the check never restarts.
- Ruling: `inProcessLauncher` does not change (D4). It loads in the test process with no `--permission`, so the text of a new package never occurs there.
- Ruling: #1832 and #1877 (open Bugs on a new package in `launchers.ts`) are not changed by this change. No conflict: this change does not touch `launchers.ts`.

## Apply

- Task 1: done. Review T1-review.txt (I1 fixed, M1 rejected). Typecheck, lint, test of scripts pass. UI tests: not run: UI run.
- Task 2: done. Review T2-review.txt (I1 fixed by rename, M1 rejected). Build, typecheck, lint, test of construct-manager pass. UI tests: not run: UI run. Node.js 24: not run: not installed.
