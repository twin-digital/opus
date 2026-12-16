# Design

## Context

- The tab `Code` of `ComponentTypePanel` (`workbench-app/src/components/ComponentTypePanel.tsx`) shows `info.code` in a `pre` with `max-h-80`. #1640 (plan merged, not applied) changes it to `files`, `file`, `onFile`, and `markedLine` (its design D8 and its Interfaces). This change builds on that shape. The apply starts after #1640 is merged.
- The page reads the code part with `usePart(port, 'product-code' | 'code')` in `ComponentTypeTool`, and sends inputs through the link with `sendInput`. The code check (`createCodeChecker`, `checkCode`) runs in a child process of the tool server, in Node.js. The page cannot run it.
- `write()` of `agent/src/tools/write-code.ts` resolves the target, refuses a read-only folder, a case clash, a file that is not in the state, and a helper file, runs `checkSizes` and `checkCode`, checks for a hand edit after the check, and sends `codeInputs(part).setFiles(files)` with `submit()` of `tools/change.ts`.
- `lastCodeChange` (`tools/code-state.ts`) gives `changedBy: "wish"` only for a source that starts with `wish-`. `laterChanges` of `runner/undo.ts` counts each code input of another source as a later change of a wish.
- The routes `/@wishem/secrets` and `/@wishem/session/errors` are vite plugins in `workbench-app/scripts/` that accept only the origin of the page (`createSessionRoutes`, `readBody`, `answer`).
- `Page` keeps the open panel in `open` and closes it through `onOpen(undefined)`. #1640 adds a close for a go-to.

## Goals / Non-Goals

**Goals:** see proposal.md. One save path for the page, with the check of the agent and the input of the code part.

