# Tasks

Apply this change only after #1636 merges; then update the branch from `main`. Write each test first and show the failing run. A task with real processes or a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Report each finding outside the task and do not correct it.

## Task 1: The stop signal of the check

Read: design.md D8, "Interfaces", "Rules of the tests"; spec `wishem/workbench/construct-manager` "A check of the product scripts can be stopped"

Files: `construct-manager`: `src/launchers.ts` (`CheckProductScriptsOptions.signal`), `src/check-product-scripts.test.ts`, `README.md` (the option `signal`); `.changeset/1637-01-construct-manager-check-signal.md`
Interfaces: produces `CheckProductScriptsOptions.signal` (Task 2 consumes it).

- [ ] 1.1 Write the tests first in `check-product-scripts.test.ts`: a folder with a script that loops at load and a signal that aborts after 200 ms gives `{ ok: false, reason: 'load', message: 'The check was stopped.' }` in less than 2 s, and the child pid is gone (`process.kill(pid, 0)` throws); a signal that aborted before the call gives the same result and forks no child (count the `wishem: check:` lines or spy on the result time); a check with a signal that does not abort gives the result of today. Show the failing run, then write the code.
- [ ] 1.2 Run the new tests five times (3 plain, 2 with `under-load.mjs`) and give the result lines.
- [ ] 1.3 Update the README. Add the changeset (minor of `@thrashplay/wishem-construct-manager`). Run build, typecheck, lint, and test of `@thrashplay/wishem-construct-manager` with `heavy.mjs`.

## Task 2: The source of the script load problems

Read: design.md D1, D2, D3, D4, D5, D6, D8, "Interfaces", "Failure modes", "Examples", "Rules of the tests"; spec `wishem/workbench/script-problems`

Files: `workbench-app`: `scripts/script-problems.ts` (new), `src/script-problems.test.ts` (new, unit tests of `relativeText` and `scriptProblemRows`), `src/script-problems.watch.test.ts` (new, the source with a real folder and the watch), `README.md` (a new section "The problems of the product scripts"); `.changeset/1637-02-workbench-app-script-problems.md`
Interfaces: consumes `checkProductScripts` and `signal` of Task 1, `ProblemList`, `ProductProblem`, and `ProblemThing` of #1636, and `watchScripts` of `@thrashplay/wishem-scripts/node`. Produces `startScriptProblems`, `scriptProblemRows`, `relativeText`, and `SCRIPTS_PROBLEMS_KEY` (Task 3 consumes them).

