# Tasks

## Task 1: The pin record and the check

Read: D2, D5, D6, D8, "Interfaces", spec wishem/asset-trial/trial-pin requirements "Check a pin", "The faults of a check"

Files: `nodejs/wishem/trial-game/src/trial-pin.ts`, `nodejs/wishem/trial-game/src/trial-pin.check.test.ts`, `nodejs/wishem/trial-game/src/index.ts`, `.changeset/`

Interfaces: produces `TrialPin`, `CommandResult`, `Runner`, `TrialPinError`, `TrialPinReason`, `PinCheck`, `checkPin`, and an internal `defaultRunner` (`spawn`, no shell, the abort signal) that Task 2 uses.

- [ ] 1.1 Write `src/trial-pin.check.test.ts` (D8): a temporary git repository with one commit and an annotated tag; a pin folder with a fake archive file, `trial-pin.json` (D5), and a fake install (`node_modules/@thrashplay/wishem/package.json` and `bin/wishem.js` that prints the usage with `wishem actions` on stderr and exits 2). Cases: each check passes (exit result `ok` and the sha256 of the record file); no record; a record that is not a pin record; a changed archive byte; a different installed version; a version that does not name the commit; a missing tag; a tag on another commit; a bin with no `wishem actions`; two faults at one time give two lines. Each test removes its folders in `afterEach`. Run it and verify that it fails because `checkPin` does not exist.
- [ ] 1.2 Write the types, `TrialPinError`, `defaultRunner`, and `checkPin` in `src/trial-pin.ts` as in D6. Export them from `src/index.ts`. Verify that the test passes.
- [ ] 1.3 The test runs real `git` and `node` processes: run the file 5 times, 3 plain and 2 with `under-load.mjs` (`node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs pnpm --filter @thrashplay/wishem-trial-game exec vitest run src/trial-pin.check.test.ts`). Each run passes. After the runs, verify that no `trial-pin-` folder stays in the temporary folder of the system.
- [ ] 1.4 Add a changeset: `@thrashplay/wishem-trial-game` minor, "Add the script `trial-pin`, which pins an asset designer trial to one commit." (as in "Package Impact").

## Task 2: The pin

Read: D2, D3, D4, D7, D8, "Interfaces", "Failure Modes", spec wishem/asset-trial/trial-pin requirements "Pin a trial to one commit", "The commit and the version of a pin", "The arguments of a pin", "The build of a pin goes through the heavy slots", "A pin leaves no temporary state"

Files: `nodejs/wishem/trial-game/src/trial-pin.ts`, `nodejs/wishem/trial-game/src/trial-pin.pin.test.ts`

Interfaces: consumes `TrialPin`, `Runner`, `TrialPinError`, `defaultRunner`, and `checkPin` of Task 1; produces `PinOptions` and `pinTrial`.

- [ ] 2.1 Write `src/trial-pin.pin.test.ts` (D8): a temporary repository with a bare `origin` that has `main`; a runner that runs `git` for real and fakes `pnpm install`, the `--dry=json` output (three packages with dependencies), each `node <heavy>` call (records the order, and can return 75, 124, or 1), the archive step (writes a file into the `--out` folder), and `npm install` (writes the fake install of Task 1). Cases: a pin with no `--commit` uses `origin/main` and `checkPin` of the result passes; `--commit` of an older commit; the build order follows the dependencies; one 75 then 0 goes on; 40 times 75 stops with reason `build`; 124 stops; a bad trial name, a relative folder, and a folder that is not empty stop before any runner call; a tag on another commit stops before any build; a tag on the same commit is kept; a failed install gives reason `install`, no tag, no folder, no staging folder, and no worktree in `git worktree list`; an abort during a heavy call cleans up the same way. Each test removes its folders and worktrees in `afterEach`, also on a failure. Run it and verify that it fails because `pinTrial` does not exist.
- [ ] 2.2 Write `pinTrial` as in D3, D4, and D7. Verify that the test passes and that Task 1 tests still pass.
- [ ] 2.3 Run the file 5 times, 3 plain and 2 with `under-load.mjs` (the command form of 1.3 with `src/trial-pin.pin.test.ts`). Each run passes. After the runs, verify that no `wishem-trial-pin-` folder stays in the temporary folder of the system and that `git worktree list` of the repository has no entry of a test.

## Task 3: The command and the guide

Read: D1, D7, "Examples", "The test guide", spec wishem/asset-trial/trial-pin requirements "The arguments of a pin", "Check a pin", "The faults of a check"

Files: `nodejs/wishem/trial-game/scripts/trial-pin.ts`, `nodejs/wishem/trial-game/src/trial-pin.cli.test.ts`, `nodejs/wishem/trial-game/package.json` (the script `trial-pin`), `nodejs/wishem/trial-game/README.md` (new section "Pin a trial" before "Start a trial run", and step 2 of "Start a trial run")

Interfaces: consumes `pinTrial`, `checkPin`, and `TrialPinError` of Tasks 1 and 2.

- [ ] 3.1 Write `src/trial-pin.cli.test.ts`. It runs `node scripts/trial-pin.ts` as a child process: no argument and an unknown command give the usage and exit 2; `pin Trial-1 --out <absolute>` and `pin t --out relative` give exit 2; `check` of a folder with no record gives the line of the spec and exit 1; `check` of the fake pin of Task 1 gives `trial-pin: ok ...` and exit 0. Each test removes its folders in `afterEach`. Run it and verify that it fails.
- [ ] 3.2 Write `scripts/trial-pin.ts` (D1): `parseArgs`, the repository root from `git rev-parse --show-toplevel`, `pinTrial` with an `AbortController` that `SIGINT` and `SIGTERM` abort (exit 130 or 143 after the cleanup, D7), and `checkPin`. Add `"trial-pin": "node scripts/trial-pin.ts"` to `package.json`. Verify that the test passes.
- [ ] 3.3 Run the file 5 times, 3 plain and 2 with `under-load.mjs` (the command form of 1.3 with `src/trial-pin.cli.test.ts`). Each run passes, and no temporary folder of the test stays.
- [ ] 3.4 Write the section "Pin a trial" of `README.md`: the two commands, the output lines of "Examples", the fields of `trial-pin.json`, the tag and that the lead pushes it (`git push origin wishem/trial/<trial>`), that each run of one trial uses the same pin folder, and that the art judge and the run report record the `commit` of `trial-pin.json`. Change step 2 of "Start a trial run": start `<pin>/node_modules/.bin/wishem workbench <copy>` after `trial-pin check <pin>` passes. Run Prettier on the file.
- [ ] 3.5 Run steps 1 to 5 of "The test guide" one time with a real pin. Write each output line in the task report. Verify that the README shows the real output form.
- [ ] 3.6 Run the lint, the type check, and all tests of `@thrashplay/wishem-trial-game` through `heavy.mjs`. Verify that each passes.
