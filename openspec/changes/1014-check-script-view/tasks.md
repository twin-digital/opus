# Tasks

Order: 1; 2 (after 1); 3 (after 2); 4 (after 3); 5 (after 4); 6 (after 5); 7 (after 5).

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. When a name of `design.md` "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with no pipe. Exit code 75: run the same command again, at most 40 times. Exit code 124: stop and report it. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes keeps a margin: each time limit is at least 3 times the expected time, each wait has its own limit, the sum of the waits is less than the test timeout, and the test leaves no process, on a pass or on a failure (it kills each process that it knows). A test of an event during a check uses the event `started` (`onStarted`) as its hold point, never a delay or a poll. A test of "no process" waits for the `exit` event of a process that it knows; only a process of a killed parent is polled with `process.kill(pid, 0)`, with a limit.
- The code check process runs `dist/check/process.js` and `dist/check/worker.js`. Build `@thrashplay/wishem-agent` before the first failing run and after each change of a source.
- No test installs packages with npm, except the existing archive tests.
- Real processes run with Node.js 26. When `node` is older, put Node.js 26 first in the path for each command: `PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH" node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. A test that the plan marks "Node.js 26" names that version in its title, and is skipped with a message on an older one. Give the Node.js version of each run in the report.
- Before a test with real processes, and after it, look for files `core*` in the worktree. Report each one, and delete it by its literal name.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree, the report as `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The types of one sidecar in memory

Read: design.md D3, "Interfaces" (`SidecarTypes`); spec `wishem/agent/code-check` "The check makes the types of the props in memory"

Files: `scripts`: `src/script-types.ts`, `src/script-sidecar-types.test.ts` (new), `README.md`; `renderer-react`: `src/view-types.ts`, `src/view-sidecar-types.test.ts` (new), `README.md`; `.changeset/1014-01-script-sidecar-types.md`, `.changeset/1014-02-view-sidecar-types.md`

Interfaces: produces `scriptSidecarTypes`, `viewSidecarTypes`, `SidecarTypes`

- [ ] 1.1 Write failing tests of `scriptSidecarTypes`: a text equal to the file that `generateScriptTypes` writes for the same sidecar (also with a `component` field and `requires`), a sidecar with no `props` (`isNewMap`, the map of the labels), not JSON, no `componentType`, the reserved name `through`, no definition (`hasDefinition` false, no text, no warning; the generator still gives its warning), a field that is not defined, two labels with one name. Then write it, and let `generateScriptTypes` call it. Verify that no existing test of the generator changes.
- [ ] 1.2 Do the same for `viewSidecarTypes`, also `kind`, the reserved names `wishem` and `key`, a React sidecar with no definition (`hasDefinition` false, no `props`, the text that the generator writes, no warning), and a sidecar of the kind `pixi` (no `text`, the map). `generateViewTypes` calls it. Verify that no existing test changes.
- [ ] 1.3 Document the two functions in the READMEs. Add the changesets (minor of `scripts`, minor of `renderer-react`). Run lint, the type check, the tests, and the build of the two packages, and the type check of their dependents (`pnpm exec turbo run typecheck --filter ...@thrashplay/wishem-scripts`).

## Task 2: The check of a script

Read: design.md D2 (the protocol), D3, D4, D5 (script), D6, D7, D10, "Interfaces" (`CodeProblem`, `CodeCheck`, `CodeRequest`), "Security"; spec `wishem/agent/code-check` "The check of a script finds what the load refuses", "Code reaches only its folder and the type packages", "A check with problems is a result"

Files: `agent`: `package.json`, `src/check/problems.ts`, `resolve.ts`, `host.ts`, `rules.ts`, `default-export.ts`, `check-program.ts`, each with a test (all new), `src/check/load-scripts.child.ts` (a program that a test starts), `src/check/script-cases.test.ts` (new); `.repo-kit.yml`, `turbo.json`, `pnpm-lock.yaml`, `nodejs/wishem/docs/architecture/packages-*.svg` and `README.md` (the package view)

Interfaces: consumes `scriptSidecarTypes`; produces `startCheck(request: CodeRequest): { needs(): string[]; give(files): void; run(): CodeCheck }` (synchronous, no process and no file system of the designer)