**Non-Goals:** a check while the person types, completion, a rename of a symbol, `New script` and `New view` (#1667), an editor for a helper file, a sidecar, a model file, or the code of the workbench target.

## Decisions

### D1: The editor is CodeMirror 6

Packages: `@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/lang-javascript`, `@codemirror/lint`, and `@lezer/highlight`, each in the catalog at the newest 6.x that `minimumReleaseAge` permits. Each package and each package that they pull in (`@lezer/*`, `crelt`, `style-mod`, `w3c-keyname`) is MIT. A minified bundle of the set is 461 KB, 155 KB with gzip (measured 2026-12-12 with esbuild). The workbench is a local page, so the editor loads with the page, with no lazy load. The content is a `contenteditable` with `role="textbox"` and `aria-multiline`; the gutters are `aria-hidden`. Tab indents through `indentWithTab`; Esc, then Tab within 2 seconds, moves the focus out (the tab focus mode of `@codemirror/view`). Alternatives: Monaco (above 2 MB, web workers, a weak screen-reader story in a small panel) and a `textarea` (no line marks, no syntax). Detail in design-record.md.

### D2: The save of a person is `ToolServer.saveCode`

The tool server holds the one checker of the workbench, so the save is a member of `ToolServer`. `saveCode` attaches one hub port `{ id: 'code-editor', kind: 'input' }` at the start of the tool server and closes it in `close()`. It lives in the new file `agent/src/tools/save-code.ts`, with the shared parts of `write()` moved to functions that both use (the target, the folder, the case clash, the helper file, the check call). It writes only the code file, never the sidecar, and applies no rule of the stored wish: a save of a person is a hand edit, like an edit in a text editor. The source `code-editor` does not start with `wish-`, so `readScript` gives `changedBy: "person"`, and an undo of a wish counts the save as a later change. Alternative: the page sends `code/setFiles` through the link with no check. Rejected: the issue needs the check of the agent.

### D3: The outcomes of a save

In order: a path that does not match `^(scripts/[A-Za-z][A-Za-z0-9]*\.ts|views/[A-Za-z][A-Za-z0-9]*\.tsx)$` → `refused` `<path> is not a script or a view of a component type.`. A closed tool server → `refused` `The workbench is stopping, so the code was not saved.`. The resolve, read-only, no code part, case clash, and helper-file refusals of `write()` (`prepareFiles`) → `refused` with the same texts. No valid sidecar in the state → `refused` `<path> is not a script or a view of a component type.`. The state text differs from `base` → `changed`. `checkSizes` throws → `refused` with its text. `checkCode` throws `CodeCheckError` with the reason `closed` → `refused` `The workbench is stopping, so the code was not saved.`; with another reason → write, `checkNote` = the error message. After the check, the state text differs from `base` → `changed`. `code` equals the state text → `unchanged`. Else `submit()` through the port `code-editor`; a refusal maps to `refused` with the texts of `submit()`. A save with problems writes (the issue: a person can stop and continue later).

### D4: The route `POST /@wishem/code/save`

`workbench-app/scripts/code-routes.ts` holds `createCodeRoutes(save, options)` and `codePlugin(save, options)`, in the pattern of `session-routes.ts`: only the exact origin and host of the page, `POST` only, `readBody` with a limit of 2 MiB (the code limit is 256 KiB; JSON escapes can grow a text up to 6 times), a body with `target` (`product` or `workbench`), `path`, `code`, `base` (each a string). It answers 200 with the `SaveCodeOutcome` as JSON. `start.ts` adds `codePlugin((args) => tools.saveCode(args), { pageOrigin })` next to `sessionPlugin`.

### D5: `CodeEditor`

`workbench-app/src/components/CodeEditor.tsx` wraps one `EditorView`. The owner gives an `EditorState` (so each file keeps its undo, D6) and gets each new state through `onChange`. Extensions: `lineNumbers`, `history`, `drawSelection` (no cursor blink), `indentOnInput`, `bracketMatching`, `syntaxHighlighting` with a `HighlightStyle` of tokens (D11), `javascript({ typescript: true, jsx })`, keymaps (`Mod-s` → `onSave`, `indentWithTab`, `historyKeymap`, `defaultKeymap`), `lintGutter`, `EditorView.contentAttributes` `{ 'aria-label': 'Code of <path>' }`, and a line decoration of the marked line. Problems go in through `setDiagnostics` (from 1-based line and column to positions; a line past the end goes to the last line). `markedLine` scrolls with `EditorView.scrollIntoView(pos, { y: 'center' })`. The panel of the tab `Code` also has a `keydown` handler: `Mod-s` calls `preventDefault`, and it saves when the selected file is editable and no save runs. So Ctrl+S never opens the save dialog of the browser, also with the focus on `File` or `Save`.

### D6: The drafts of the tab

`workbench-app/src/tools/code-drafts.ts` holds the drafts of one open panel: for each path, `{ base, state, problems?, more?, note? }`. `base` is the text of the file at the load or at the last save. A file is dirty when `state.doc.toString() !== base`. `ComponentTypeTool` keeps the drafts in a ref with a version counter, so a change of the file or of the tab keeps them, and the close of the panel drops them.

### D7: A change of the file outside the editor

At each new text of the code part for a path with a draft: when the draft is clean, the tool makes a new state with the text (the undo history starts again) and sets `base`. When the draft is dirty and the text differs from `base`, the tool sets `outside: path` and the tab shows the message of the spec. `Keep my text` sets `base` to the new text. `Load the file` makes a new state with the new text. An outcome `changed` of a save sets `outside` the same way. A save that is `saved` or `unchanged` sets `base` to the saved text, so the echo of the part makes no message.

### D8: The check before a close

`ComponentTypeTool` gets `onClose: () => void` in place of `onBack`. Each close of the panel goes through `requestClose`: with no dirty draft, it calls `onClose`; else the panel shows the check (a `Callout` `warning` below `Back to the product panel`, in the pattern of the remove check of `TypeHeader`) and keeps the close in a ref. `Leave` runs it; `Cancel` removes the check and moves the focus back to the control that asked. `Page` closes the panel only through this path: `Back to the product panel` and each close of `Page` (the go-to of #1640) call `requestClose(next)` through a ref that `ComponentTypeTool` registers (`closeGuard` prop: `{ current?: (next: () => void) => void }`). While a draft is dirty, a `beforeunload` listener calls `preventDefault()`.

### D9: The height

The tab `Code` is a flex column. The editor has `min-height: calc(15 * line height + padding)` and `flex: 1`. The panel section and the tab panel become flex columns that fill the region below the stage, so the editor takes the free height. When the free height is below 15 lines, the region scrolls.

### D10: The read-only files

A sidecar, any file of the workbench target, and each file that D3 refuses show in the read-only region of #1640, with no `Save`.

### D11: The theme

`EditorView.theme` and `HighlightStyle.define` use `var(--color-*)` of the tokens of the catalog spec, so the theme follows `ThemeScope` in light and dark with no second theme. No new token.

## Interfaces

### `agent`

```ts
// src/tools/save-code.ts (new), exported from the root entry
export interface SaveCodeArgs {
  readonly target: Target
  readonly path: string
  readonly code: string
  readonly base: string
}
export type SaveCodeOutcome =
  | { status: 'saved'; seq: number; problems: CodeProblem[]; more: number; checkNote?: string }
  | { status: 'unchanged'; problems: CodeProblem[]; more: number; checkNote?: string }
  | { status: 'changed'; text: string }
  | { status: 'refused'; text: string }
export const CODE_EDITOR_SOURCE = 'code-editor'

// src/tool-server.ts
export interface ToolServer {
  // ...each member that exists
  saveCode(args: SaveCodeArgs): Promise<SaveCodeOutcome>
}
```

### `workbench-app`

```ts
// scripts/code-routes.ts (new)
export const CODE_SAVE_PATH = '/@wishem/code/save'
export const createCodeRoutes: (
  save: (args: SaveCodeArgs) => Promise<SaveCodeOutcome>,
  options: { pageOrigin: () => string },
) => (request: IncomingMessage, response: ServerResponse) => Promise<boolean>
export const codePlugin: (save: ..., options: ...) => Plugin

// src/tools/save-code.ts (new): the page side
export const saveCode: (args: SaveCodeArgs, fetcher?: typeof fetch) => Promise<SaveCodeOutcome>
// a network fault or a status that is not 200 → { status: 'refused', text: 'The workbench did not answer.' }

// src/components/CodeEditor.tsx (new)
export interface CodeEditorProps {
  path: string
  state: EditorState
  onChange: (state: EditorState) => void
  onSave: () => void
  problems?: readonly CodeProblem[]
  markedLine?: { line: number; severity: ProblemSeverity }
}
export const createEditorState: (path: string, text: string) => EditorState

// src/tools/code-drafts.ts (new)
export interface CodeDraft {
  base: string
  state: EditorState
  problems?: readonly CodeProblem[]
  more?: number
  note?: string
}
export const isEditable: (target: 'product' | 'workbench', path: string, code: CodePart) => boolean
export const isDirty: (draft: CodeDraft) => boolean

// src/components/ComponentTypePanel.tsx: new props beside the props of #1640
export interface CodeEditProps {
  draft?: CodeDraft            // with a value, the file shows in CodeEditor
  dirty: readonly string[]     // the paths with text that is not saved
  saving: boolean
  status?: string              // the status line
  outside?: string             // the path of the message of D7
  leaveCheck?: readonly string[] // the paths that the check names
  onChange: (state: EditorState) => void
  onSave: () => void
  onKeep: () => void
  onLoad: () => void
  onLeave: () => void
  onStay: () => void
}

// src/tools/ComponentTypeTool.tsx
export interface ComponentTypeToolProps {
  // ...each prop that exists, with onBack renamed onClose
  closeGuard: { current?: (next: () => void) => void }
}
```

## Data model

No persisted schema changes. New domain types: `SaveCodeOutcome` (agent) and `CodeDraft` (page).

```mermaid
classDiagram
  class CodeDraft { base: string; state: EditorState; problems?; more?; note? }
  class SaveCodeOutcome { status }
  class CodeProblem { file; line?; column?; code?; message }
  CodeDraft --> "0..*" CodeProblem
  SaveCodeOutcome --> "0..*" CodeProblem
```

```mermaid
stateDiagram-v2
  [*] --> Clean: load
  Clean --> Dirty: key
  Dirty --> Clean: undo to base
  Dirty --> Saving: Save or Ctrl+S
  Saving --> Clean: saved or unchanged
  Saving --> Dirty: refused
  Saving --> Outside: changed
  Dirty --> Outside: file changes
  Outside --> Dirty: Keep my text
  Outside --> Clean: Load the file
  Clean --> Clean: file changes (new text)
```

## The flow

```mermaid
sequenceDiagram
  participant P as Page (tab Code)
  participant R as Route /@wishem/code/save
  participant T as ToolServer.saveCode
  participant C as Checker process
  participant H as Hub
  participant S as Code storage
  P->>R: POST {target, path, code, base}
  R->>T: saveCode(args)
  T->>H: read code part (base check)
  T->>C: checkCode(kind, name, code, sidecar)
  C-->>T: problems
  T->>H: read code part (base check)
  T->>H: code/setFiles {path: code} (source code-editor)
  H->>S: write the file
  H-->>P: new code part (link)
  T-->>R: {status: saved, seq, problems}
  R-->>P: 200 JSON
  Note over T,C: check error (time, busy) → write, checkNote
  Note over T,H: base differs → {status: changed}, no input
```

## Failure modes

| Failure                                                  | Behavior                                                                                        | Recovery                                    |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------- |
| The check stops (time, memory, busy, files, failed)      | Code written, `checkNote` in the status line                                                    | Save again later                            |
| The tool server closes                                   | `refused`, nothing written                                                                      | None needed                                 |
| A wish or a text editor writes the file during the check | `changed`, nothing written, message of D7                                                       | `Keep my text` and save, or `Load the file` |
| Two saves at once                                        | The page sends one at a time (`Save` disabled); a second tab gets `changed` from the base check | As above                                    |
| The hub or the store refuses                             | `refused` with the problems                                                                     | Change the text                             |
| The route gets no answer (network)                       | `refused` `The workbench did not answer.`; text kept                                            | Save again                                  |
| A save of the same text                                  | `unchanged`, no input                                                                           | None                                        |

A save is not idempotent across a change of the file: the base check prevents a write over a change that the person did not see.

## Examples

Request and answer of a save with a problem:

```http
POST /@wishem/code/save
Origin: http://127.0.0.1:5173
{"target":"product","path":"scripts/Count.ts","code":"...const n: number = 'a'...","base":"...old text..."}

200 {"status":"saved","seq":42,"problems":[{"file":"Count.ts","line":4,"column":7,"code":"TS2322","message":"Type 'string' is not assignable to type 'number'."}],"more":0}
```

A sidecar path: `200 {"status":"refused","text":"scripts/Count.script.json is not a script or a view of a component type."}`. A foreign origin: `403 {"error":"The request is not from the page of the workbench."}`.

## UI

Option: CodeMirror in the region of the read-only code of #1640, with the controls below it. No new token; existing components `Button`, `Badge`, `Callout`, `Select` (of #1640).

```
┌─ Component type Counter ─ Wish | Code ─────────────────────────────────┐
│ ┌ Leave with text that is not saved? ───────────────────────────────┐  │ (only on a close)
│ │ scripts/Count.ts has text that is not saved.   [Leave] [Cancel]   │  │
│ └───────────────────────────────────────────────────────────────────┘  │
│ File [scripts/Count.ts (not saved) ▾]                                   │
│ scripts/Count.ts  [NOT SAVED]                                           │
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │  1  export default {                                               │ │
│ │  2    tick(ctx) {                                                  │ │
│ │▌ 4      const n: number = 'a'   (wavy underline)                   │ │
│ │ ... at least 15 lines, the free height                             │ │
│ └────────────────────────────────────────────────────────────────────┘ │
│ Ctrl+S saves. Esc, then Tab, leaves the editor.                         │
│ [Save]  Saved. The check found 1 problem.                               │
│ Problems of the last save                                               │
│ - Line 4, column 7: TS2322 Type 'string' is not assignable to ...       │
│ ┌ scripts/Count.ts changed outside the editor. ──────────────────────┐ │ (only D7)
│ │ [Keep my text] [Load the file]                                      │ │
│ └─────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
```

- States in the style guide (group `type-panel`): see the catalog spec. Light and dark.
- Narrow (320 pixels): the editor scrolls across inside its border; `Save` and the status line wrap.
- Keyboard: `File`, the editor (Tab indents; Esc, then Tab, leaves), `Save`, then the buttons of the message. The status line is `role="status"`. The leave check moves the focus to `Cancel`.

## Package Impact

| Package                              | Published | Bump  | Why                                             |
| ------------------------------------ | --------- | ----- | ----------------------------------------------- |
| `@thrashplay/wishem-agent`           | private   | minor | `ToolServer.saveCode`                           |
| `@thrashplay/wishem-workbench-app`   | private   | minor | the editor, the route, the check before a close |
| `@thrashplay/wishem`                 | private   | patch | depends on workbench-app and agent              |
| `@thrashplay/wishem-three-renderers` | private   | patch | depends on workbench-app                        |
| `@thrashplay/wishem-docs-check`      | private   | patch | depends on workbench-app and agent              |

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test of the base check holds the save after the check with the option `holdBeforeSubmit` of the tool server, or with a checker of tests that waits.
- A test of a key in CodeMirror uses the real `EditorView` in jsdom or the browser, not a mock of CodeMirror.

## The test guide

The section `Change the code of a component type` of `docs/milestones/manual-game-creation-r1.md` gives these steps; the automated test is `workbench-app/tests/code-edit.guide.spec.ts` (project `code-edit`, mode `--code-edit` of `e2e-server.ts`: the folders of `--type-edit`, with the sample product). Each wait 10 s (expected 2 s); timeout 90 s.

1. Open the panel of `Counter`, select `Code`: the editor shows `scripts/Count.ts`; at 1440 by 900, the box of `.cm-editor` is in the viewport and its height is at least 15 times `view.defaultLineHeight` (AC 9). `Count.ts` has 5 lines, so the test does not count `.cm-line` elements.
2. Change the number that `Count` adds to 2, press Ctrl+S: `Saved.`; the file on the disk holds the change; the count of the stage grows by 2 at each tick in a run (AC 1, 5).
3. Select the view file in `File`, change a text, save: the stage shows the new text (AC 2).
4. Write a type error, save: the line has a mark, the list has the row, the file holds the text (AC 3). With #1642, the problems panel has the row.
5. Remove a closing brace, save: the file holds the text, the line has a mark, `Back to the product panel` responds (AC 4).
6. Type one key, press `Back to the product panel`, press `Cancel`: the panel and `Not saved` stay; press it again and `Leave`: the panel closes (AC 6).
7. Type one key, write the file with `fs.writeFile`: the message shows; `Load the file` shows the new text; repeat with `Keep my text` and save: the file holds the text of the editor (AC 7).
8. Send a wish of the scripted adapter that writes `Count.ts`, then `Undo last wish`: the editor shows the text from before the wish; a rewind of the link does the same (AC 8).
9. With the keyboard only: Tab to the editor, type, Ctrl+S, Esc, Tab: the focus is on `Save`; axe finds no violation in the tab `Code` (AC 10).
10. The style guide: `test:ui --project=style-guide --grep "type-panel"` (AC 11).

## Risks / Trade-offs

- [A save that bypasses the stored-wish rules] → A save of a person is a hand edit by design; the agent sees `changedBy: "person"`.
- [CodeMirror adds 155 KB gzip to the page] → A local page; no lazy load. Measure the bundle in Task 3.
- [A screenshot of a blinking cursor] → The cursor of each editor does not blink (`drawSelection({ cursorBlinkRate: 0 })`), so a specimen is stable and the app and the style guide show the same editor.
- [#1640 changes before its apply] → Task 4 starts after #1640 is merged and uses its merged props; a difference is a stop for a ruling.

## Migration Plan

None. A new route, a new member of `ToolServer`, and new UI. Rollback is a revert.
