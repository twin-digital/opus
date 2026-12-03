# Design

## Context

See `proposal.md` for the reason. `design-record.md` has the alternatives. These names are on `main` (6576e6c7):

- `agent`: `startToolServer` (`src/tool-server.ts`), `createMcpServer` and `TOOLS` (`src/mcp.ts`), `ToolContext` and `TargetFolders` (`src/tools/types.ts`), `submit`, `SESSION_CLOSED`, `NOT_RUNNING` (`src/tools/change.ts`), `resolveTarget`, `NO_PRODUCT` (`src/tools/target.ts`), `isCodeName`, `codeFileExists`, `readTargetFolders`, `parseViewSidecar` (`src/tools/folders.ts`), `readScript`, `readView` (`src/tools/read-code.ts`, from the files), `checkScript`, `checkView` (`src/tools/check-code.ts`), `CodeChecker.checkCode(kind, name, code, sidecar, definitions, files)` with `CodeFiles.texts`, `checkSizes`, `CodeCheckError`. A wish session attaches its port with the ID of the wish (`src/sessions.ts`), so the source of each input of a tool is the wish ID.
- `core`: `codeInputs(id).setFiles(files)`, `isCodeFileName`, `CodePart`, `CODE_LIMITS`. `scripts`: `parseScriptSidecar`.
- `host-nodejs`: the parts `code` and `product-code`, and the code storage (`<id>-files` sends hand edits). A change of the part from any source writes the files (`wishem/host-nodejs/code-storage`).
- `workbench-app`: `startWorkbench` (`scripts/start.ts`) gives `readOnly: ['views']` to the code storage when `writeViews` is `false`, and gives the folders to `startToolServer`. `keepViewTypesCurrent` writes the generated types of the workbench views after a change of a sidecar. `scripts/call-tools.ts` sends tool calls through a real session.

## Goals / Non-Goals

Goals: the tools of C1 and C2 of the outline of #875, and the joined test guide (C3). One undo path: the record of the workbench (decision 1 of #875).