- [ ] 2.1 Change the dependencies of D10 and the entries of `.repo-kit.yml` and `turbo.json` (`@thrashplay/wishem-agent#test` with `dependsOn` `upstream-sources`, `@twin-digital/vitest-config#build`, `^build`, and `build`, the `outputs` `coverage.json`, and the `inputs` `src/**`, `guide/**`, `prompt/**`, `tests/**`, the `package.json`, vitest, and tsconfig entries of `@thrashplay/wishem-command#test`, and, below `$TURBO_ROOT$/nodejs/wishem/`, `sample-product/scripts/**`, `sample-product/views/**`, `workbench/scripts/**`, and `workbench-app/src/**`). Add to `@thrashplay/wishem-workbench-app#test` the inputs `tests/fixtures/**`, `$TURBO_ROOT$/nodejs/wishem/sample-product/**`, and `$TURBO_ROOT$/nodejs/wishem/workbench/scripts/**`. Run `pnpm install` and `pnpm sync`. Verify that a second `pnpm sync` changes no file and that `pnpm install --frozen-lockfile` passes. Run `render.mjs`, look at the package view in each theme, and verify `render.mjs --check`.
- [ ] 2.2 Write failing tests of `needs` and of the resolution: each row and each candidate of D4, an import in `export from`, `import()`, `import('…').T`, and `declare module`, a `.js` helper, `.mts` and `.mjs`, a name with a dot (`./Color.script.gen`), a cycle of two files, a file that a file imports, a refused import in a helper file (no problem), and the relative imports and reference directives of `@types/react` and of the `dist` types. Then write `resolve.ts` and `host.ts`. A test gives the host a spy of the file system, and verifies that no path out of the `lib` folder, the package folders, and the answers is read for each refused import, reference directive, and absolute path.
- [ ] 2.3 Write failing tests of each rule of D6 and each text. For each accepted and refused form of an import of a file, a test (Node.js 26) also loads the same files, in a temporary folder, and verifies that the load passes or fails the same way. It starts `load-scripts.child.ts` as a Node.js process: the program imports `loadScripts` of the built `@thrashplay/wishem-scripts/node` and prints the result as JSON. A load in vitest is not a comparison, because Vite loads the files. Test `import x = require()` and each case of `others` of D6. Then write `rules.ts`.
- [ ] 2.4 Write failing tests of the default export (D5): each scenario, `Script<Props>`, own `Props`, own `Refs`, a custom name, an empty object, `through: undefined`, a `ref` of a `component` field, a class instance, a result with an index signature. Then write `default-export.ts`.
- [ ] 2.5 Write failing tests of D7: the order, the 50 problems, the cut of a message, no absolute path, no double problem. Then write `check-program.ts` with `oldProgram` and the cache of source files; a test runs 3 checks and verifies that the second and third read no file of a package. A test checks the same code 4 times with a helper file that does not exist, appears, changes, and goes, and each result is different from the one before.
- [ ] 2.6 `script-cases.test.ts`: each script of `sample-product/scripts` and `workbench/scripts`, and each `ts` example of `guide/script-api.md`, gives no problem (the test gives a sidecar and definitions that fit). Run lint, the type check, the tests, and the build of `agent`, and `docs-check` tests.

## Task 3: The check of a view

Read: design.md D3, D4, D5 (view), D6, D7, "Interfaces" (`SidecarTypes`, `CodeRequest`), "The test guide" (the forms of a view), "Security"; spec `wishem/agent/code-check` "The check of a view finds what the renderer refuses", "Code reaches only its folder and the type packages"

Files: `agent`: `src/check/view-default-export.ts`, `src/check/assets.ts` (the ambient texts), each with a test (all new), `src/check/check-program.ts`, `resolve.ts`, `rules.ts`, `src/check/view-cases.test.ts` (new)

Interfaces: consumes `viewSidecarTypes`; extends `startCheck` with the kind `view` and `root`

- [ ] 3.1 Write failing tests of the probe of D5: each scenario, each form of a view of "The test guide", `memo`, `forwardRef`, a class component, a view with no props, a wrong result. Then write `view-default-export.ts`.
- [ ] 3.2 Write failing tests of JSX and of the packages: `react`, `react-dom` (`createPortal`), a hook with a wrong type, an element that does not exist, `pixi.js` (a problem), a value import and an `import x = require()` of `renderer-react` (problems), a second React view and a PixiJS view of one component type, each asset ending that exists and that does not, an extension-less import. Then write them. One test uses a project folder below `mkdtemp` with no `node_modules` and no `package.json`.
- [ ] 3.3 Write failing tests of `root`: `AppBar` of `workbench-app/src/views` with `importRoot` `workbench-app/src` passes; with no `importRoot`, its import of `../components/AppBar.js` is a problem; a path above `importRoot` is a problem. A trusted file that imports a package that is not found gives no problem.
- [ ] 3.4 `view-cases.test.ts`: each view of `sample-product/views/react`, `AppBar`, and each `tsx` example of `view-api` and `renderers` gives no problem. Run lint, the type check, the tests, and the build of `agent`.

