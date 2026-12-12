# Design

## Context

See proposal.md (Why). The state on `main`:

- A helper file is a file of the scripts folder or of the views folder that is not the code file or the sidecar of a script or a view (`wishem/scripts/script-contract`, requirement "The digests follow the files of the folder"). The code part (`code`, `product-code`) holds each helper file as text, by the path `<folder>/<file>`.
- `readScript` and `readView` (`agent/src/tools/read-code.ts`) need a sidecar. `writeScript` refuses a helper file (`agent/src/tools/write-code.ts`). No tool removes a code file.
- The check (`agent/src/check/check-program.ts`, `startCheck`) has one root code file with a sidecar. It reads each imported helper file for types, and applies `helperLoadProblems`, `hiddenTypeProblems`, and the JavaScript rules to it. `checkRules` (package, value, out-of-folder, and directive rules) runs only on the root code file.
- Undo and the change list work by path (`agent/src/runner/undo.ts`, `itemsOf`), so a `set-files` input of `scripts/rules.ts` shows as `product: scripts/rules.ts` with no change.
- The digests and the watch of the product scripts include helper files, so a changed helper file reloads `play` with no restart. The page server reloads a changed view module and its importers.
- A failed reload sets `reloadError` of the part `update`. The run controls show it (`workbench/run-controls`, "The controls show a failed reload"). The Problems panel does not show it. The loader names only the code file (`scripts/src/read-sources.ts`), not the helper file at fault.
- The change `2148-edit-part-of-code` (PR 2168) adds `editScript` and `editView` to `write-code.ts`, the tool list, the guide, the prompt, and `src/tools/write-code-test-support.ts`. PR 2168 merges first. Apply this change after PR 2168 merges: rebase the plan on `main` and run `read-pack.mjs` for each task again before the apply. This change adds its own modules and touches `write-code.ts` only to move shared functions.

## Goals / Non-Goals

**Goals:**

- The agent reads, writes, and removes a helper file of the scripts folder and of the views folder of each target, with a check of the file and of each file that imports it.
- A person who edits, breaks, or removes a helper file by hand keeps the edit, and sees the problem with the file name in the Problems panel.

**Non-Goals:**

