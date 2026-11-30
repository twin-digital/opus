# Tasks

Order: 1; 2 and 3 (after 1); 4 (after 3); 5 (after 4); 6 and 7 (after 2); 8 (after 5 and 6); 9 (after 8). Tasks 8 and 9 start after the merge of #900 into `main`, when it is merged by then.

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. When a name of `design.md` "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes or a browser that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with no pipe. Exit code 75: run the same command again, at most 40 times. Exit code 124: stop and report it. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes or a browser keeps a margin: each time limit is at least 3 times the expected time, each wait has its own limit, the sum of the waits is less than the test timeout, and the test leaves no process, on a pass or on a failure (it kills each process that it knows, or its process group).
- A test of an event during a start or a write has a hold point that is an event: a promise of `holdCodeWrite` or `holdWrite`, a call of `onCodeSync` or `onSync`, an `applied` event, or a line of the output. A delay or a poll is not a hold point. A test that proves that something does not occur waits for a later known event (for example a later input of a different file), not for a time. The 50 ms of the storage is `quietMs`, and a unit test can drive it with fake timers.
- A test of a step that restores a state uses a history in which each restored value differs from the current value.
- A test that edits a file that a watch reads says how it saves: in place with `writeFile`, or by rename (a temporary name that starts with `.`, in the same folder).
- The children of `childProcessLauncher`, the script process, and `recordedLibrary` run `dist/`. Build the package that the task names before the first failing run, and after each change of a source.
- Run the tests with real processes with Node.js 24 and Node.js 26. Put the other version first in the path: `PATH="$HOME/.nvm/versions/node/<version>/bin:$PATH" node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Give the version of each run in the report. Do not change the minimum Node.js version of a product build.
- No test installs packages with npm, except the existing archive tests.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree, the report as `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it. No command removes a path that comes from a variable or a glob.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The code part

Read: design.md D2, "Interfaces" (`core`), "Data Model"; spec `wishem/core/code` (all)

Files: `core`: `src/code.ts`, `src/code.test.ts`, `src/code.hub.test.ts` (new), `src/index.ts`, `src/index.test.ts`, `README.md`; `nodejs/wishem/CLAUDE.md` (the line of `core`); `.changeset/1013-01-core-code-part.md`

Interfaces: produces `createCode`, `codeInputs`, `setFilesType`, `isCodeFileName`, `isCodePath`, `CODE_LIMITS`, `CodePart`, `CodeRole`, `SetFilesPayload`

- [ ] 1.1 Write failing tests of `isCodeFileName` and `isCodePath`: each name of the spec for each role, 128 and 129 characters, a name of only an extension (`.ts`), `Color.TS` (not a code file name), `scripts/x.ts/`, `Scripts/x.ts`, `scripts//x.ts`, `views/__proto__.ts` (a correct name, and the part has it as an own key). Then write them. Verify.
- [ ] 1.2 Write failing tests of `createCode` with a real hub: the first files, a first file that is not correct (path, text, limit: one `ModelError` with each problem), each scenario of "One input changes one or more code files" and "The code part refuses files that are not correct", a payload that is not an object, `files` with no entry or that is an array, a value of a number, an input of a different type, the total at the limit and one byte above it (with a multi-byte text), 1000 and 1001 files, a removal and an addition in one input at the limit of the files. Then write the code. Verify.
- [ ] 1.3 Write failing tests of the rewind and of a replay of the record as JSON (`code.hub.test.ts`), with a checkpoint interval larger than the number of inputs. Break the copy of the part on purpose (change the part in place), and show that they fail. Verify.
- [ ] 1.4 Document the part in the README (its example is a tested block, as the other ones), add the exports, the line of `CLAUDE.md`, and the changeset (minor of `core`). Run lint, the type check, the tests, and the build of `core`.

## Task 2: One rule for the files of a scripts folder

Read: design.md D3, "Interfaces" (`scripts`); spec `wishem/scripts/script-contract` (all of the delta), `wishem/core/code` "The name of a code file follows one rule"