## Task 4: The process and its limits

Read: design.md D1, D2, D6 (the last item), "Interfaces" (all of `agent`, the messages), "The flow", "Failure Modes", "Security", "The test guide" (the cases); spec `wishem/agent/code-check` "The limits of a check end it", "A check process runs no code of the designer and leaves nothing", "checkCode is the check of the package agent"

Files: `agent`: `src/check/process.ts`, `worker.ts`, `options.ts` (the options of the process and of the worker), `checker.ts`, `read-files.ts`, `queue.ts` (all new, each with a test), `src/check/checker.process.test.ts`, `src/check/checker.child.ts` and `permissions.child.ts` (programs that a test starts), `src/tools/folders.ts` and its test, `src/index.ts`, `README.md`; `.changeset/1014-03-code-checker.md`

Interfaces: consumes `startCheck`; produces `createCodeChecker`, `CodeChecker`, `CodeCheckError`, and the types

- [ ] 4.1 Write failing tests of `readCodeFile` with `limit` (a regular file at the limit and one byte above it, a folder, a FIFO on Linux with a limit of the wait): a spy of the read verifies that a file above the limit is not read. Then change it. Write failing tests of `read-files.ts` with no process: `code` and `sidecar` before `texts`, `texts` before the disk, `null`, no effect of a text for the generated file, a folder that does not exist (no file, no sidecar, no error), a link out of the root, a path with `..`, an absolute path, each limit at its value and one above, an asset, the list of the sidecars with its limit. Then write it. Write failing tests of `queue.ts` (order, 4 wait, the sixth is refused, a closed session) with promises of the test. Then write it.
- [ ] 4.2 Write failing tests with the real process: a correct and a wrong script and view, `files.texts` (three scenarios), two checks at one time (one process, `onStarted` gives the same process ID), a check after the idle time (a short `idleMs`; the test waits for `onExit`) with a new process, a check that is sent in `onExit` of the idle process, a `SIGKILL` of the process by the test during a check (`onStarted`), the case `nested` (`failed`, and the process stays). Then write `options.ts`, `worker.ts`, `process.ts`, and `checker.ts`.
- [ ] 4.3 Write failing tests of the limits: the case `union` with `timeoutMs` 5000 (the test takes 5 s; test timeout 30 s), and the case `time2` with `memoryMb` 128 and `timeoutMs` 20000 (measured 1.6 s; test timeout 60 s). Each one verifies the reason, the text, that `onExit` came before the rejection, and that the next check gives its result. The text names the limit in use. A `SIGABRT` that the test sends to the process at `started` gives `memory`. A test of `process.ts` with no parent timer (the test forks `dist/check/process.js` with the options of `options.ts`): `union` gives the message `limit` with `time`, and the process ends at `disconnect`. Give the measured times.
- [ ] 4.4 Write a failing test of the files that the memory limit leaves: the test starts `checker.child.ts` for the case `time2` with `memoryMb` 128, on Linux through `sh` with the core limit at its hard limit (`ulimit -S -c "$(ulimit -H -c)"`), in a folder of the test. Verify that the process of the check ended with `SIGKILL` and not `SIGABRT` (the program prints `onExit`), and that the root of the file system, the folder of the test, the checked folder, and the folder of the package have no new file `core*`. Show the failing run with a `--max-old-space-size` of 128 on the process and no `resourceLimits`, and delete a core file of that run by its name.
- [ ] 4.5 Write failing tests of the end: `close()` at `started` (the call rejects with `closed`, and `onExit` came when `close` ends), `close()` two times, `checkCode` after `close`, `close` with no process. The program `checker.child.ts` starts a check of the case `union` with a `timeoutMs` of 60000 and prints the process ID at `started`; the test sends `SIGKILL` to the program at that line, and verifies that the process is gone in 2 s (limit of the wait 6 s). Do the same for an idle process (after a result), and for a kill of the program directly after the `fork`.
- [ ] 4.6 Write failing tests of what the process can do (Node.js 26): the test forks `permissions.child.ts` with the options of `options.ts`. The program tries a write, a link, a `fork`, a connection, a server, and a read of `process.env`, in its main thread and in a worker with the options of the worker, and sends the results. Each one is refused, and the environment is empty. Verify the `cwd`. With the real checker: code with a top level that writes a file gives no file. Verify that the main thread of the workbench and the main thread of the process never load `typescript`: a test of the import graphs of `dist/index.js` and `dist/check/process.js`.
- [ ] 4.7 Document `createCodeChecker` in the README (the limits, also that 512 MB is a limit of the JavaScript heap, the process and its worker, `files`). Add the changeset (minor). Run lint, the type check, the tests, and the build of `agent`.

