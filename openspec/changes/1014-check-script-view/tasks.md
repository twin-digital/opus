# Tasks

Order: 1; 2 (after 1); 3 (after 2); 4 (after 2); 5 (after 3 and 4); 6 (after 5). Tasks 3 and 4 have no dependency on each other.

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. When a name of `design.md` "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with no pipe. Exit code 75: run the same command again, at most 40 times. Exit code 124: stop and report it. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes keeps a margin: each time limit is at least 3 times the expected time, each wait has its own limit, the sum of the waits is less than the test timeout, and the test leaves no process, on a pass or on a failure (it kills each process that it knows). A test of an event during a check uses the event `started` (`onStarted`) as its hold point, never a delay or a poll. A test of "no process" waits for the `exit` event of a process that it knows; only a process of a killed parent is polled with `process.kill(pid, 0)`, with a limit.
- The code check process runs `dist/check/process.js`. Build `@thrashplay/wishem-agent` before the first failing run and after each change of a source.
- No test installs packages with npm, except the existing archive tests.
- Real processes run with Node.js 26.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree, the report as `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The types of one sidecar in memory

Read: design.md D3, "Interfaces" (`SidecarTypes`); spec `wishem/agent/code-check` "The check makes the types of the props in memory"

Files: `scripts`: `src/script-types.ts`, `src/script-sidecar-types.test.ts` (new), `README.md`; `renderer-react`: `src/view-types.ts`, `src/view-sidecar-types.test.ts` (new), `README.md`; `.changeset/1014-01-script-sidecar-types.md`, `.changeset/1014-02-view-sidecar-types.md`

Interfaces: produces `scriptSidecarTypes`, `viewSidecarTypes`, `SidecarTypes`

- [ ] 1.1 Write failing tests of `scriptSidecarTypes`: a text equal to the file that `generateScriptTypes` writes for the same sidecar (also with a `component` field and `requires`), a sidecar with no `props` (`isNewMap`, the map of the labels), not JSON, no `componentType`, the reserved name `through`, no definition, a field that is not defined, two labels with one name. Then write it, and let `generateScriptTypes` call it. Verify that no existing test of the generator changes.
- [ ] 1.2 Do the same for `viewSidecarTypes`, also `kind`, the reserved names `wishem` and `key`, and a sidecar of the kind `pixi` (no `text`, the map). `generateViewTypes` calls it. Verify that no existing test changes.
- [ ] 1.3 Document the two functions in the READMEs. Add the changesets (minor of `scripts`, minor of `renderer-react`). Run lint, the type check, the tests, and the build of the two packages, and the type check of their dependents (`pnpm exec turbo run typecheck --filter ...@thrashplay/wishem-scripts`).

## Task 2: The check of a script

Read: design.md D3, D4, D5 (script), D6, D7, D10, "Interfaces" (`CodeProblem`, `CodeCheck`, `CodeRequest`), "Security"; spec `wishem/agent/code-check` "The check of a script finds what the load refuses", "Code reaches only its folder and the type packages", "A check with problems is a result"

Files: `agent`: `package.json`, `src/check/problems.ts`, `resolve.ts`, `host.ts`, `rules.ts`, `default-export.ts`, `check-program.ts`, each with a test (all new), `src/check/script-cases.test.ts` (new); `.repo-kit.yml`, `turbo.json`, `pnpm-lock.yaml`, `nodejs/wishem/docs/architecture/packages-*.svg` and `README.md` (the package view)

Interfaces: consumes `scriptSidecarTypes`; produces `startCheck(request: CodeRequest): { needs(): string[]; give(files): void; run(): CodeCheck }` (synchronous, no process and no file system of the designer)

- [ ] 2.1 Change the dependencies of D10 and the entries of `.repo-kit.yml` and `turbo.json` (`@thrashplay/wishem-agent#test` with `dependsOn` `upstream-sources`, `@twin-digital/vitest-config#build`, `^build`, and `build`, and the `inputs` with `guide/**`, `prompt/**`, and `tests/**`). Run `pnpm install` and `pnpm sync`. Verify that a second `pnpm sync` changes no file and that `pnpm install --frozen-lockfile` passes. Run `render.mjs`, look at the package view in each theme, and verify `render.mjs --check`.
- [ ] 2.2 Write failing tests of `needs` and of the resolution: each row and each candidate of D4, an import in `export from`, `import()`, `import('…').T`, and `declare module`, a `.js` helper, a cycle of two files, and a file that a file imports. Then write `resolve.ts` and `host.ts`. A test gives the host a spy of the file system, and verifies that no path out of the `lib` folder, the package folders, and the answers is read for each refused import, reference directive, and absolute path.
- [ ] 2.3 Write failing tests of each rule of D6 and each text. For each accepted and refused form of an import of a file, a test also loads the same files with `loadScripts` (in a temporary folder) and verifies that the load passes or fails the same way. Then write `rules.ts`.
- [ ] 2.4 Write failing tests of the default export (D5): each scenario, `Script<Props>`, own `Props`, own `Refs`, a custom name, an empty object, `through: undefined`, a `ref` of a `component` field, a class instance, a result with an index signature. Then write `default-export.ts`.
- [ ] 2.5 Write failing tests of D7: the order, the 50 problems, the cut of a message, no absolute path, no double problem. Then write `check-program.ts` with `oldProgram` and the cache of source files; a test runs 3 checks and verifies that the second and third read no file of a package.
- [ ] 2.6 `script-cases.test.ts`: each script of `sample-product/scripts` and `workbench/scripts`, and each `ts` example of `guide/script-api.md`, gives no problem (the test gives a sidecar and definitions that fit). Run lint, the type check, the tests, and the build of `agent`, and `docs-check` tests.