Files: `scripts`: `src/digests.ts`, `src/digests.test.ts`, `src/digests-text.test.ts` (new), `src/watch.ts`, `src/watch.test.ts`, `src/read-sources.ts`, `src/node.ts`, `src/node.test.ts`, `src/suffixes.ts`, `README.md`; `agent`: `guide/script-api.md` (only when a text names helper files); `.changeset/1013-02-scripts-code-files.md`

Interfaces: consumes `isCodeFileName`, `CodePart`; produces `digestScriptFiles`, `codeDigests`

- [ ] 2.1 Write failing tests: `Count.ts~`, `.Count.ts.swp`, `4913`, `notes.md`, and `.Count.ts.1a2b3c4d.tmp` change no digest and give no event of the watch (the watch test then saves `Count.ts` and checks that the first report names only it), and `.Count.script.json` is not loaded. Then use `isCodeFileName('scripts', name)` in the three modules. Verify. `grep` the tests and the documents that name a helper file, and put the list in the report.
- [ ] 2.2 Write failing tests of `digestScriptFiles` and `codeDigests`: equal to `readScriptDigests` for a folder with two scripts, a helper, a generated file, a test file, a `.md`, and a script with no code file; a byte order mark, `\r\n`, and a multi-byte text; a changed text; no script. Then make `readScriptDigests` read the files and call `digestScriptFiles`. Verify that no existing test of the digests changes, except for a file that is not code.
- [ ] 2.3 Update the README, and add the changeset (minor of `scripts`). Run lint, the type check, the tests, and the build of `scripts`, and the tests of `update` and of the files `*reload*` of `construct-manager`.

## Task 3: Read and write the code files

Read: design.md D4, D6, "Interfaces" (`host-nodejs`: `CodeFolders`, `CodeRead`), "Security" (Paths, Links); spec `wishem/host-nodejs/code-storage` "The first read takes the code files of the folders", "A file that is not a regular text file is not state"

Files: `host-nodejs`: `src/code-folders.ts`, `src/code-folders.test.ts`, `src/write-atomic.ts`, `src/write-atomic.test.ts` (new), `src/model-folder-storage.ts` (the import of `writeAtomic` only)

Interfaces: consumes `isCodeFileName`, `CODE_LIMITS`; produces `readCodeFolders`, `readCodeFileSync` (one path, for the compare: the text, a reason, or absent), `prepare`, `writeAtomic`

- [ ] 3.1 Write failing tests of `readCodeFolders`, one for each row of D4: both roles, one role, the order, a link to a file in the folder and out of it, a link to a folder with a code file name, a FIFO (`mkfifo`; skip on Windows), a file of 262144 and 262145 bytes, bytes that are not UTF-8, U+0000, a byte order mark that stays, the total, the 1001st file, a folder that does not exist, a folder that is a link, a file with no read permission (skip as root). A spy of `fs` shows that no byte of a link target is read. Then write it.
- [ ] 3.2 Write failing tests of `readCodeFileSync`: each result, and a path that becomes a link between `lstat` and the open (the spy replaces it at the `lstat` call: the hold point). Then write it.
- [ ] 3.3 Move `writeAtomic`, and write failing tests of `prepare`: `commit` is synchronous and atomic, keeps the mode `0o755` and `0o600`, replaces a link and does not write its target, `discard` removes the temporary file, a failed write or rename leaves no temporary file. A reader loop in a child process sees only full texts of 200 KiB. Then write it. Verify that no existing test of the model folder changes.
- [ ] 3.4 Run lint, the type check, the tests (by file), and the build of `host-nodejs`. The changeset is in Task 5.

## Task 4: The code storage

Read: design.md D5, D6, "Interfaces" (`host-nodejs`: `CodeSync`, `CodeStorage`), "Data Model" (the state diagram), "Failure Modes"; spec `wishem/host-nodejs/code-storage` (all)