## Task 5: The tools and the start script

Read: design.md D8, D9, "Interfaces" (all of `agent`), "The flow", "Failure Modes", "Examples", "The container diagram", "The test guide", "Issues of the same files"; spec `wishem/agent/code-check` "The tools checkScript and checkView check code and write nothing", "A check with problems is a result", "The limits of a check end it", "A check process runs no code of the designer and leaves nothing"; `wishem/agent/tool-server`, `wishem/workbench/start`, `wishem/architecture/diagrams` (all of the deltas)

Files: `agent`: `src/tools/check-code.ts`, `check-code.test.ts` (new), `src/tools/schemas.ts`, `types.ts`, `src/mcp.ts`, `src/tool-server.ts`, their tests, `src/test-support.ts`, `prompt/system.md` (the two names); `workbench-app`: `scripts/start.ts`, `src/start.check.guide.test.ts`, `src/start.check-stop.guide.test.ts`, `src/test/start-check.child.ts` (new), `tests/fixtures/check-calls.json` (new); `nodejs/wishem/docs/architecture/` (`render.mjs`, the images, `README.md`); `.changeset/1014-04-check-tools.md`, `1014-05-workbench-scripts-folder.md`

Interfaces: consumes `createCodeChecker`; produces the tools, `ToolContext.checker`, `ToolServerOptions.checker`, `WorkbenchOptions.checker`, `TargetFolders.viewsImportRoot`

- [ ] 5.1 Write failing tests of the tools with the real transport: the list of the tools, each scenario of the requirement, the argument errors, the error result of each `CodeCheckError`, `readOnlyHint`, no input in the record, a session that closes at `started`, `server.close()` at `started`, and `server.close()` with a checker whose `close` rejects (the port is released). Then write them. Give each `toolContext` of the tests a checker, and close it. Name the two tools in the system prompt, so that `system-prompt.test.ts` passes (Task 6 writes the rest).
- [ ] 5.2 Write failing tests of `start.ts`: `readScript`, `query`, and a removal warning for the workbench scripts; `--no-scripts`; `AppBar` of the default views; `--views` of a different folder has no import root; `WorkbenchOptions.checker` reaches the checker. Then change `start.ts`. Change each existing test and fixture that expects no scripts of the workbench, and give the list in the report. Find them with `grep -rn` in `agent` and `workbench-app` for `The workbench has no scripts folder.`, for `query` and a removal of the target `workbench` (also `scripts: []`), and in `tests/fixtures/guide-calls.json`.
- [ ] 5.3 Write the guide tests: steps 1 to 6, 8, and 9 in `start.check.guide.test.ts` with `call-tools.ts` as a child process, steps 7 and 10 in `start.check-stop.guide.test.ts` with `start-check.child.ts` (D9). Step 7 takes 10 s (limit of the wait 30 s). No test uses a global `ps`: use the process IDs of `onStarted` and the lines of `onExit`. Each file ends in less than 150 seconds. Break `start.ts` on purpose (no scripts folder; no `checker.close()`), and show the failing runs.
- [ ] 5.4 Change `render.mjs` and the architecture document: the code check process in the container diagram and the component diagram, "Reads [file system]" to the workbench scripts folder, the texts and the tables (also the worker thread), the count of the containers. Look at each changed diagram in each theme (the `diagrams` skill). Verify `render.mjs --check` and the tests of `docs-check`.
- [ ] 5.5 Add the changesets (minor of `agent`, minor of `workbench-app`). Run lint, the type check, the tests, and the build of `agent` and `workbench-app`, and `test:ui` of no package (no page changes).

## Task 6: The guide and the documents