Non-goals: a tool that removes or renames code; the generated files of the product (#733, #859); the agent subsystem and the undo control (#876, #877); isolation of written scripts (#911).

## Decisions

### D1. A write is one `set-files` of the wish

`writeScript` and `writeView` send one `<part>/set-files` through the port of the session, with `submit` of `change.ts` (so `holdBeforeSubmit`, `SESSION_CLOSED`, `NOT_RUNNING`, and the text `The store refused the change.` are the same as for the change tools). The part is `codeParts[target]` (default `{ workbench: 'code', product: 'product-code' }`). The input holds only the files whose text differs from the part. No file differs: no input, the result `{ ok: true, unchanged: true }`. The tool does not wait for the file write: the storage writes the files, and the watches reload (#1013). One code file and one sidecar in one input make one step of the record, so a rewind never gives the code with no sidecar.

### D2. The check comes first, with the state

The order of a write: name, target, folder, part, refusals of D4, the sidecar (D3), `checkSizes`, the check, then the input. The check is `checkCode` with `files.folder` of the target, `files.texts` = each file of the role in the part (the file name as the key), and the sidecar text of the write. So the second script of one component type and an import of a helper use the state. A problem gives an error result with `value: { ok: false, passes: false, problems, more, warnings }` and the text of "Examples". A `CodeCheckError` gives its message, as `checkScript` does. Warnings of the generator do not stop a write.

`checkScript` and `checkView` use the same function for the sidecar and the texts (Task 2), so a check and a write of the same code give the same result. Decision 7 of #875: a view follows the same rule as a script.

### D3. The sidecar

- Argument `sidecar`: the object of the part sidecar (parsed; `{}` when there is none or it does not parse), then `componentType`, then `props` (the argument, or the `props` of the check). A view sidecar gets `kind: 'react'`. The other keys of the part sidecar stay (for example the stored wish of #878).
- No argument: the part sidecar. With no `props`, the tool adds the `props` of the check. With no part sidecar: the error of `checkScript` (`The script <name> has no sidecar. …`), and no check.
- The text: `JSON.stringify(object, null, 2) + '\n'`, keys in the order `kind`, `componentType`, `props`, then the others.

A sidecar with a prop map makes the generator write no prop map, so a write gives no second input of the storage. The generated types are not state (decision 4 of #875): `keepViewTypesCurrent` writes them for a workbench view, and the result of the write holds `types` for the agent. A written product script or view has no `.gen.ts` file until a person runs `generate` (#733, #859); the load does not need it.

### D4. Refusals before the input

1. Name (`isCodeName`), product, folder: the texts of `readScript` (`read-code.ts`).
2. Folder only read: `TargetFolders.readOnly` holds the role. `start.ts` gives `readOnly: ['views']` for the workbench when `writeViews` is `false`. Reason: the code storage sends the disk text back after the write (L1 of #1013), so the write of the wish would be undone with no error.
3. Case: a file of the part whose lower-case name equals the lower-case name of a written file, and is not that name. Reason: the storage holds such a path (`cannot write`) on a file system with no case.
4. A file on the disk that the part does not have (`codeFileExists`, for each written file name). Reason: the storage holds a path that it found as not state, and does not write it (comment of the plan of #1013 on #1015). A `FolderError` (a link out of the folder) is the same refusal.

### D5. Reads from the state

`readScript`, `readView`: the texts of the part. The errors stay: the name, no product, no folder (`context.folders` decides that the role exists), `The <label> <name> does not exist: the <folder> folder has no file <file>.` A target whose code part is not in the joined state: `The <target> keeps no code in the state.` `query`: `readCodeSidecars(part)` replaces `readTargetFolders`: the same entries and the same warning texts, from the `scripts/*.script.json` and `views/*.view.json` of the part. `readTargetFolders` and `readCodeFile` stay only where a check needs the disk.

### D6. The warning of a hand edit

`lastCodeChange(inputs, part, paths)` walks the record of the hub (`hub.record()`, given as `ToolContext.record`) from the end. A `hub/rewind` with the target `t` makes the walk go on at the input `t`. The first `<part>/set-files` that names one of the paths gives the source and the `seq`. A source that starts with `wish-` is `wish`; each other source is `person` (the code storage, and the generator through the storage); no input is `start`. The record of a run ends with the process, so after a restart each file is `start`. `design-record.md` has the reason (R12).

### D7. An undo of a wish

An undo is a rewind to the `seq` before the first input of the wish (#876 sends it). The code storage restores the files, removes a file that a write added, keeps the replaced hand edits, and does not remove a path that was not state at that position. This change adds no code to the storage; the joined test guide proves the sequence.

## Interfaces

`agent` (root entry):

```ts
export interface TargetFolders {
  views?: string
  scripts?: string
  viewsImportRoot?: string
  /** The folders that a tool does not write. Default: none. */
  readOnly?: readonly ('scripts' | 'views')[]
}
export interface ToolServerOptions {
  // … the options of main
  /** The code part of each target. Default: `{ workbench: 'code', product: 'product-code' }`. */
  codeParts?: Readonly<Record<Target, string>>
}
// Internal (src/tools/types.ts):
interface ToolContext {
  // … the members of main
  readonly codeParts: Readonly<Record<Target, string>>
  /** `hub.record()` of the tool server. */
  readonly record: () => readonly RecordedInput[]
}
// src/tools/schemas.ts: writeScriptSchema and writeViewSchema are the schemas of checkScript and checkView.
// src/tools/code-state.ts (new):
export const codeTexts: (part: CodePart, role: CodeRole) => Record<string, string>
export const readCodeSidecars: (part: CodePart) => FolderContents
export const lastCodeChange: (
  inputs: readonly RecordedInput[],
  part: string,
  paths: readonly string[],
) => { changedBy: 'wish' | 'person' | 'start'; seq?: number }
```

The result of a write: `{ ok: true, seq, files: string[], props, warnings, types? }`, or `{ ok: true, unchanged: true, props, warnings }`. The result of a read adds `changedBy` and `warnings` to `{ name, code, sidecar }`.

## Data Model

No persisted schema changes, and no domain type changes. The record gets `set-files` inputs whose source is a wish ID. The `ReplacedFile` entity of #1013 also holds a hand edit that an undo of a wish replaced.

## Sequence

```mermaid
sequenceDiagram
  participant Agent as MCP client (agent)
  participant Tools as Tool server
  participant Check as Code check process
  participant Hub as Workbench hub
  participant Storage as Code storage
  participant Load as Product construct, script process, Vite
  Agent->>Tools: writeScript(product, Count, code)
  Tools->>Tools: name, folder, only read, case, file not in the state
  alt refused
    Tools-->>Agent: error result, no input
  end
  Tools->>Check: checkCode(code, sidecar, texts of the part)
  alt problems or a limit
    Tools-->>Agent: error result with the problems, no input
  else passes
    Tools->>Hub: product-code/set-files (source wish-…)
    Hub-->>Tools: ok, seq
    Tools-->>Agent: ok, seq, files, props
    Hub-->>Storage: applied
    Storage->>Storage: write the files (move aside, compare, link)
    Storage-->>Load: watch event, reload
  end
  Note over Hub,Storage: a rewind to the seq before the wish restores the files the same way
```

## Container diagram

No change of the C4 context or container level. The tool server already reads and changes the workbench construct through its ports, and the code storage writes the code folders. Task 3 changes the text of the tool server in `docs/architecture/README.md` and in the description of the component diagram in `render.mjs` (the reads come from the state), and runs `render.mjs --check`.

## Examples

A write and a refused write (after the change):

```json
{
  "tool": "writeScript",
  "arguments": {
    "target": "product",
    "name": "Count",
    "code": "import type { Handlers } from './Count.script.gen.js'\n\nexport default {\n  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 10 } : undefined),\n} satisfies Handlers\n"
  }
}
```

```json
{
  "ok": true,
  "seq": 9,
  "files": ["scripts/Count.ts"],
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" },
  "warnings": []
}
```

```text
wishem: call 2 writeScript: error: The check found problems, so the script Color was not written. - Color.ts:4:3 TS2322: Type 'number' is not assignable to type 'string | undefined'.
wishem: call 3 writeView: error: The views folder of the workbench is only read (the views of the installed workbench), so the view AppBar was not written.
```

The line of a problem is `- <file>:<line>:<column> <code>: <message>`, with each part that the problem has. When `more` is above 0, a last line `- <more> more problems`.

## Security

- Only a wish session sends `set-files` of a tool. The link still refuses `set-files` from each link client (#1013 D7). A tool writes only `<name>.ts`, `<name>.tsx`, and the sidecars, with the rule of names, so a write never names a helper, a generated file, a test file, a hidden file, or a sub-folder.
- The check runs no code, and its limits stay (#1014). A file that is not state is never written or replaced through a tool (D4).
- Open risk, not changed here: written code runs with the limits of a hand-written script (#843, #845; network until #911, which is deferred and does not hold this change). A written view runs in the page with the reach of a hand-written view.

## Failure Modes

| Failure                                        | Behavior                                                    | Recovery                      |
| ---------------------------------------------- | ----------------------------------------------------------- | ----------------------------- |
| The check finds problems or ends at a limit    | Error result, no input                                      | The agent corrects the code   |
| The hub refuses the input (limits of the part) | `The store refused the change.` with the problems           | A smaller part                |
| The session closes during the check            | `The wish session is closed.`, no input                     | None                          |
| The workbench stops                            | `NOT_RUNNING` text, no input                                | None                          |
| A hand edit of the same file in the same 50 ms | The storage takes the hand edit as a newer input (#1013)    | The record has both; a rewind |
| The storage cannot write the file (`ENOSPC`)   | The state has the code, the file does not; one line (#1013) | The next change or a rewind   |
| A reload of the new code fails at run time     | The construct pauses, as for a hand edit                    | A rewind, or a new write      |
| The same write again                           | `unchanged: true`, no input: idempotent                     | None                          |

A write is idempotent: a second call with the same arguments sends no input.

## Risks / Trade-offs

- [The result comes before the file write and the reload] → The agent reads the state, so its reads agree with the write. A test waits for `onCodeSync`, not for the result.
- [The walk of D6 reads the record] → At most 100000 inputs; it reads only the keys of `set-files`.
- [Two writes of a wish are two steps] → One undo of #876 rewinds to the position before the first one.

## Package Impact

| Package                            | Published | Bump  | Why                                                     |
| ---------------------------------- | --------- | ----- | ------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | `writeScript`, `writeView`, reads from the state, guide |
| `@thrashplay/wishem-workbench-app` | private   | minor | The tool server gets the views folder that is only read |
| `@thrashplay/wishem`               | private   | patch | Dependent: the installed workbench has the write tools  |

No breaking change: each package is private.

## Open work in the same files

#901 (PR #1187) will very likely merge first. Merge `main` into the branch before Task 1 when it is merged. Both changes touch:

- `agent/src/mcp.ts` (the list `TOOLS`: put `writeScript` and `writeView` after `checkView`), `src/tools/types.ts` (`ToolContext`: `bytes`, `byteIndexes` of #901 and `codeParts`, `record` of this change), `src/tool-server.ts` (options), `src/tools/schemas.ts`, `src/tools/query.ts` and `query.test.ts` (#901 adds the assets; this change replaces the source of the scripts and views), `prompt/system.md`, `src/system-prompt.test.ts`, `src/tool-server.test.ts`, `src/index.ts`, `agent/README.md`, `nodejs/wishem/CLAUDE.md`.
- `workbench-app/scripts/start.ts` (the options of `startToolServer`), `scripts/e2e-server.ts` and `playwright.config.ts` (Task 3 adds a mode after the mode `--agent-ring` of #901), `docs/architecture/README.md` and `render.mjs` (the text of the tool server).
- Spec `wishem/agent/tool-server`, requirement "The tool server is an MCP endpoint on the loopback address": #901 changes the scenario "The list of the tools" (adds `putImage`, `addAsset`, `removeAsset`, "in that order"). Before the archive, copy the text of `main` again and insert `writeScript` and `writeView` after `checkView`. #901 also changes "The tool query gives the model of the target"; this change adds a separate requirement for the source of query and does not modify it.
- Spec `wishem/agent/guide`: #901 modifies two other requirements. No requirement is in both.

## Issues of the same files

- #1137 (Bug, `checkCode` with a folder that ends with `/`): the tools give resolved folders, so a write is not affected. Not fixed here.
- #1065 (Bug, the model folder storage writes over a hand edit): a write of code does not use it. A wish that also changes a definition and an undo of it write the definition file with that storage. The test guide edits no model file. Not fixed here.
- #979 (Bug, a message of the load): not touched. #941 (Bug, update part after a failed script process): the guide does not kill the script process. Not touched.
- #911 (deferred): see "Security". #733, #859: see D3.

## The test guide

Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. `T` is `nodejs/wishem/workbench-app/.e2e-write-guide` with `T/model` and `T/scripts` (copies of `sample-product`), and `T/views` (`sample-product/views/react` with no test file). Each result is the result after the change. `SEND` and `MARK` are the commands of the test guide of #1013 (`openspec/changes/archive/2026-12-03-1013-code-in-state/design.md`). `CALLS <file>` is `node scripts/call-tools.ts --product T/model --product-scripts T/scripts --product-views T/views --calls <file>` in `nodejs/wishem/workbench-app` (absolute paths). The files are in `tests/fixtures/write-tools/`.

1. `CALLS write.json`, and open the page. The calls: `writeScript` `Count` with `+ 10`; a `writeScript` of `Color` that does not pass; `writeScript` `Hold` for `Sprite` with no `props`; `writeView` `Count` with `Total`. Lines: `call 1 writeScript: ok` with its `seq` `S`; `call 2 writeScript: error: The check found problems, so the script Color was not written. - Color.ts:` with `TS2322` on the same line (`call-tools.ts` joins the lines of a text); `ok` for calls 3 and 4; `wishem: the calls are done`. `Color.ts` does not change. `T/scripts/Hold.script.json` has `props` with `image`. The page shows `Total`. Let `P` be `S - 1`.
2. `SEND '{"type":"constructs/start","payload":{"construct":"play"}}'`: after the line `construct play runs`, `play` counts by 10.
3. Edit `T/scripts/Count.ts` by hand: `+ 10` to `+ 100`. The line `construct play: the scripts are loaded again (version 2): Count, Hold` (the names of the version), and `play` counts by 100. Let `H` be the `seq` of a `MARK`.
4. `SEND '{"type":"hub/rewind","payload":{"seq":P}}'`. `diff` of `T/scripts` and `T/views` with their sources shows no difference, and `Hold.ts` and `Hold.script.json` do not exist. The line `wishem: product: the rewind replaced hand edits of scripts/Count.ts …`, and a reload line. `play` still runs, its count does not go back, and it counts by 1. The page shows `Count`. Then a rewind to `H`: `Count.ts` has `+ 100`, `Hold.ts` exists, and the page shows `Total`. Then a rewind to `P` again.
5. Stop with Ctrl+C (exit code 0, no process left). Run `CALLS read.json`: `readScript` of `Count` gives the first text and `changedBy: "start"`, and `query` gives no script `Hold`.
6. `ln -s /etc/hostname T/scripts/Leak.ts`, and `CALLS leak.json` (`writeScript` `Leak`): the error of a file that is not in the state, and the link does not change. Remove the link.
7. The installed workbench: the test `start.write-tools.test.ts` starts `startWorkbench({ writeViews: false })`; `writeView` of `AppBar` for the workbench gives the error of a folder that is only read, and no file changes. By hand: `wishem workbench` gives the same result only through a wish session (#876).

Automated forms (Task 3): steps 1 to 6 in `src/start.write-tools.guide.test.ts` (real processes; the test starts `play` before the writes, so it also sees the reload of each write, and it calls `readScript` after the hand edit of step 3: `changedBy: "person"` and the warning; hold points: `onCodeSync`, `applied` events, and lines), the page of steps 1 and 4 in `tests/write-tools.guide.spec.ts` (Playwright), and step 7 in `src/start.write-tools.test.ts` (Task 1).