- [ ] 2.1 Write `src/script-problems.test.ts` first: `relativeText` (a `file://` URL in the folder; a `?load=` query; a path in the folder; its real path when the folder is a symbolic link; a path in the parent folder gives `../node_modules/png/package.json`; another absolute path gives its last name; a Windows path `C:\x\y.ts`; a text with no path does not change); `scriptProblemRows` for each row of the table of D3 and each message form of the loader (`<s>.script.json: the text is not valid JSON`, `<s>.script.json: the script has no code file <s>.ts`, `<s>.ts: the code file cannot be loaded: ...`, `<s>.ts: the default export is not an object of handlers`, the message of two sidecars with one component type, `<folder>: the folder of the scripts cannot be read: ...`, `The check did not end in 5 seconds.`); the thing of D4 with a label, with no label (the short ID), with no sidecar, and for a helper file. Each row has no text that holds the temporary folder. Show the failing run, then write the code.
- [ ] 2.2 Write `src/script-problems.watch.test.ts` first, with a real temporary folder and a held `check` (the option `check` gives a promise that the test resolves): `first` is the result of the first check; `attach` sets the rows of the last result; a save starts one check; two saves during a held check start exactly one more check after it; a check that passes sets `[]`; `close()` aborts the held check (its `signal` aborted), and no `set` comes after it; the child lines go to `onLine`. Then one test with the real `checkProductScripts` and a copy of `sample-product/scripts`: a syntax error saved into `Count.ts` gives the row in 5 s, and the repair removes it. Show the failing run, then write the code.
- [ ] 2.3 Run `src/script-problems.watch.test.ts` five times (3 plain, 2 with `under-load.mjs`) and give the result lines.
- [ ] 2.4 Update the README of `workbench-app`. Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` (the two new files) with `heavy.mjs`.

## Task 3: The start continues with the problem

Read: design.md D1, D6, D7, D8, "Examples", "Rules of the tests", "Step 1: a start with a syntax error", "Step 2: a start with a check that does not end", "Step 4: `wishem workbench`, `wishem start`, and `wishem build`"; spec `wishem/workbench/start` "A failed check of the product scripts does not stop the start", "The option --product-scripts names the scripts of the product", "The start script checks the product scripts in a child process"; spec `wishem/workbench/script-problems` "The stop ends the check"

Files: `workbench-app`: `scripts/start.ts` (`checkScripts` returns and prints the second line; `startScriptProblems` before the check, `attach` after the construct starts with `labelOf` from the part `product`, `close()` at the stop and at each failure of the start after it), `src/start.script-problems.guide.test.ts` (new, step 1), `src/start.child.guide.test.ts` (step 12: the first part, step 2 of the test guide), `src/start.test.ts` (the tests "...not correct..." at the lines of `One.script.json`/`Two.script.json` and of `Thing.script.json`: the start continues, the lines, the row), `README.md` (the start with a script that cannot be loaded); `workbench-archive`: `tests/packages.guide.test.ts` (step 4: the workbench starts and the part `scripts` holds the row of `Cross.ts`; stop it at the end of the step), `README.md` when it says that the start stops; `nodejs/wishem/docs/designer-guide.md` (a script that cannot be loaded: the workbench starts, the panel shows it, repair and save); `.changeset/1637-03-workbench-app-start.md`
Interfaces: consumes `startScriptProblems`, `SCRIPTS_PROBLEMS_KEY`, and `Construct.problems` (#1636).

- [ ] 3.1 Change the tests of `src/start.test.ts` first: `startWorkbench` with two sidecars of one component type resolves, the log has the line of the problem then `wishem: the workbench starts with this problem; the problems panel shows it`, and the part `problems` of the hub holds the row under `scripts`; the spawned start with `Thing.script.json` prints `wishem: workbench at`. Keep the tests of `--product-scripts` with no `--product`, of a missing folder, and of the workbench scripts (`start.scripts.test.ts`) with no change. Show the failing run, then change `start.ts`.
- [ ] 3.2 Write `src/start.script-problems.guide.test.ts` first with steps 1 to 9 of "Step 1" of the test guide (a child process, a link client that reads the part, each file restored in `finally`, the process group killed at the end, and a check that no check child stays). Step 9 holds the check with a script that loops at load and sends SIGINT while the check runs. Show the failing run, then complete the code.
- [ ] 3.3 Change step 12 of `src/start.child.guide.test.ts` for "Step 2" of the test guide: the start continues, `wishem: workbench at` follows, the row is in the part, and the test stops the command. Change step 4 of `workbench-archive/tests/packages.guide.test.ts` for "Step 4". Run `src/start.script-problems.guide.test.ts` and step 12 five times (3 plain, 2 with `under-load.mjs`) and give the result lines. Run step 4 of `packages.guide.test.ts` once.
- [ ] 3.4 Run the tests of `@thrashplay/wishem-command` of "Step 4" with no change to that package, and give the result lines.
- [ ] 3.5 Update the READMEs and the designer guide. Add the changeset (minor of `@thrashplay/wishem-workbench-app`, patch of `@thrashplay/wishem`). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` and typecheck and lint of `@thrashplay/wishem` with `heavy.mjs`.

## Task 4: The panel in the browser and the guide of the milestone

Read: design.md D6, D7, "UI", "Rules of the tests", "Step 3: the panel in the browser"; spec `wishem/workbench/script-problems` "One row for one fault while the product runs", "A change of a file starts a check"

Files: `workbench-app`: `tests/script-problems.guide.spec.ts` (new), `playwright.config.ts` (the project `script-problems`, `baseURL` `e2eUrl('run')`, as the project `reload-faults`), `README.md` (the project); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (a new section "A script that cannot be loaded", after the sections of #1636 and apart from a section of #1638: the start with `pnpm --filter @thrashplay/wishem-workbench-app start --product <copy of sample-product/model> --product-scripts <copy of sample-product/scripts>` and a syntax error in `Count.ts`, then the steps of "Step 3" as actions with their results); `.changeset/1637-04-workbench-app-script-problems-guide.md`
Interfaces: consumes the source of Task 2 and the start of Task 3, through the server `run`.

- [ ] 4.1 Write `tests/script-problems.guide.spec.ts` with steps 1 to 5 of "Step 3" of the test guide. Use `reset` and the paths of `tests/reload-support.ts`; restore `Count.ts` at the end of each test, also on a failure. Run it once on the code of Task 3 with the call of `attach` removed, show the failing run, and restore it.
- [ ] 4.2 Run the project `script-problems` five times (3 plain, 2 with `under-load.mjs`) and give the result lines. Run the projects `reload-faults` and `run` once, because they use the same server and folder.
- [ ] 4.3 Write the section of the guide of the milestone. Do each step of it on the branch, and write the real result after each step. Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run lint of `@thrashplay/wishem-workbench-app` and test of `@thrashplay/wishem-docs-check` with `heavy.mjs`.

## Workflow follow-up

- The final review runs build, typecheck, and test with the filter `...<package>` for each changed package, `test:ui` of `workbench-app` (the projects `script-problems`, `reload-faults`, `run`, and `problems`) and of `@thrashplay/wishem`, and the steps of the test guide.
- Before the merge, update the branch from `main`. When #1638 merged first, keep both sections of the guide of the milestone.
- Archive the change, then finish the branch with `superpowers:finishing-a-development-branch`.