## Task 3: The check of a view

Read: design.md D3 (the kind), D4, D5 (view), D6, "Security"; spec `wishem/agent/code-check` "The check of a view finds what the renderer refuses", "Code reaches only its folder and the type packages"

Files: `agent`: `src/check/view-default-export.ts`, `src/check/assets.ts` (the ambient texts), each with a test (all new), `src/check/check-program.ts`, `resolve.ts`, `rules.ts`, `src/check/view-cases.test.ts` (new)

Interfaces: consumes `viewSidecarTypes`; extends `startCheck` with the kind `view` and `root`

- [ ] 3.1 Write failing tests of the probe of D5: each scenario, each view form of `design-record.md` (the four good forms of `wishem`, the two wrong `Values`), `memo`, `forwardRef`, a class component, a view with no props, a wrong result. Then write `view-default-export.ts`.
- [ ] 3.2 Write failing tests of JSX and of the packages: `react`, `react-dom` (`createPortal`), a hook with a wrong type, an element that does not exist, `pixi.js` (a problem), a value import of `renderer-react` (a problem), each asset ending that exists and that does not, an extension-less import. Then write them. One test uses a project folder below `mkdtemp` with no `node_modules` and no `package.json`.
- [ ] 3.3 Write failing tests of `root`: `AppBar` of `workbench-app/src/views` with `importRoot` `workbench-app/src` passes; with no `importRoot`, its import of `../components/AppBar.js` is a problem; a path above `importRoot` is a problem. A trusted file that imports a package that is not found gives no problem.
- [ ] 3.4 `view-cases.test.ts`: each view of `sample-product/views/react`, `AppBar`, and each `tsx` example of `view-api` and `renderers` gives no problem. Run lint, the type check, the tests, and the build of `agent`.

## Task 4: The process and its limits

Read: design.md D1, D2, "Interfaces" (all of `agent`, the messages), "Failure Modes", "Security"; spec `wishem/agent/code-check` "The limits of a check end it", "A check process runs no code of the designer and leaves nothing", "checkCode is the check of the package agent"

Files: `agent`: `src/check/process.ts`, `watchdog.ts`, `checker.ts`, `read-files.ts`, `queue.ts` (all new, each with a test), `src/check/checker.process.test.ts`, `src/check/checker.child.ts` (a program that a test starts), `src/index.ts`, `README.md`; `.changeset/1014-03-code-checker.md`