- A helper file that a script and a view share (out of scope of #2147).
- A JavaScript, JSON, CSS, or SVG helper file for a write. `readHelper` reads each helper file; `writeHelper` and `removeHelper` take only `.ts` and `.tsx`.
- A code editor of the workbench (#1662) or a list of code files for a person (#1661).

## Decisions

### D1: One check entry for a helper file

`CodeChecker` gets `checkHelper(kind, file, code, files, options)`. The check process gets a request with `helper: true` and no sidecar. In `startCheck`, a helper request:

- puts `code` in memory at `<folder>/<file>`, with the ambient file, and no generated types file, no probe, and no sidecar;
- runs `checkRules` on the file with no `componentType` and an empty `others` (so no "same component type" problem), with `sidecarFile` set to the file name;
- runs the rules of `rulesOfFile` that apply to an imported helper (load rules for a script, JavaScript rules for a `.js` import), the global rules (`fetch`), the syntactic and the semantic diagnostics of each file of the folder in the program;
- runs no default-export check and gives no `props`, no `types`, and no `handlers`.

`kind` is `script` for the scripts folder and `view` for the views folder, so the folder rules (bare imports, packages of the side, view packages, `importRoot`) are the rules of that folder. Reason: a second, separate rule set would drift from the rules of a script. Alternative: check the helper only through the check of each importer. Rejected: a new helper file that no file imports yet gets no check, and an importer check reports only what the importer uses.

The size limit of a code file (`checkSizes(code)`) applies before the request.

### D2: The helper files of a code part

A new module `agent/src/tools/helper-files.ts` holds the rules that the tools and `query` share:

- `isHelperFile(part, folder, file)`: `isCodeFileName(folder, file)`, not `<x>.script.json` or `<x>.view.json`, not the code file of a script or a view whose sidecar is in the part, not a test or generated file.
- `isWritableHelperName(folder, file)`: `<name>.ts` (scripts) or `<name>.ts` / `<name>.tsx` (views), with `isCodeName(name)`.
- `importersOf(part, folder, file)`: the files of the folder that import the file directly. It reads each `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.jsx`, and `.mts` text of the folder with `sitesOf` (`check/rules.ts`) and resolves each relative specifier with the same resolution as the check (`resolveRelative` with a lookup over the part texts). It reads no file of the disk.
- `reachingCodeFiles(part, folder, file)`: each script and each view code file that reaches the file through imports (a walk of `importersOf`, with a visited set).

### D3: readHelper and the query list

`readHelper` follows `read` of `read-code.ts`: the same target and folder errors, then `isHelperFile`. For the code file of a script it gives `The file Color.ts is the code file of the script Color. Use readScript.` (view: `readView`). A missing file gives `The scripts folder of the product has no helper file x.ts. The helper files are: rules.ts.` (or `has no helper file.`). `changedBy` and the warning use `lastCodeChange` for the one path.

`query` adds `helpers: { scripts, views }`, each a list of `{ file, importedBy }` from D2, in code-point order.

### D4: writeHelper

The module `agent/src/tools/write-helper.ts` holds `writeHelper` and `removeHelper`. `writeHelper`:

1. Refusals before the check, in this order, with the texts of `write` in `write-code.ts` (move `refusal`, `problemLine`, and the case and disk-entry checks to a shared module `code-refusals.ts` when both files need them): the name rule (D2), target and folder, read-only folder, no code part, a file that differs only in case, a file on the disk that is not in the state, and the code file of a script or a view (`The file Color.ts is the code file of the script Color, so the helper file was not written. Use writeScript.`).
2. `checkHelper` on the new code.
3. For each code file of `reachingCodeFiles`, in code-point order: `checkCode` with its own state code and sidecar, and `texts` of the folder with `{ [file]: code }` in place of the state text. The options (`importRoot`, `viewPackages`, `isWanted`) are those of `write` for the same kind and target.
4. The problems of all checks are joined. A problem with the same file, line, column, code, and message shows one time. With a problem, the result is `The check found problems, so the helper file <file> was not written.` and one `problemLine` for each problem, and `value` holds `{ ok: false, passes: false, problems, more, warnings }`.
5. With no problem: `submit` with one `set-files` input of `{ [<folder>/<file>]: code }`, and `verify` that refuses when the part text of the file changed since step 1 (D6). Equal code gives `unchanged: true` with no input.

The checks run one after another in the queue of the checker. A check that a limit ends (`CodeCheckError`) gives its message, as in `write`.

### D5: removeHelper

`removeHelper` takes the same refusals as step 1 of D4 (no disk-entry refusal: the file must be in the state), then gives `The <folder> folder of the <target> has no helper file <file>.` for a missing file. With importers (`importersOf` plus the code files of `reachingCodeFiles`, joined and in code-point order), the result is `The helper file <file> was not removed, because these files import it: <list>.` With none, one `set-files` input of `{ [<folder>/<file>]: null }`, with the `verify` of D6.

### D6: Hand edits

`readHelper` gives the hand-edit warning (D3). `writeHelper` and `removeHelper` read the part text of the file before the checks, and their `verify` refuses when the text changed: `The helper file <file> changed while the check ran, so it was not written. Read it again, and keep each hand edit.` (removal: `… so it was not removed. …`). The importer checks use the state texts at the start; an importer that a person changes during the check is checked again by its next write.

### D7: The load error names the helper file at fault

In `readScriptSources` (`scripts/src/read-sources.ts`), when the import of a code file fails, a new function `faultPlace(folder, codeFile, error)` reads `error.stack`. It takes the first place that is an absolute path or a `file://` URL in the folder, with a line, not in `node_modules`, and not the code file. For a syntax error, Node.js puts `<path>:<line>` in the first line of the stack. For a thrown error, the place is `at file://<path>:<line>:<column>`. With a place, the text is `<code file>: the code file cannot be loaded: <relative file>:<line>: <text>`. The relative file uses `/`. With no place, the text does not change.

A helper file that is missing gives the Node.js error `ERR_MODULE_NOT_FOUND`, whose message names the missing path. No place is added, and the row names the code file (D8).

### D8: The Problems panel row of a failed reload

A new page list `useReloadProblems(stage, port)` in `workbench-app/src/tools/reload-problems.ts` gives one row for the `reloadError` of the part `update` of the stage link (product) and one for the part `update` of the page port (workbench), when each holds a message. The row has the severity `error`, the source `script`, the message of `reloadErrorLine` (`script-fault.ts`), and the file and line from `reloadFile(message)`: the text after `: the code file cannot be loaded: ` when it starts with `<file>:<line>: `, else the code file before `: the code file cannot be loaded:`. `BottomDock` in `Page.tsx` passes the list to `useProblems` after the view rows. The row has no `thing`.

## Interfaces

Package `@thrashplay/wishem-agent`, `src/check/checker.ts`:

```ts
export interface CodeChecker {
  // existing members stay
  /**
   * Checks a helper file `file` (for example `rules.ts`) of `files.folder`. Rejects with a `CodeCheckError`.
   */
  checkHelper(
    kind: CodeKind,
    file: string,
    code: string,
    files: CodeFiles,
    options?: { readonly isWanted?: () => boolean },
  ): Promise<CodeCheck>
}
```

`src/check/problems.ts`: `CodeRequest` gets `helper?: boolean`; with `helper: true`, `name` is the file name and `sidecar` is `''`.

`src/tools/helper-files.ts`:

```ts
export type HelperFolder = 'scripts' | 'views'
export const isHelperFile: (part: CodePart, folder: HelperFolder, file: string) => boolean
export const isWritableHelperName: (folder: HelperFolder, file: string) => boolean
export const helperFiles: (part: CodePart, folder: HelperFolder) => string[]
export const importersOf: (part: CodePart, folder: HelperFolder, file: string) => string[]
export const reachingCodeFiles: (part: CodePart, folder: HelperFolder, file: string) => string[]
```

`src/tools/schemas.ts`:

```ts
export const readHelperSchema = z.object({
  target: targetSchema,
  folder: z.enum(['scripts', 'views']),
  file: z.string().min(1).max(200),
})
export const writeHelperSchema = readHelperSchema.extend({ code: z.string() })
export const removeHelperSchema = readHelperSchema
```

Tool results:

```ts
// readHelper
{ ok: true, value: { file: string; code: string; changedBy: 'wish' | 'person' | 'start'; warnings: string[] } }
// writeHelper, removeHelper: the value of `submit`, as writeScript
{ ok: true, value: { ok: true; seq: number; files: string[]; warnings: string[] } }
// query: new member of the value
helpers: { scripts: { file: string; importedBy: string[] }[]; views: { file: string; importedBy: string[] }[] }
```

Package `@thrashplay/wishem-scripts`, `src/read-sources.ts` (internal): `faultPlace(folder: string, codeFile: string, error: unknown): string | undefined`.

Package `@thrashplay/wishem-workbench-app`, `src/tools/reload-problems.ts`:

```ts
export const reloadFile: (message: string) => { file: string; line?: number } | undefined
export const reloadProblems: (product: UpdatePart | undefined, workbench: UpdatePart | undefined) => ProductProblem[]
export const useReloadProblems: (stage: StageState, port: PagePort) => readonly ProductProblem[]
```

## Examples

A wish moves `overlaps` from `Move.ts` and `Hit.ts` into `rules.ts`:

```json
{ "tool": "writeHelper", "args": { "target": "product", "folder": "scripts", "file": "rules.ts",
  "code": "export interface Box { x: number; y: number; w: number; h: number }\nexport const overlaps = (a: Box, b: Box): boolean =>\n  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h\n" } }
→ { "ok": true, "value": { "ok": true, "seq": 41, "files": ["scripts/rules.ts"], "warnings": [] } }
```

A change that breaks an importer:

```text
The check found problems, so the helper file rules.ts was not written.
- Hit.ts:1:10 TS2305: Module '"./rules.ts"' has no exported member 'overlaps'.
- Move.ts:1:10 TS2305: Module '"./rules.ts"' has no exported member 'overlaps'.
```

A removal that a script blocks:

```text
The helper file rules.ts was not removed, because these files import it: Hit.ts, Move.ts.
```

A load error after a hand edit (D7), and its Problems row (D8):

```text
The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: rules.ts:4: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected. The construct runs the earlier code.
Error | <message above> | rules.ts | 4
```

## Failure Modes

| Failure                                          | Behavior                                                                               | Recovery                                      |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------- |
| A check limit ends a helper or an importer check | Error result with the `CodeCheckError` text; no input                                  | The agent writes smaller code or tries again  |
| The session closes during the checks             | `SESSION_CLOSED`; no input                                                             | None needed                                   |
| A person saves the helper file during the checks | `verify` refuses; no input                                                             | The agent reads the file again                |
| A person changes an importer during the checks   | The write goes on; the next reload shows a problem, if any, in the Problems panel (D8) | The agent or the person corrects the importer |
| Two writes of the same file in one wish          | Each is one input; the second gives `unchanged` when equal                             | Idempotent for equal code                     |
| A stack with no place in the folder              | The load error names only the code file                                                | The row uses the code file                    |

## Package Impact

| Package                                                | Published or private | Bump  | Why                                                                                                                                    |
| ------------------------------------------------------ | -------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`                             | private              | minor | D1 to D6: `checkHelper`, the tools `readHelper`, `writeHelper`, `removeHelper`, the helper list of `query`, the guide, and the prompt. |
| `@thrashplay/wishem-scripts`                           | private              | patch | D7: the load error names the helper file at fault.                                                                                     |
| `@thrashplay/wishem-workbench-app`                     | private              | minor | D8: the Problems row of a failed reload; its tool server serves the new tools.                                                         |
| `@thrashplay/wishem`                                   | private              | patch | It ships the agent and the page, so it serves the new tools and the row.                                                               |
| The 16 dependents of agent, scripts, and workbench-app | private              | patch | They depend on the changed packages.                                                                                                   |

The READMEs and the architecture text change in the task of each part: `agent/README.md` (a section "The helper tools", and the code checker), `docs/architecture/README.md` (the tools that read and write code name `readHelper`, `writeHelper`, `removeHelper`, and the helper list of `query`), `scripts/README.md` (the load error form with `<helper file>:<line>:`), and `workbench-app/README.md` (the failed-reload row and `reload-problems.ts` in the Problems sources).

Changesets: `2147-01-agent-helper-tools.md`, `2147-04-query-helper-list.md`, `2147-05-helper-guide-prompt.md` (agent minor), `2147-02-load-error-helper.md` (scripts patch), `2147-03-reload-problem-row.md` (workbench-app minor), `2147-06-dependents.md` (the 16 dependents patch).

## UI

The Problems panel gets a new row source, not a new component. The row uses the table, the badge, and the columns of `workbench/problems-panel` ("The table of the problems"). No token changes. The style guide (`ProblemsSpecimens.tsx`) gets one specimen row of a failed reload with a file and a line, so the specimen list covers each source of rows. Keyboard, focus, narrow viewport, light and dark: as the table now.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- A check test of a helper file is in the new file `src/check/helper-cases.test.ts`. It copies the setup of `src/check/script-cases.test.ts` and `view-cases.test.ts` (one checker for the file, `afterAll` close).
- A tool test is in the new file `src/tools/helper-tools.test.ts`. It uses `rig` and `Setup` (with `holdBeforeSubmit`) of `src/tools/write-code.test.ts`. Move each of them that both files need to `src/tools/write-code-test-support.ts` (the file exists after #2148). Do not copy a helper. A test reads the result and the files of the part, not internal calls.
- A test of `importersOf` and `reachingCodeFiles` needs no checker.
- The test of the tool list is the test `names the … tools, with their annotations` of `src/tool-server.test.ts`.
- The end-to-end tests copy the pattern of `workbench-app/src/start.write-tools.test.ts` (the start script, an MCP client, each wait with its own limit through `within`).
- No vitest test uses Playwright. The view reload of a helper file is tested at the page server, with no browser, through the HMR socket harness of `start.project-views.test.ts` (Task 7). The style guide accessibility tests of Task 6.3 are a UI test run (`test:ui`): the implementer runs them only when its brief gives a UI test run, else CI gives the result.

## The test guide

The expected results are the results after the change. Each step uses the repository root as the working folder and Node.js 26. Each step is also an automated test. Run each command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/check/helper-cases.test.ts`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/helper-files.test.ts src/tools/helper-tools.test.ts src/tools/query.test.ts`. Result: each test passes.
3. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tool-server.test.ts -t "names the"`. Result: the list has `readHelper`, `writeHelper`, and `removeHelper`.
4. Run `pnpm --filter @thrashplay/wishem-scripts exec vitest run src/node.test.ts -t "helper"`. Result: the load errors name `rules.ts:1` and `rules.ts:2`.
5. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/tools/reload-problems.test.ts`. Result: each test passes.
6. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.helper-tools.test.ts`. Result: `play` adds 10 at each tick after the write of `rules.ts`, a hand edit of `rules.ts` gives the Problems row, and the page server sends an `update` message for `Count.tsx` after the write of `views/picture.tsx`.
7. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/runner/undo.test.ts -t "helper"`. Result: the scripted wish test passes.
8. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/guide-topics.test.ts src/guide-examples.test.ts src/guide-check.test.ts src/system-prompt.test.ts`. Result: each test passes, with the tests of the section "Helper files" and of the three prompt lines.

Tests that start a checker or a workbench follow the margin rule: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and no process stays after a pass or a failure. Expected time: about 2 s for one check, and about 1 s for the start of the workbench. A `writeHelper` test with two importers runs three checks. Run each new test file 5 times: 3 plain, 2 under load.

## Risks / Trade-offs

- [Many scripts import one helper file] → `writeHelper` runs one check for each. The checks reuse the old program of the session, so each later check is faster. The guide asks for small helper files.
- [The stack form of Node.js changes] → `faultPlace` gives no place, and the error names the code file as now. The test of step 4 finds the change on an upgrade.
- [#2148 and this change both edit `write-code.ts`, `mcp.ts`, the tool-list test, and the prompt] → PR 2168 merges first; this change rebases on it before the apply. `editScript` and `editView` also use `code-refusals.ts`, with no change of text. Shared test helpers go in one file (`write-code-test-support.ts`).
- [The row and the run-controls line show the same reload error] → Two places for one fault. The panel row gives the file and the line; the controls line tells that the construct runs the earlier code. Both go together.

## Migration Plan

No migration. The tools and the row are new, and no state changes.
