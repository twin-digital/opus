# Tasks

## Task 1: The pin module of the art judge

Read: D1, "Interfaces", "Failure Modes", spec wishem/asset-trial/art-judge requirements "The result records the pin of a trial run", "A pin that does not agree gives no result"

Files: `nodejs/wishem/art-judge/src/pin.ts`, `nodejs/wishem/art-judge/src/pin.test.ts`, `nodejs/wishem/art-judge/src/index.ts`, `nodejs/wishem/art-judge/package.json`, `pnpm-lock.yaml`, `nodejs/wishem/docs/architecture/packages-light.svg`, `nodejs/wishem/docs/architecture/packages-dark.svg`, `.changeset/`

Interfaces: consumes `checkPin`, `Runner` (`@thrashplay/wishem-trial-game/trial-pin`) and `createPinFixture` (`@thrashplay/wishem-trial-game/trial-pin.fixture`, tests only); produces `readPin`, `PinError`, `ResultPin`.

- [x] 1.1 Add `"@thrashplay/wishem-trial-game": "workspace:*"` to `dependencies` of `art-judge/package.json`, and run `pnpm install`. Verify that `pnpm-lock.yaml` has the new entry and no other change.
- [x] 1.2 Write `src/pin.test.ts` with `createPinFixture`: a pin that agrees gives the `ResultPin` (`sha256` is the sha256 of `trial-pin.json` and equals `pinSha256` of `checkPin`); a relative folder resolves against `cwd`; a changed archive byte gives `PinError` with the line `has sha256`; a deleted tag gives the line `tag <tag> does not exist`; two faults give two lines in order; a `cwd` that is not in a repository gives the one line of D1 step 2. Each test removes its fixture in `afterEach`, also on a failure. Each test has a timeout of 30 s (a real `git` call has a limit of 10 s). Run it and verify that it fails because `readPin` does not exist.
- [x] 1.3 Write `src/pin.ts` (D1) and export `readPin`, `PinError`, and `ResultPin` from `src/index.ts`. Verify that the test passes. Break step 4 of D1 on purpose (return the pin when `ok` is `false`), show that a test fails, and restore the code; the task report gives the failing run.
- [x] 1.4 Run the file 5 times, 3 plain and 2 under load (`node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs pnpm --filter @thrashplay/wishem-art-judge exec vitest run src/pin.test.ts`). Each run passes, and no folder of the test stays in the temporary folder of the system.
- [x] 1.5 Run `node nodejs/wishem/docs/architecture/render.mjs`, then `node nodejs/wishem/docs/architecture/render.mjs --check` (exit 0). The package view has the arrow from `art-judge` to `trial-game`. When the script fails on the new arrow, stop and report it.
- [x] 1.6 Add a changeset: `@thrashplay/wishem-art-judge` minor, "Record the pin of a trial run in the result of the art judge.".

## Task 2: The option `--pin` and the key `pin`

Read: D2, D3, D4, "Interfaces", "Examples", "The test guide", spec wishem/asset-trial/art-judge requirements "The result records the pin of a trial run", "A pin that does not agree gives no result"