Interfaces: consumes `startCheck`; produces `createCodeChecker`, `CodeChecker`, `CodeCheckError`, and the types

- [ ] 4.1 Write failing tests of `read-files.ts` with no process: `texts` first, `null`, a link out of the root, a path with `..`, an absolute path, each limit at its value and one above, an asset. Then write it with `readCodeFile`. Write failing tests of `queue.ts` (order, 4 wait, the sixth is refused, a closed session) with promises of the test. Then write it.
- [ ] 4.2 Write failing tests with the real process: a correct and a wrong script and view, `files.texts` (three scenarios), two checks at one time (one process, `onStarted` gives the same process ID), a check after the idle time (a short `idleMs`; the test waits for the `exit` event) with a new process, a `SIGKILL` of the process by the test during a check (`onStarted`), the fault of TypeScript of `design-record.md` (the nested list, below the size limit). Then write `process.ts` and `checker.ts`.
- [ ] 4.3 Write failing tests of the limits: the case `union` with `timeoutMs` 1500, and the case `time2` with `memoryMb` 128 and a `timeoutMs` of 60000. Each one verifies the reason, the text, that the process is gone, and that the next check gives its result. The text names the limit in use. Give the measured times.
- [ ] 4.4 Write failing tests of the end: `close()` at `started` (the call rejects with `closed`, and the process is gone when `close` ends), `close()` two times, `checkCode` after `close`, `close` with no process. The program `checker.child.ts` starts a check of the case `union` with a `timeoutMs` of 60000 and prints the process ID at `started`; the test sends `SIGKILL` to the program at that line, and verifies that the process is gone in 2 s (limit of the wait 6 s). A second run of the program with no check: an idle process is gone after the kill.
- [ ] 4.5 Write failing tests of what the process can do: a preload of the test (`--import`, only with a test option of `checker.ts` that is not exported by the index) tries a write, a `fork`, a connection, and a read of `process.env`, and sends the results. Code with a top level that writes a file gives no file. Verify that the main thread never loads `typescript`: a test of the import graph of `dist/index.js`.
- [ ] 4.6 Document `createCodeChecker` in the README (the limits, the process, `files`). Add the changeset (minor). Run lint, the type check, the tests, and the build of `agent`.

## Task 5: The tools, the start script, and the documents

Read: design.md D8, D9, "The flow", "Examples", "The container diagram", "The test guide", "Issues of the same files"; spec `wishem/agent/code-check` "The tools checkScript and checkView check code and write nothing", "A check with problems is a result"; `wishem/agent/tool-server`, `wishem/agent/guide`, `wishem/workbench/start`, `wishem/architecture/diagrams` (all of the deltas)

Files: `agent`: `src/tools/check-code.ts`, `check-code.test.ts` (new), `src/tools/schemas.ts`, `types.ts`, `src/mcp.ts`, `src/tool-server.ts`, their tests, `src/test-support.ts`, `guide/{script-api,view-api,sidecars,workbench-and-product}.md`, `prompt/system.md`, `src/guide-check.test.ts` (new), `README.md`; `workbench-app`: `scripts/start.ts`, `src/start.check.guide.test.ts`, `src/start.check-stop.guide.test.ts` (new), `tests/fixtures/check-calls.json` (new), `README.md`; `nodejs/wishem/CLAUDE.md`, `docs/glossary.md`, `docs/designer-guide.md`, `docs/architecture/` (`render.mjs`, the images, `README.md`); `.changeset/1014-04-check-tools.md`, `1014-05-workbench-scripts-folder.md`, `1014-06-guide-check.md`

Interfaces: consumes `createCodeChecker`; produces the tools, `ToolContext.checker`, `ToolServerOptions.checker`, `TargetFolders.viewsImportRoot`