Files: `host-nodejs`: `src/code-storage.ts`, `src/code-storage.test.ts` (a real folder, a real hub, a real watch), `src/code-storage.controlled.test.ts` (mocked `fs.watch` and fake timers), `src/code-storage.conflict.test.ts`, `src/test/code.ts` (all new)

Interfaces: consumes Task 1 and Task 3; produces `attachCodeStorage`

- [ ] 4.1 Write failing controlled tests of the jobs, with no real watch: steps 1 to 7 of D5 one by one, the two causes, one job at a time with one more after a request, no job for an input that changes no code, the order of the writes (also the removal of a path with a different case first), the lines, `taken`, `written`, `removed`, `held`. Then write the storage.
- [ ] 4.2 Write failing tests of "A hand edit is an input" and "A write of the storage does not come back as an input", with a real watch: rename editor, in place, 20 saves and a sidecar, a fault in the code, an added and a removed file, a write and then a hand edit of the same file, two storages on one folder (each with its own hub), a change between the first read and `watch()`. Count the inputs of the record at a later known input. Verify.
- [ ] 4.3 Write failing tests of "A change of the code part writes the files" with rewinds: three texts of one file, an added pair, a removed pair, a rewind forward. Each restored text differs from the current one. The reader loop of the sidecar with no code file runs in a child process. Verify.
- [ ] 4.4 Write failing tests of "A newer hand edit wins over a write" in `code-storage.conflict.test.ts` with `holdWrite`: each scenario; an edit by rename and in place at the hold point; an edit that is equal to the new text (no input, no line); a removal by the person at the hold point of a write; a write by the person at the hold point of a removal; a new input at the hold point (the newer text is written); an edit of a different file at the hold point; 5 rewinds in one turn with an edit at the first hold point. After each test, the folder and the part are equal, and each text of the person is in the record. Break step 6 (no compare) and step 3 (an edit is taken at once) on purpose, and show the failing tests.
- [ ] 4.5 Write failing tests of the failures: a failed rename (a mock that fails one time) and the next try, a failed write of a code file that stops the sidecar, a refused edit (each limit) and a rewind of its path, a smaller file after it, a link at the start, a link during the run, a link at the hold point, a file that is not text, a removed folder with the other role still in agreement, a replaced folder, a watch error. Verify that no test leaves a file `.*.tmp`.
- [ ] 4.6 Write failing tests of the stop: each scenario, a stop with a running job, a stop in the quiet time with an edit, a stop of a storage whose `watch()` was not called, the same promise on each call, and a hub that is stopped before `close()`. Verify. Run lint, the type check, and the tests of the new files of `host-nodejs`.

## Task 5: The construct keeps code, and the link refuses its inputs

Read: design.md D7, D8 (first paragraph, the lines), "Interfaces" (`hub`, `host-nodejs`), "Security"; spec `wishem/hub/link`, `wishem/host-nodejs/server`

Files: `hub`: `src/link/serve-link.ts`, `src/link/serve-link.refused.test.ts` (new), `src/index.ts`, `README.md`; `host-nodejs`: `src/link-server.ts`, `src/serve-hub.ts`, `src/serve-hub.test.ts`, `src/start-construct.ts`, `src/start-construct.code.test.ts` (new), `src/index.ts`, `README.md`; `nodejs/wishem/CLAUDE.md` (the line of `host-nodejs`); `.changeset/1013-03-hub-refused-inputs.md`, `.changeset/1013-04-host-code-storage.md`

Interfaces: consumes `attachCodeStorage`, `readCodeFolders`, `createCode`, `setFilesType`; produces `ServeLinkOptions`, `ConstructOptions.code`, `onCodeSync`, `holdCodeWrite`, `CODE_ID`, `PRODUCT_CODE_ID`