Read: design.md D3, D5, D6, D8, "The test guide" (step 10), "Issues of the same files"; spec `wishem/agent/guide` (the delta), `wishem/agent/code-check` "Code reaches only its folder and the type packages"

Files: `agent`: `guide/{script-api,view-api,sidecars,workbench-and-product}.md`, `prompt/system.md`, `src/guide-check.test.ts` (new), `README.md`; `workbench-app`: `README.md`; `nodejs/wishem/CLAUDE.md`, `docs/glossary.md`, `docs/designer-guide.md`; `.changeset/1014-06-guide-check.md`

Interfaces: consumes `createCodeChecker` and the tools; produces the guide and the prompt

- [ ] 6.1 Write `guide-check.test.ts` first: each example of the guide through `createCodeChecker`. Then change the guide and the prompt: the check, the imports, `props` from labels, the scripts folder of each target, #1015 in place of #875. `system-prompt.test.ts` and `guide-examples.test.ts` pass.
- [ ] 6.2 Change `CLAUDE.md` (`agent`), the glossary (**Code check process**, **Check (of code)**), the designer guide (the tool server checks code; nothing for the designer to do), and the READMEs (in the README of `agent` also the text "The target `workbench` has no scripts folder"; in the README of `workbench-app` the folders of the tool server). Run `grep -rn` for that text in `nodejs/wishem` (no `CHANGELOG.md`), and give the result.
- [ ] 6.3 Add the changeset (minor of `agent`). Run lint, the type check, the tests, and the build of `agent`, and the tests of `docs-check`.

## Task 7: The installed workbench

Read: design.md D10, "The test guide" (step 11), "Package Impact"; spec `wishem/distribution/workbench-archive`

Files: `workbench-archive`: `src/archive/packages.ts`, `src/archive/write-workbench-archive.test.ts`, `tests/project.guide.test.ts`, `README.md`; `.changeset/1014-07-installed-check.md`

Interfaces: consumes `createCodeChecker` of the installed `@thrashplay/wishem-agent`

- [ ] 7.1 Write a failing test of the archive in `write-workbench-archive.test.ts`: `dependencies` gives an exact version of `typescript`, `@types/react`, and `@types/react-dom`; the archive has `process.js` and `worker.js` in `node_modules/@thrashplay/wishem-agent/dist/check/` and no file of the three packages. Show that it fails when one entry is not in `TYPE_PACKAGES`. A test also shows the error `version-conflict` for a type package with two versions. Then write `TYPE_PACKAGES` (D10).
- [ ] 7.2 Add a step to `project.guide.test.ts` after `wishem new` (no second install): import the installed `wishem-agent/dist/index.js`, and check a correct and a wrong view and script in the folders of the project, which has no `node_modules`. The checked view imports `react`, and the script imports a helper file. Also check the code of the installed `workbench-app/src/views/AppBar.tsx` with `importRoot`. Close the checker, and verify that its process is gone. Each wait has a limit of at least 3 times its measured time.
- [ ] 7.3 Measure `du -sh` of an install of `main` and of the branch, and the time of the install in the test. Write them in the report. When the install takes more than a third of `INSTALL_MS`, report it. Verify the licenses in the installed `package.json` files: Apache-2.0 and MIT.
- [ ] 7.4 Verify that a product build does not change: the list of the files of a build of the sample product on `main` and on the branch is the same, and it holds no `typescript`. Its Node.js minimum stays 24.
- [ ] 7.5 Document the dependencies in the README. Add the changeset (minor of `@thrashplay/wishem`). Verify the set of the changesets against "Package Impact". Run lint, the type check, the tests, and `test:ui` of `workbench-archive`, and the type check of each dependent of `agent`, `scripts`, and `renderer-react`.

## Workflow follow-up

- A change gets no break-test. After the merge, `after-merge.mjs` adds `agent` (`src/check/`), `scripts` (`script-types`), and `renderer-react` (`view-types`) to the break-test issues.
- Archive the change after the review (`finish-change.mjs`). Before that, compare each requirement that a delta modifies with `main` again.
- When #1013 is merged first, this change does these steps: in "The diagrams show the code check process", the sentence and the label to the workbench scripts folder become "Reads, watches, and writes [file system]". Copy "The diagrams show the tool server" from `main` again, with `renderer-react` in the arrows of `agent`; its label to the product scripts folder is the one of #1013. Set the two labels in the diagram of `design.md`, and run `render.mjs`. When this change is merged first, #1013 does its steps.