- [ ] 5.1 Write failing tests of the tools with the real transport: the list of the tools, each scenario of the requirement, the argument errors, the error result of each `CodeCheckError`, `readOnlyHint`, no input in the record, a session that closes at `started`, and `server.close()` at `started`. Then write them. Give each `toolContext` of the tests a checker, and close it.
- [ ] 5.2 Write failing tests of `start.ts`: `readScript`, `query`, and a removal warning for the workbench scripts; `--no-scripts`; `AppBar` of the default views; `--views` of a different folder has no import root. Then change `start.ts`. Change each existing test that expects `The workbench has no scripts folder.` (`grep -rn`), and give the list in the report.
- [ ] 5.3 Write `guide-check.test.ts` first: each example of the guide through `createCodeChecker`. Then change the guide and the prompt: the check, the imports, `props` from labels, the scripts folder of each target, #1015 in place of #875. `system-prompt.test.ts` and `guide-examples.test.ts` pass.
- [ ] 5.4 Write the guide tests: steps 1 to 6, 8, and 9 in `start.check.guide.test.ts` with `call-tools.ts` as a child process, steps 7 and 10 in `start.check-stop.guide.test.ts`. Each file ends in less than 150 seconds. Break `start.ts` on purpose (no scripts folder; no `checker.close()`), and show the failing runs.
- [ ] 5.5 Change `render.mjs` and the architecture document: the code check process in the container diagram and the component diagram, "Reads [file system]" to the workbench scripts folder, the texts and the tables, the count of the containers. Look at each changed diagram in each theme (the `diagrams` skill). Verify `render.mjs --check` and the tests of `docs-check`.
- [ ] 5.6 Change `CLAUDE.md` (`agent`), the glossary (**Code check process**, **Check (of code)**), the designer guide (the tool server checks code; nothing for the designer to do), and the READMEs. Add the changesets (minor of `agent`, minor of `workbench-app`). Run lint, the type check, the tests, and the build of `agent` and `workbench-app`, and `test:ui` of no package (no page changes).

## Task 6: The installed workbench

Read: design.md D10, "The test guide" (step 11), "Package Impact"; spec `wishem/distribution/workbench-archive`

Files: `workbench-archive`: `src/archive/write-workbench-archive.test.ts`, `tests/project.guide.test.ts`, `README.md`; `.changeset/1014-07-installed-check.md`; `openspec/changes/1014-check-script-view/design-record.md` (the measured sizes)

Interfaces: consumes `createCodeChecker` of the installed `@thrashplay/wishem-agent`

- [ ] 6.1 Write a failing test of the archive in `write-workbench-archive.test.ts`: `dependencies` gives an exact version of `typescript`, `@types/react`, and `@types/react-dom`; the archive has `node_modules/@thrashplay/wishem-agent/dist/check/process.js` and no file of the three packages. Show that it fails when one entry is in `devDependencies`.
- [ ] 6.2 Add a step to `project.guide.test.ts` after `wishem new` (no second install): import the installed `wishem-agent/dist/index.js`, and check a correct and a wrong view and script in the folders of the project, which has no `node_modules`. The checked view imports `react`, and the script imports a helper file. Also check the code of the installed `workbench-app/src/views/AppBar.tsx` with `importRoot`. Close the checker, and verify that its process is gone. Each wait has a limit of at least 3 times its measured time.
- [ ] 6.3 Measure `du -sh` of an install of `main` and of the branch, and the time of the install in the test. Write them in `design-record.md`. When the install takes more than a third of `INSTALL_MS`, report it. Verify the licenses in the installed `package.json` files: Apache-2.0 and MIT.
- [ ] 6.4 Verify that a product build does not change: the list of the files of a build of the sample product on `main` and on the branch is the same, and it holds no `typescript`. Its Node.js minimum stays 24.
- [ ] 6.5 Document the dependencies in the README. Add the changeset (minor of `@thrashplay/wishem`). Verify the set of the changesets against "Package Impact". Run lint, the type check, the tests, and `test:ui` of `workbench-archive`, and the type check of each dependent of `agent`, `scripts`, and `renderer-react`.

## Workflow follow-up

- Break-test `agent` (`src/check/`), `scripts` (`script-types`), and `renderer-react` (`view-types`) before the final review.
- Archive the change after the review. When #900 or #1013 merged first, copy the requirement "The diagrams show the tool server" from `main` again, and run `render.mjs`.