- [ ] 5.1 Write failing tests of `refusedInputs` in memory: each scenario of the link spec, an unknown subsystem of the client with a refused type, an output subsystem, two links, a refused type after `hub.stop()`. Then write it. Verify that no existing test of the link changes.
- [ ] 5.2 Write failing tests of `startConstruct`: each scenario of the server spec, only one role, only the product, a product with no `code.product`, the lines with and with no `product: `, the order (the watch starts after `onStart`), a failed `onStart`, a port in use, the close. Then write it. A test looks for open watches and for attached IDs after each failed start.
- [ ] 5.3 Write failing tests with a real WebSocket (`openLink` on the address of the construct): `set-files` of each part, with the IDs `page-input` and `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`; the attach of `code-files` and `product-code-files` gives `id-in-use`; a rewind through the link restores a file. After each refusal, the record length and the bytes of the folder are equal to before. Remove the check on purpose, and show that the test fails.
- [ ] 5.4 Update the two READMEs and `CLAUDE.md`, and add the two changesets (minor of `hub`; minor of `host-nodejs`). Run lint, the type check, the tests, and the build of both packages, and the type check and the tests of `construct-manager` and `command`.

## Task 6: A rewind runs no handler of the code that it removed

Read: design.md D9, "Interfaces" (`update` and `construct-manager`: `codeDigest`); spec `wishem/update/update-subsystem` "The scripts port sends the current code after a rewind", "The scripts port follows the code of the state", `wishem/workbench/workbench-scripts` (all of the delta)

Files: `update`: `src/scripts-port.ts`, `src/scripts-port.code.test.ts` (new), `README.md`; `construct-manager`: `src/script-host/attach.ts`, `src/script-host/host-rewind-code.test.ts` (new), `src/script-host/attach-test-support.ts`, `README.md`; `.changeset/1013-05-update-code-digest.md`

Interfaces: consumes `codeDigests` (tests), `createCode` (tests); produces `AttachScriptsOptions.codeDigest`, `AttachScriptHostOptions.codeDigest`

- [ ] 6.1 Write failing tests with a real hub, a code part, a library of sets with digests, and a `codeDigest` that reads the part: each scenario of "The scripts port follows the code of the state"; a rewind to a position between `set-files` and `update/reload`, and between `update/reload` and `set-files`; a rewind with a failed last load, with equal digests and with digests that differ; two sets with one digest; a rewind to 0 (the order of `update/start`); a `codeDigest` of `undefined`; an input that changes no code (one call of the digest for each event is permitted, no `update/reload`). Then change `restore` and `check`. Verify that each existing test of the port and its scenarios do not change.
- [ ] 6.2 Write failing tests in `host-rewind-code.test.ts` with a real script process, a real hub with the part `code` of its scripts folder, and the test writing the files of the part at an `applied` event (no storage): the two new scenarios of `workbench-scripts`, and a rewind with a killed script process (no `update/reload`, the kept answers). The handler of `reload` writes a title that differs from each other title. Remove the rule of D9, and show that the `reload` test fails. Run them with Node.js 24 and 26.
- [ ] 6.3 Update the two READMEs, and add the changeset (minor of `update` and of `construct-manager`, one change). Run lint, the type check, the tests, and the build of both packages.

## Task 7: A replay in a different process

Read: design.md D10, "Interfaces" (`createVersionLibrary`, `recordedLibrary`); spec `wishem/workbench/code-state` "A different process can replay a record with code", `wishem/update/update-subsystem` "A library can hold chosen versions"

Files: `update`: `src/library.ts`, `src/library.test.ts`, `src/index.ts`; `construct-manager`: `src/recorded-library.ts`, `src/recorded-library.test.ts`, `src/recorded-library.child.test.ts`, `src/fixtures/replay-record.mjs` (new), `src/node.ts`, `README.md`; `.changeset/1013-06-recorded-library.md`

Interfaces: consumes `codeDigests`, `loadScriptSet`, `CodePart`, `setFilesType`; produces `createVersionLibrary`, `codeVersions`, `recordedLibrary`

