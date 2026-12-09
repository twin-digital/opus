# Tasks

Write each test first and show the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Report each finding outside the task and do not correct it.

## Task 1: The loader option productProcess

Read: design.md D1, D2, D3, "Interfaces", "Rules of the tests"; spec `wishem/distribution/project-packages` requirement "A package that an install adds after the start of a script process does not load in it"

Files: `scripts`: `src/read-sources.ts`, `src/node.ts` (also the type export of `ProductProcess`), `src/read-sources.slots.child.ts`, `src/read-sources.slots.test.ts`, `README.md` (the table of the texts, and the text of `readScriptSources`, `loadScriptSet`, and `loadScripts`); `.changeset/1775-01-scripts-product-process-text.md`
Interfaces: produces `ProductProcess`, `ReadScriptSourcesOptions.productProcess`, `loadScriptSet(folder, { productProcess })`, and `loadScripts(folder, { productProcess })` (Task 2 consumes them).

- [ ] 1.1 Write the tests of `read-sources.slots.test.ts` first: a product load with `'play-test'` and the slot of `noise` not granted gives the play-test text of D2; a product load with `'check'` gives the check text of D2; a workbench load with `'play-test'` keeps the workbench text; a product load with no option keeps the text of `play`. Show the failing run, then add the option and the texts.
- [ ] 1.2 Add the option to `loadScriptSet` and `loadScripts` (D3). Verify with a test that each passes the option (a slots test through `loadScriptSet` and `loadScripts`, or a unit test of the call).
- [ ] 1.3 Update the README of `scripts`: a row for a play-test and a row for the check in the table of the texts, and the option in the text of `readScriptSources`, `loadScriptSet`, and `loadScripts`. Add the changeset (minor of `@thrashplay/wishem-scripts`). Run typecheck, lint, and test of `@thrashplay/wishem-scripts`. Run the new tests five times and report the five passes.

## Task 2: The play-test launch and the check set the option

Read: design.md D2, D4, "Examples", "The test guide", "Rules of the tests", "Package Impact"; spec `wishem/distribution/project-packages` requirement "A package that an install adds after the start of a script process does not load in it"

Files: `construct-manager`: `src/product-construct-process.ts`, `src/script-packages.child.test.ts`, `README.md` ("The play-test launch" and the text of `checkProductScripts`); `.changeset/1775-02-construct-manager-product-process-text.md`; `.changeset/1775-03-dependents.md`
Interfaces: consumes `loadScriptSet(folder, { productProcess })` and `loadScripts(folder, { productProcess })` of Task 1.

- [ ] 2.1 Write the tests of `script-packages.child.test.ts` first, as "Rules of the tests" says, with the names that "The test guide" filters on: "... in a play-test" (the start with `playTest: true` answers `failed` with the play-test text, and the message does not contain `Play starts again`), "... in the check" (`check-scripts` answers `refused`, `reason: 'scripts'`, with the check text), and "... in play when the read path ..." (the start with no `playTest` answers `failed` with the text of `play`). Show the failing run (build `@thrashplay/wishem-construct-manager` first: the tests fork `dist/product-construct-process.js`).
- [ ] 2.2 Set `playTest` in `onStart` before the load and pass `productProcess` to `loadScriptSet`. Pass `productProcess: 'check'` to `loadScripts` in `checkScripts` (D4). Verify that the tests of 2.1 pass and that the test "does not load in play a package that an install adds after the start" still gives the text of `play`. Run the new tests five times and report the five passes.
- [ ] 2.3 Update the README of `construct-manager`: one bullet in the list of "The play-test launch" with the play-test text of D2, and the check text in the text of `checkProductScripts`.
- [ ] 2.4 Add the changeset (patch of `@thrashplay/wishem-construct-manager`). Add `.changeset/1775-03-dependents.md`: patch of each package that depends on `@thrashplay/wishem-scripts` or `@thrashplay/wishem-construct-manager` (the list of "Package Impact", from `withDependents` of `check-change.mjs`). Run build, typecheck, lint, and test of `@thrashplay/wishem-construct-manager`.
