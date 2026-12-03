# Design

## Context

See `proposal.md` for the reason. `design-record.md` has the goals, the alternatives, and the reasons. These names are on `main` (a1146740, with #901):

- `agent`: `startToolServer` (`src/tool-server.ts`), `TOOLS` (`src/mcp.ts`), `ToolContext` (with `bytes` and `byteIndexes` of #901) and `TargetFolders` (`src/tools/types.ts`), `submit`, `SESSION_CLOSED`, `NOT_RUNNING` (`src/tools/change.ts`), `resolveTarget`, `NO_PRODUCT` (`src/tools/target.ts`), `isCodeName`, `codeFileExists`, `readTargetFolders`, `parseViewSidecar` (`src/tools/folders.ts`), `readScript`, `readView` (`src/tools/read-code.ts`, from the files), `checkScript`, `checkView` (`src/tools/check-code.ts`), `CodeChecker.checkCode(kind, name, code, sidecar, definitions, files)` with `CodeFiles.texts`, `checkSizes`, `CodeCheckError`, `FolderError`, `sidecarWarnings` (`src/tools/definitions.ts`), `toolContext` and `startFixture` (`src/test-support.ts`). A wish session attaches its port with the ID of the wish (`src/sessions.ts`), so the source of each input of a tool is the wish ID.
- `core`: `codeInputs(id).setFiles(files)`, `isCodeFileName`, `CodePart`, `CODE_LIMITS`. `scripts`: `parseScriptSidecar`.
- `host-nodejs`: the parts `code` and `product-code`, and the code storage (`<id>-files` sends hand edits). A change of the part from any source writes the files (`wishem/host-nodejs/code-storage`).
- `workbench-app`: `startWorkbench` (`scripts/start.ts`) gives `readOnly: ['views']` to the code storage when `writeViews` is `false`, and gives the folders to `startToolServer`. `keepViewTypesCurrent` writes the generated types of the workbench views after a change of a sidecar. `scripts/call-tools.ts` sends tool calls through a real session. `scripts/e2e-server.ts` has the mode `--agent-ring` of #901 (see Task 3.3).

## Decisions

### D1. A write is one `set-files` of the wish

`writeScript` and `writeView` send one `<part>/set-files` through the port of the session, with `submit` of `change.ts` (so `holdBeforeSubmit`, `SESSION_CLOSED`, `NOT_RUNNING`, and the text `The store refused the change.` are the same as for the change tools). The part is `codeParts[target]` (default `{ workbench: 'code', product: 'product-code' }`). The input holds only the files whose text differs from the part. No file differs: no input, the result `{ ok: true, unchanged: true }`. The tool does not wait for the file write: the storage writes the files, and the watches reload (#1013). One input holds the code and the sidecar, so a rewind never gives the code with no sidecar.

### D2. The check comes first, with the state

The order of a write: name, target, folder, part, refusals of D4, the sidecar (D3), `checkSizes`, the check, the hold (`holdBeforeSubmit`), the second read, then the input. The check is `checkCode` with `files.folder` of the target, `files.texts` = each file of the role in the part (the file name as the key), and the sidecar text of D3. So the second script of one component type and an import of a helper use the state. A problem gives an error result with `value: { ok: false, passes: false, problems, more, warnings }` and the text of "Examples". A `CodeCheckError` or a `FolderError` of the check gives its message, as `checkScript` does, and no input. Warnings of the generator do not stop a write.

The second read: after the hold and the `isOpen` check, and with no `await` before `port.submit`, the tool reads the part again. When the text of a written path (the code file or the sidecar) differs from the text of the first read, the tool sends no input and gives `The script <name> changed while the check ran, so it was not written. Read it again, and keep each hand edit.` (or `The view <name>`). `submit` of `change.ts` gets an optional `verify` callback at that point.

`checkScript` and `checkView` use the same function for the sidecar text and the texts (Task 2), so a check and a write of the same code give the same result.

### D3. The sidecar

`checkSidecar(kind, part sidecar text, argument)` gives the sidecar text of the check. `checkScript`, `checkView`, and the write use it.

- Argument `sidecar`: the parsed part sidecar (`{}` when there is none or it does not parse) with its other keys kept (for example the stored wish of #878), `kind: 'react'` for a view, `componentType` of the argument, and `props` only when the argument has `props`. The `props` of the part never go to the check with an argument, so the check makes a new map from the labels, as `checkScript` of main does.
- No argument: the part sidecar text as it is. With no part sidecar: the error of `checkScript` (`The <script|view> <name> has no sidecar. …`), and no check.

The written sidecar is the object of the check with `props` (the argument, or the `props` of the check). The input holds no sidecar when one of these is true: no argument and a part sidecar with `props`; an argument whose written object equals the parsed part sidecar (deep equal). So a sidecar that does not change keeps its text. Otherwise the text is `JSON.stringify(object, null, 2) + '\n'`, keys in the order `kind`, `componentType`, `props`, then the others.

A sidecar with a prop map makes the generator write no prop map, so a write gives no second input of the storage. The generated types are not state (decision 4 of #875): `keepViewTypesCurrent` writes them for a workbench view, and the result of the write holds `types` for the agent. A written product script or view has no `.gen.ts` file until a person runs `generate` (#733, #859); the load does not need it.

### D4. Refusals before the input

1. Name (`isCodeName`), product, folder: the texts of `readScript` (`read-code.ts`).
2. Folder only read: `TargetFolders.readOnly` holds the role. `start.ts` gives `readOnly: ['views']` for the workbench when `writeViews` is `false`. The launcher test (`workbench-archive/src/launcher/workbench.test.ts`) already asserts `writeViews: false` for `wishem workbench`.
3. Case: a file of the part whose lower-case name equals the lower-case name of a written file, and is not that name.
4. A foreign path: a written file name for which `lstat` finds an entry on the disk (a file, a link, also a broken link, a folder, a FIFO, or a socket) and that the part does not hold, for example a link or a file that the storage did not take. A link out of the folder is the same refusal. Text: `The file scripts/Leak.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the script Leak was not written. Remove or rename the file, and write the script again.`
5. A helper: the part has `<name>.ts` (or `<name>.tsx`) and no sidecar of that name. Text: `The file Util.ts is a helper file (it has no sidecar), so the script Util was not written.` (or `the view`).

### D5. Reads from the state

`readScript`, `readView`: the texts of the part. The errors stay: the name, no product, no folder (`context.folders` decides that the role exists), `The <label> <name> does not exist: the <folder> folder has no file <file>.` A target whose code part is not in the joined state: `The <target> keeps no code in the state.` `checkScript` and `checkView` with no code part give the same text. `query` and `sidecarWarnings` of `definitions.ts` (the warnings of `removeComponentType` and `removeField`): `readCodeSidecars(part)` replaces `readTargetFolders`: the same entries and the same warning texts, from the `scripts/*.script.json` and `views/*.view.json` of the part. `readTargetFolders` and `readCodeFile` stay only where a check needs the disk.

### D6. The warning of a hand edit

`lastCodeChange(inputs, part, paths)` walks the record of the hub (`hub.record()`, given as `ToolContext.record`) from the end. A `hub/rewind` with the target `t` makes the walk go on at the input `t`. The first `<part>/set-files` that names one of the paths gives the source and the `seq`. A source that starts with `wish-` is `wish`; each other source is `person` (the code storage, and the generator through the storage). `start` means "no such input in the record" (the record can lose its first inputs, `DEFAULT_RECORD_LIMIT`). The record of a run ends with the process, so after a restart each file is `start`. `design-record.md` has the reason (R12).

### D7. An undo of a wish

An undo is a rewind to the `seq` before the first input of the wish (#876 sends it). The code storage restores the files, removes a file that a write added, and keeps the replaced hand edits. Each path that a write names was state at that position, or had no file on the disk (D4 item 4 refuses a foreign path), so one undo removes each change of the wish. This change adds no code to the storage; the joined test guide proves the sequence.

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
// src/tools/change.ts: submit(..., options?: { verify?: () => ToolResult | undefined }): an error result of verify sends no input.
// src/tools/schemas.ts: writeScriptSchema and writeViewSchema are the schemas of checkScript and checkView.
// src/tools/code-state.ts (new):
export const codeTexts: (part: CodePart, role: CodeRole) => Record<string, string>
export const checkSidecar: (
  kind: 'script' | 'view',
  partSidecar: string | undefined,
  argument: { componentType: string; props?: Record<string, string> } | undefined,
) => string | undefined
export const readCodeSidecars: (part: CodePart) => FolderContents
export const lastCodeChange: (
  inputs: readonly RecordedInput[],
  part: string,
  paths: readonly string[],
) => { changedBy: 'wish' | 'person' | 'start'; seq?: number }
```

The result of a write: `{ ok: true, seq, files: string[], props, warnings, types? }`, or `{ ok: true, unchanged: true, props, warnings }`. The result of a read adds `changedBy` and `warnings` to `{ name, code, sidecar }`.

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

No change of the C4 context or container level. Task 3 changes the text of the tool server in `docs/architecture/README.md` and `render.mjs` (the reads come from the state), and runs `render.mjs --check`.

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

- Only a wish session sends `set-files` of a tool, and a call needs the token of an open wish session, with the rules of #874. The link still refuses `set-files` from each link client (#1013 D7).
- A tool writes only `<name>.ts`, `<name>.tsx`, and the sidecars, with the rule of names, so a write never names a generated file, a test file, a hidden file, or a sub-folder. A tool refuses a helper file (a code file with no sidecar, D4 item 5).
- The check runs no code, and its limits stay (#1014). A file that is not state is never written or replaced through a tool (D4).
- Open risk, not changed here: written code runs with the limits of a hand-written script (#843, #845; network until #911, which is deferred and does not hold this change). A written view runs in the page with the reach of a hand-written view.

## Failure Modes

| Failure                                        | Behavior                                                    | Recovery                      |
| ---------------------------------------------- | ----------------------------------------------------------- | ----------------------------- |
| The check finds problems or ends at a limit    | Error result, no input                                      | The agent corrects the code   |
| The hub refuses the input (limits of the part) | `The store refused the change.` with the problems           | A smaller part                |
| The session closes during the check            | `The wish session is closed.`, no input                     | None                          |
| The workbench stops                            | `NOT_RUNNING` text, no input                                | None                          |
| A hand edit of the same file during the check  | The second read refuses the write (D2), no input            | The agent reads again         |
| A hand edit of the same file in the same 50 ms | The storage takes the hand edit as a newer input (#1013)    | The record has both; a rewind |
| The storage cannot write the file (`ENOSPC`)   | The state has the code, the file does not; one line (#1013) | The next change or a rewind   |
| A reload of the new code fails at run time     | The construct pauses, as for a hand edit                    | A rewind, or a new write      |
| The same write again                           | `unchanged: true`, no input: idempotent                     | None                          |

A write is idempotent: a second call with the same arguments sends no input.

## Package Impact

| Package                            | Published | Bump  | Why                                                     |
| ---------------------------------- | --------- | ----- | ------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | `writeScript`, `writeView`, reads from the state, guide |
| `@thrashplay/wishem-workbench-app` | private   | minor | The tool server gets the views folder that is only read |
| `@thrashplay/wishem`               | private   | patch | Dependent: the installed workbench has the write tools  |

No breaking change: each package is private.

## Open work in the same files

#901 is on `main` and merged into the branch. Keep its code where both changes meet: `TOOLS` of `mcp.ts` puts `writeScript` and `writeView` after `checkView` and before `addComponentType`; `query` keeps the assets and changes only the source of the scripts and views. `design-record.md` lists each shared file.

## Issues of the same files

Not fixed here: #1137, #1065, #979, #941 (`design-record.md` has the reasons), and #1063 and #1039 (an e2e server or a browser run that a cut or a timeout leaves: the mode `--write-tools` has the same risk). #911: see "Security".

## The test guide

Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. `T` is `nodejs/wishem/workbench-app/.e2e-write-guide` with `T/model` and `T/scripts` (copies of `sample-product`), and `T/views` (`sample-product/views/react` with no test file). Each result is the result after the change. `SEND` and `MARK` are the commands of the test guide of #1013 (`openspec/changes/archive/2026-12-03-1013-code-in-state/design.md`). `CALLS <file>` is `node scripts/call-tools.ts --product T/model --product-scripts T/scripts --product-views T/views --calls <file>` in `nodejs/wishem/workbench-app` (absolute paths). The files are in `tests/fixtures/write-tools/`.

1. `CALLS write.json`, and open the page. The calls: `writeScript` `Count` with `+ 10`; a `writeScript` of `Color` that does not pass; `writeScript` `Hold` for `Sprite` with no `props`; `writeView` `Count` with `Total`; `writeView` `Pulse` for `Image` with a `sidecar`. Lines: `call 1 writeScript: ok` with its `seq` `S`; `call 2 writeScript: error: The check found problems, so the script Color was not written. - Color.ts:` with `TS2322` on the same line (`call-tools.ts` joins the lines of a text); `ok` for calls 3, 4, and 5; `wishem: the calls are done`. `Color.ts` does not change. `T/scripts/Hold.script.json` has `props` with `image`. `T/views/Pulse.tsx` and `T/views/Pulse.view.json` exist, and `Pulse.view.json` has `kind: "react"`, the component type of `Image`, and `props` with `bytes`. The page shows `Total`. Let `P` be `S - 1`.
2. `SEND '{"type":"constructs/start","payload":{"construct":"play"}}'`: after the line `construct play runs`, `play` counts by 10.
3. Edit `T/scripts/Count.ts` by hand: `+ 10` to `+ 100`. The line `construct play: the scripts are loaded again (version <n>): Count` (only the changed scripts; Task 3.1 records the real line), and `play` counts by 100. Let `H` be the `seq` of a `MARK`.
4. `SEND '{"type":"hub/rewind","payload":{"seq":P}}'`. `diff` of `T/scripts` and `T/views` with their sources shows no difference except the test files that `T/views` does not have, and `Hold.ts`, `Hold.script.json`, `Pulse.tsx`, and `Pulse.view.json` do not exist. The line `wishem: product: the rewind replaced hand edits of scripts/Count.ts …`, and the line `wishem: construct play stopped`, because `P` is before the start of `play` in step 2. The page shows `Count`. `SEND '{"type":"constructs/start","payload":{"construct":"play"}}'`: `play` starts at the count 0 and counts by 1. Then a rewind to `H`: `Count.ts` has `+ 100`, `Hold.ts` exists, the page shows `Total`, and the lines `wishem: construct play stopped` and `wishem: construct play runs, link at …` (the state of `H` has `play` running). Then a rewind to `P` again.
5. Stop with Ctrl+C (exit code 0, no process left). Run `CALLS read.json`: `readScript` of `Count` gives the first text and `changedBy: "start"`, and `query` gives no script `Hold`.
6. By hand: `ln -s /etc/hostname T/scripts/Leak.ts`, and `CALLS leak.json`: the start stops with exit code 1 and the line `wishem: the product scripts are not correct: Leak.ts: the file is not state: it is not a regular file`. No call runs, the link does not change, and `Leak.script.json` does not exist. Remove the link. The refusal of the tool for a link that is made after the start has only the automated form (`start.write-tools.guide.test.ts`, "step 6: a path that was not state").
7. The installed workbench: the test `start.write-tools.test.ts` starts `startWorkbench({ writeViews: false })`; `writeView` of `AppBar` for the workbench gives the error of a folder that is only read, and no file changes. By hand: `wishem workbench` gives the same result only through a wish session (#876).

Automated forms (Task 3): steps 1 to 6 in `src/start.write-tools.guide.test.ts` (real processes; the test starts `play` before the writes, so it also sees the reload of each write, and it calls `readScript` after the hand edit of step 3: `changedBy: "person"` and the warning; with the foreign path of step 6 after an `onCodeSync` that holds the link; hold points: `onCodeSync`, `applied` events, and lines), the page of steps 1 and 4 in `tests/write-tools.guide.spec.ts` (Playwright), and step 7 in `src/start.write-tools.test.ts` (Task 1).