- [ ] 7.1 Write failing tests of `createVersionLibrary` (the gap, `latest`, `add`, no version 1, an empty map). Then write it.
- [ ] 7.2 Write failing tests of `codeVersions`: a start that is a later checkpoint, several `set-files` (a text, `null`), a rewind back, a rewind forward over a rewind, an input of the other part, equal parts one time. Compare the part of each position with a real hub of the same record. Then write it.
- [ ] 7.3 Write failing tests of `recordedLibrary` with real processes: the test makes the record in a child process that loads a real folder, and a second child (`replay-record.mjs`, built packages, no scripts folder) gets the JSON, replays it, and prints the parts. Each scenario of the spec; a helper file that changes between two versions; a script that is removed; a trimmed record whose first version is 3; a record with no script; a digest that no code has for the version 1 and for the version 2 (the two texts of the error). No temporary folder is left, also after a load that fails. Run them with Node.js 24 and 26.
- [ ] 7.4 Document the function in the README (also that it runs the code), and add the changeset (minor of `update` and of `construct-manager`, one change). Run lint, the type check, the tests, and the build of both packages.

## Task 8: The workbench keeps its code

Read: design.md D8, D9 (last two paragraphs), "Examples", "Failure Modes", "Security", "The test guide", "Bugs of the same files"; spec `wishem/workbench/code-state` (all)

Files: `workbench-app`: `scripts/start.ts`, `scripts/e2e-server.ts`, `.gitignore`, `src/test/code-guide.ts`, `src/start.code.test.ts`, `src/start.code.guide.test.ts`, `src/start.code-faults.guide.test.ts`, `src/start.code-child.guide.test.ts` (new), the tests with changed sequence numbers, `tests/workbench-scripts.guide.spec.ts`, `README.md`; `command`: one test of the parts; `.changeset/1013-07-workbench-code-state.md`

Interfaces: consumes `ConstructOptions.code`, `onCodeSync`, `holdCodeWrite`, `codeDigest`, `codeDigests`; produces `WorkbenchOptions.onCodeSync`, `WorkbenchOptions.holdCodeWrite`

- [ ] 8.1 Write failing tests in `start.code.test.ts`: the parts of "The workbench construct holds the code" (also `--no-scripts`, only product scripts, only product views), the IDs of the sources, the lines, one hash for many inputs that change no code, and the test of `command` that `wishem start` has no code part. Then change `start.ts`. Verify.
- [ ] 8.2 Give each server of `e2e-server.ts` its own copy of `src/views/` with no test file (`.e2e-*-wb-views/`, a name for each mode), and add the folders to `.gitignore` of the package. Find each test with an exact sequence number or a rewind to a sequence number (`grep -rnE "seq\)?\.?toBe\(|rewind\(" nodejs/wishem/workbench-app`), give the list in the report, and change only what a `set-files` moves. `workbench-scripts.guide.spec.ts`: steps 5 to 7 get their `set-files` inputs, and step 9 rewinds while `AppBar.ts` has a text that differs from the first one, so the file is restored and the reload comes from the watch (no exact number after a hand edit: use the numbers that the results give).
- [ ] 8.3 Write `start.code.guide.test.ts` (guide steps 1 to 6 with `startWorkbench`, `play` in a child process, real files, and a client of `/link` at the address of the page): the parts, the refusals at both addresses and at `/constructs/play/link`, the edits, the burst, the fault, the rewind to `P`, to `Q`, and to `P`. The waits are `onCodeSync`, `applied` events of the two hubs, and lines. After each rewind, compare the bytes of each file. The count of `play` does not go back.
- [ ] 8.4 Write `start.code-faults.guide.test.ts` (steps 7, 8, 10): the definition and the code, with the end state in the two hubs and on the disk; the links; a hand edit at `holdCodeWrite` during a rewind of two files; the rewind and the close at once. And `start.code-child.guide.test.ts` (step 9): the `start` script as a child process in its own process group, a killed script process, the restart. No process is left, on a pass or on a failure.
- [ ] 8.5 Break one at a time, and show the failing test: no `codeDigest`; no refusal at the link; the storage with no compare; `views` not in `code`. Restore each. Run the three guide tests with Node.js 24 and 26, each file in less than 150 seconds.
- [ ] 8.6 Update the README, and add the changeset (minor of `workbench-app`). Run lint, the type check, the build, and the tests of `workbench-app` by file, and the tests of `command` and `workbench-archive` that start a workbench.