Files: `nodejs/wishem/art-judge/src/cli.ts`, `nodejs/wishem/art-judge/src/result.ts`, `nodejs/wishem/art-judge/src/result.test.ts`, `nodejs/wishem/art-judge/src/cli.pin.test.ts`, `nodejs/wishem/art-judge/src/cli.test.ts` (the result type at line 257 gets `pin`), `nodejs/wishem/art-judge/README.md`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/CLAUDE.md`

Interfaces: consumes `readPin`, `PinError`, `ResultPin` (Task 1); produces `JudgeResult.pin` and the `buildResult` argument `pin`.

- [x] 2.1 Write the tests. `result.test.ts`: `buildResult` with no `pin` gives `pin: null`; with a pin it gives the pin; `pin` is the third key. New `src/cli.pin.test.ts` runs the built bin as a child process with `cwd` set to the repository of `createPinFixture`, on a fresh copy of the trial game: `measure --pin` gives exit 0, the line `pin <trial> <commit> <sha256>` between the summary and `wrote`, and `pin` in `result.json`; the judge version is the same as in a run with no `--pin`; a changed archive byte gives exit 1, the fault line, the last line of D2, and no `result.json` and no `sheet.png`; `judge --pin` with a refused pin and `WISHEM_ART_JUDGE_CLAUDE` set to a program that writes a marker file gives exit 1, the stderr line with `has sha256`, no `result.json`, and the marker file does not exist. Margin rule: one bin run with `--pin` is expected below 2 s; each wait on the child has a limit of 24 s and each test a timeout of 30 s (the `STEP_7` set of `cli.test.ts`); `createPinFixture` and the fresh copy run in the test with the same 30 s timeout. `afterEach` kills the process group of each child that is still alive, then calls `cleanup()` of the fixture and removes the copy and each out folder, also on a failure. Also: a `cwd` that is a new temporary folder outside any repository gives exit 1, the line of D1 step 2, and no `result.json`. Run them and verify that they fail.
- [x] 2.2 Change `result.ts` (D3) and `cli.ts` (D2, D4): the option, the usage lines of `measure` and `judge` with `[--pin <dir>]`, the call before `readManifest`, the catch of `PinError`, the output line. Update `result.test.ts` and `cli.test.ts` for `pin: null` (no other test file of `art-judge` compares a full result). Verify that the tests of `@thrashplay/wishem-art-judge` pass. Move the `readPin` call after `writeOutput` on purpose, show that the "no `result.json`" test fails, and restore the code; the task report gives the failing run.
- [x] 2.3 Run `src/cli.pin.test.ts` 5 times, 3 plain and 2 under load (the command of 1.4 with this file). Each run passes, and no folder of the test stays.
- [x] 2.4 In `art-judge/README.md`: add `[--pin <dir>]` to the usage lines of "Measure a set" and "Judge a set"; in "The files", add the key `pin` (null with no `--pin`); add the section "### The pin of a trial run" under "Judge a set" with the text of D2 to D4, the example of "Examples", the rule to run the judge from the root of the same repository as `trial-pin check`, and the rule that the judge needs the local tag (`git fetch origin --tags` on another clone). Run Prettier on the file.
- [x] 2.5 In `nodejs/wishem/docs/architecture/README.md`, in the row `art-judge`, append "With `--pin`, it records the pin of a trial run (the `checkPin` of `trial-game`) in its result.". In `nodejs/wishem/CLAUDE.md`, in the bullet `art-judge`, replace "and has the PNG and OKLab helpers" with "records the pin of a trial run with `--pin` (`readPin`, over `checkPin` of `trial-game`), and has the PNG and OKLab helpers". Run Prettier on both files.
- [x] 2.6 Do steps 1 to 4 and 6 of "The test guide". Write each output line in the task report.
- [x] 2.7 Run the lint, the type check, and the tests of `@thrashplay/wishem-art-judge` and the tests of `@thrashplay/wishem-docs-check` through `heavy.mjs`.

## Task 3: The run report template

Read: D5, spec wishem/asset-trial/trial-pin requirements "The run report records the pin"

Files: `nodejs/wishem/trial-game/README.md`, `.changeset/`

- [x] 3.1 Add the section "The run report" after "Start a trial run" (D5): the template, and the rule to copy each pin value from the line of `trial-pin check`. Run Prettier on the file. Verify that the four pin fields and the tag rule are in the section, and that the section gives the exact command `pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin check <pin>`. In step 5 of "Start a trial run", add "and the pin folder (`--pin <pin>`)" so the result holds the pin.
- [x] 3.2 Add a changeset: `@thrashplay/wishem-trial-game` patch, "Add the run report template with the pin fields to the guide of the trial game.".
- [x] 3.3 Run the tests of `@thrashplay/wishem-docs-check` through `heavy.mjs`.
