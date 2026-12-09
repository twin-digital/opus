# Tasks

Write each test first and show the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Report each finding outside the task and do not correct it.

## Task 1: The loader option playTest

Read: design.md D1, D2, D3, "Interfaces", "Rules of the tests"; spec `wishem/distribution/project-packages` requirement "A package that an install adds after the start of a script process does not load in it"

Files: `scripts`: `src/read-sources.ts`, `src/node.ts`, `src/read-sources.slots.child.ts`, `src/read-sources.slots.test.ts`, `README.md` (the table of the texts and the text of `loadScriptSet`); `.changeset/1775-01-scripts-play-test-text.md`
Interfaces: produces `ReadScriptSourcesOptions.playTest` and `loadScriptSet(folder, { playTest })` (Task 2 consumes them).

- [ ] 1.1 Write the tests of `read-sources.slots.test.ts` first: a product load with `playTest: true` and the slot of `noise` not granted gives the play-test text of D2; a workbench load with `playTest: true` keeps the workbench text; a product load with no option keeps the text of `play`. Show the failing run, then add the option and the text.
- [ ] 1.2 Add the option to `loadScriptSet` (D3). Verify with a test that `loadScriptSet(folder, { playTest: true })` passes the option (a slots test through `loadScriptSet`, or a unit test of the call).
- [ ] 1.3 Update the README of `scripts`: a row for a play-test in the table of the texts, and the option in the text of `readScriptSources` and `loadScriptSet`. Add the changeset (minor of `@thrashplay/wishem-scripts`). Run typecheck, lint, and test of `@thrashplay/wishem-scripts`.

## Task 2: A play-test launch sets the option

Read: design.md D2, D4, "Examples", "Rules of the tests"; spec `wishem/distribution/project-packages` requirement "A package that an install adds after the start of a script process does not load in it"

Files: `construct-manager`: `src/product-construct-process.ts`, `src/launchers.ts` (`inProcessLauncher` only), `src/script-packages.child.test.ts`; `.changeset/1775-02-construct-manager-play-test-text.md`
Interfaces: consumes `loadScriptSet(folder, { playTest })` of Task 1.

- [ ] 2.1 Write the test of `script-packages.child.test.ts` first (scenario "A product script and a new package in a play-test"), as "Rules of the tests" says: the fork of the product construct process with the options of the time before `addPackage(root, NOISE)` and the start message with `playTest: true` answers `failed` with the play-test text, and the message does not contain `Play starts again`. The same start with no `playTest` answers the text of `play`. Show the failing run (build `@thrashplay/wishem-construct-manager` first: the test forks `dist/product-construct-process.js`).
- [ ] 2.2 Set `playTest` in `onStart` before the load and pass it to `loadScriptSet` (D4). Pass the option in `inProcessLauncher`. Verify that the test of 2.1 passes and that the test "does not load in play a package that an install adds after the start" still gives the text of `play`.
- [ ] 2.3 Add the changeset (patch of `@thrashplay/wishem-construct-manager`). Run build, typecheck, lint, and test of `@thrashplay/wishem-construct-manager`.