## Task 9: The page follows a rewind, and the documents

Read: design.md D1, D8 (the lines), "Container diagram", "The test guide" steps 3, 5, 7, "Risks", "Package Impact"; spec `wishem/workbench/code-state` "A rewind loads the restored code in the product constructs and the page", `wishem/architecture/diagrams` (all of the delta)

Files: `workbench-app`: `tests/code.guide.spec.ts` (new), `tests/reload-support.ts` (only when a helper is missing); docs: `architecture/{README.md,render.mjs,containers-*.svg,components-workbench-process-*.svg}`, `concepts.md`, `glossary.md`, `designer-guide.md`; `openspec/changes/1013-code-in-state/specs/wishem/architecture/diagrams/spec.md` (copied again from `main`); `.changeset/`

Interfaces: uses Task 8

- [ ] 9.1 Write `code.guide.spec.ts` on the server `--run` (port 4186, no new server): run `play`, a `MARK`, edits of `Count.ts` and of the text of `Count.tsx`, a new view with its sidecar for a component type with no view, the page shows each one; a rewind through the link to the `MARK`: the page shows the first view and not the new one with no reload by the test, the count does not go back and advances by 1; a rewind forward: the edited view and code. Each text differs from the one before. The test restores the files in `finally`. Break the write of `views/` on purpose, and show that it fails. Run it with `WISHEM_E2E_SERVERS=run`, and then `reload.guide.spec.ts`, `reload-faults.guide.spec.ts`, `workbench.spec.ts`, `workbench-scripts.guide.spec.ts`, and `scripts.guide.spec.ts`.
- [ ] 9.2 Copy "The container diagram of the runtime units" and "The diagrams show the tool server" again from `openspec/specs/wishem/architecture/diagrams/spec.md`, and apply the changes of the delta. Change `render.mjs`: the store "Views folders", the new relationships, the component "Code storages", the descriptions, and the number of containers. Run `node nodejs/wishem/docs/architecture/render.mjs`, then `--check`, and look at the changed images in each theme (the `diagrams` skill). No line crosses a label that `main` does not cross.
- [ ] 9.3 Update `architecture/README.md` (design "Container diagram"), `concepts.md` (the record and an undo; the paragraph of the part `update`: a replay in a different process with the code of the record), `glossary.md` (code part, code storage, hand edit, code file), and `designer-guide.md` ("Undo": the code files go back, a hand edit stays in the record until the stop; which files are code; the lines). `grep -rniE "rewind|undo" nodejs/wishem --include=*.md` without `CHANGELOG.md` finds no text that says that the files stay.
- [ ] 9.4 Replace `.changeset/1013-plan.md`: each change has its file from Tasks 1 to 8, and one file with a patch of each dependent with no entry (`grep -l` in the `package.json` files for the changed packages). Run lint, the type check, the tests, and the build of `workbench-app` (by file) and `docs-check`. Run each step of the test guide one time with real processes, and give the results in the report.

## Workflow follow-up

- Run the break-test of `core`, `scripts`, `hub`, `host-nodejs`, `update`, and `construct-manager` before the final review.
- The final review runs `build typecheck test` with the turbo filters `...@thrashplay/wishem-core`, and `test:ui` of `workbench-app`.
- Before the archive, compare each requirement that a delta spec modifies with `openspec/specs/wishem/` of `main` again (#900, #1014, and #1037 can be merged).
- Archive the change after the final review, with the sync of its specs.
- After the merge, comment on #914 (the rule of D3), on #878, #969, and #1015 (the parts, `setFiles`, `attachCodeStorage`), and on #870 (question 1).
