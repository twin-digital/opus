# Design

## Context

- The tab `Code` of `ComponentTypePanel` (`workbench-app/src/components/ComponentTypePanel.tsx`) shows `files` from `codeFiles` (`problem-place.ts`) in `CodeFile`. With no file it shows the `ZeroState` `This type has no script. Make a wish in the tab Wish to make one.` `ComponentTypeTool` keeps the drafts of the editor (#1662) and saves through `saveCode` (`src/tools/save-code.ts`) and the route `POST /@wishem/code/save` (`scripts/code-routes.ts`), which calls `ToolServer.saveCode` (`agent/src/tools/save-code.ts`).
- `saveCode` writes only the code file of a script or view that has a sidecar. It never writes a sidecar. Its inputs go through the hub port `code-editor` of the tool server.
- `prepareFiles` and `runCheck` of `agent/src/tools/write-code.ts` give the target folder, the case clash, the file on the disk that is not state, the helper file, and the check. `checkCode` makes the generated types of a sidecar in memory, also the prop map of a sidecar with no `props`.
- `newPropMap`, `propNames`, and `fieldName` of `core` (`prop-names.ts`) make prop names from labels. `SCRIPT_RESERVED_PROP_NAMES` (`scripts`) and `RESERVED_PROP_NAMES` (`renderer-react`) are the reserved names.
- The keeper of #859 (`keepViewTypesCurrent` of `workbench-app/scripts/start.ts`, `types: false` for the product) writes the prop map of each product view sidecar that has no `props`. No generated types file of a product view is on the disk (#733).
- `lastStep` of `agent/src/changes/last-step.ts` joins the inputs of one source that is not a page source into one change step. `code-editor` is such a source now.

## Goals / Non-Goals

**Goals:** see proposal.md. One write path for new code and new props, on the tool server, with the check and the code part.

**Non-Goals:** a removal or a rename of a script or a view, more than one script or view of a type, a helper file, new code of a workbench type, an editor for a sidecar.

## Decisions

### D1: The tool server writes the new files

`ToolServer.newCode` and `ToolServer.addProps` live in `agent/src/tools/new-code.ts`, next to `saveCode`, with the same context (`SaveCodeContext`) and the port `code-new`. The tool server has the model, the checker, and the code part, so the prop map and the template come from the definition that the check also reads. Each call sends one input `code/setFiles`. Both are for the product only: the args have no `target`. Alternatives in design-record.md.

### D2: The templates

`agent/src/tools/code-templates.ts` makes the text. The issue placed the templates in `workbench-app`; they are in `agent` because the tool server makes the prop map and checks the code.

Script (name `Player`):

```ts
import type { Handlers } from './Player.script.gen.js'

export default {
  start: () => undefined,
} satisfies Handlers
```

View (name `Player`, label `Player`, props `x` and `score`, both `number`):

```tsx
import type { Props } from './Player.view.gen.js'

const View = (props: Props) => (
  <div>
    <p>{'Player'}</p>
    <p>
      {'x'}: {String(props.x ?? '')}
    </p>
    <p>
      {'score'}: {String(props.score ?? '')}
    </p>
  </div>
)

export default View
```

- Each text is a `JSON.stringify` string in braces, so a label with `<`, `{`, or a quote is safe. `props.<name>` is safe for a prop name that is a keyword (`class`). The constant is `View`, so a name such as `String` shadows nothing.
- The value expression by field type: `reference` and `reference-list`: `{props.n}`; `asset-list` and `component-list`: `{props.n?.join(', ')}`; `image-list`: `{props.n?.map((item) => item.image).join(', ')}`; each other type: `{String(props.n ?? '')}`.
- A type with no field gives `const View = () => (<div><p>{"<label>"}</p></div>)` and no import (an unused import is a check problem).
- Both templates import types from the generated file with `import type`. The check makes that file in memory, and Node.js and Vite remove a type import, so a missing file on the disk does not stop a run.
- A unit test checks each template with the real checker for a type with one field of each `FieldType`, and expects no problem.

### D3: The names of props

`addPropNames(map, fields, reserved)` (in `code-templates.ts`) gives the names for `newCode` (from `{}`) and `addProps` (from the map of the sidecar). For each field in the order of the definition: `fieldName(label)`; an empty name or a name that starts with a digit gives `{ ok: false, text: 'The field "<label>" gives no prop name. Rename the field.' }`; a reserved name or a name in the map gets the smallest number from 2 that is free (`lives2`). Reserved: `SCRIPT_RESERVED_PROP_NAMES` for a script, `RESERVED_PROP_NAMES` for a view. The generator refuses two fields with one name; these calls never write a map with a problem, so they add a number.

### D4: The prop map is in the input of the code

`newCode` writes the sidecar with its full map in the same input as the code, so one undo removes both, and the code check sees the map. The keeper of #859 then finds a map and writes nothing. It stays the path for a sidecar that a person writes by hand with no map.

### D5: The file name and the question

The page makes the name: `codeName(label)` splits the label at `/[^A-Za-z0-9]+/`, makes the first character of each part a capital letter, and joins the parts; an empty name or a first digit gives `undefined`. `nameInUse(code, folder, name)` is true when a key `<folder>/<file>` of the code part (no further `/`) has `file.split('.')[0].toLowerCase() === name.toLowerCase()`. A free name sends the call at once. Else the tab shows the question with the error line of the spec. `Create` checks the rule and `nameInUse` again before the send. The server checks the same rule, and also `codeEntryExists` for `<name><suffix>` of the code file and the sidecar on the disk; each gives `name-used`. A `name-used` outcome opens the question with its text.

### D6: The outcomes

`newCode` in order: a name that is not a code name → `refused` with the text of `write()`; `isOpen()` false → `refused` `The workbench is stopping, so the files were not written.`; no definition in the product model → `refused` `The component type <id> is not in the product.`; a script sidecar (or view sidecar) of the code part names the type → `refused` `The component type <label> has a script.` (`has a view.`); `nameInUse` or a file on the disk → `name-used` `The name <name> is in use in the <scripts|views> folder.`; `prepareFiles` refusal → `refused` with its text; `addPropNames` failure → `refused`; `runCheck` as in `saveCode` (`size` and `closed` refuse, other reasons write with `checkNote`); `isOpen()` false → stopping; `submit()` with `verify`: the code file and the sidecar are still not in the part, else `name-used`; a hub refusal → `refused` with the text of `submit()`.

`addProps` in order: a path that is not `^(scripts/[A-Za-z][A-Za-z0-9]*\.script\.json|views/[A-Za-z][A-Za-z0-9]*\.view\.json)$`, or not in the part → `refused` `<path> is not the sidecar of a script or a view.`; stopping; a text that is not a JSON object with a text `componentType`, or a `props` that is not an object of texts → `refused` `<path> is not a correct sidecar.` (no `props` counts as `{}`); no definition → `refused`; the fields of `fields` that the type has and the map does not name; none → `unchanged`; `addPropNames` failure → `refused`; the new text is `JSON.stringify(object, null, 2) + '\n'` with `props` in its place (or last when it was missing); `submit()` with `verify` that the sidecar text is the read text, else `refused` `<path> changed while the props were added. Try again.`

### D7: One change step for each input of `code-new`

`newCode` and `addProps` send their input through a second port of the tool server with the source `CODE_NEW_SOURCE` (`'code-new'`, in `agent/src/tools/new-code.ts`, exported from the root entry). `lastStep` treats `code-new` as a page source: the step is one input. So `Undo last change` after `New view` removes only the view, and after `Add to the prop map` removes only the new props. The saves of the editor keep the source `code-editor` and its step. The issue names `Undo last wish`; the new files are a change of a person, so the control is `Undo last change`.

### D8: Add to the prop map

The callout shows for the shown file only: the code file or the sidecar of a script or a view whose sidecar is in the part. `missingProps(code, shown, definition)` gives the sidecar path and the fields with no prop (a `props` that is missing counts as `{}`; a sidecar that is not correct gives no callout). One click sends `addProps({ path, fields })` with each of them.

### D9: The page

`ComponentTypeTool` keeps `making?: 'script' | 'view'`, `adding: boolean`, `question?: { kind, name, error? }`, `newStatus?: string`, and `opened?: string` (the path to show). After `made`, it sets `file` to `path`, the tab stays `Code`, and when the part holds the path it bumps `focusKey`, which `CodeEditor` turns into `view.focus()`. The question takes the focus in `Name` when it opens. `Cancel` and Esc close it and focus the button of its kind (a ref).

### D10: A file that leaves the code part (#2534)

At each new code part, the tool removes the draft of each path that the part does not hold, removes it from `outside`, and from `leaving`. So an undo or a rewind of a new file leaves no dirty path and no entry in `File`.

### D11: The routes

`createCodeRoutes(calls, options)` and `codePlugin(calls, options)` take `{ save, newCode, addProps }`. One guard (method, origin and host, `Content-Length`, `readBody`, 2 MiB) serves the three paths; each path has its own body parse. `POST /@wishem/code/new` takes `{ kind: 'script' | 'view', componentType: string, name: string }`. `POST /@wishem/code/props` takes `{ path: string, fields: string[] }` (at most 1000 items). `start.ts` passes `tools.saveCode`, `tools.newCode`, and `tools.addProps`.

### D12: The reload after a write of the views folder

The page server reloads the page after a new, removed, or changed product view file or view sidecar (`viewsListPlugin` of `scripts/start.ts`). The change keeps this reload. So `New view`, its undo, and `Add to the prop map` for a sidecar in `views/` reload the page.

- While the tab `Code` of a panel is open, `ComponentTypeTool` writes the sessionStorage key `wishem.codeTab`: `{ target, type, file?, status?, pending?, focus? }`. It removes the key when the panel closes or the tab `Wish` is selected. `file` is the shown file. `status` is the status line. `focus` is the path that gets the focus of the editor after the reload: a panel that starts from a key with `focus` gives the focus to that file when the part holds it, then removes `focus` from the key.
- Before the call of `newCode` with `kind` `view`, it writes `pending: { kind: 'view', path: 'views/<Name>.tsx' }` and `file: 'views/<Name>.tsx'`. Before the call of `addProps` with a path in `views/`, it writes `pending: { kind: 'props', path, fields }`. An outcome that arrives before the reload replaces `pending` with `status`.
- At its first render, `Page` takes `{ target, type }` of the key as `open`. `ComponentTypeTool` then starts on the tab `Code` with `file`, and shows `status`. With `pending`, when the part holds `path` (view) or the map holds a prop for each of `fields` (props), it shows `Made <path>.` or `Added to the prop map: <names>.`, and for a view it bumps `focusKey`. Then it removes `pending`.
- While a file has text that is not saved, `New view` and `Add to the prop map` for a sidecar in `views/` send nothing. The status line is `Not made. Save each file first: a new view reloads the page.` or `Not added. Save each file first: a change of a view sidecar reloads the page.` So the check before an unload never shows.

## Interfaces

### `agent`

```ts
// src/tools/new-code.ts (new), exported from the root entry
export type NewCodeKind = 'script' | 'view'
export interface NewCodeArgs {
  readonly kind: NewCodeKind
  readonly componentType: Id
  readonly name: string
}
export type NewCodeOutcome =
  | { status: 'made'; seq: number; path: string; problems: CodeProblem[]; more: number; checkNote?: string }
  | { status: 'name-used'; text: string }
  | { status: 'refused'; text: string }
export interface AddPropsArgs {
  readonly path: string // scripts/<name>.script.json or views/<name>.view.json
  readonly fields: readonly Id[]
}
export type AddPropsOutcome =
  { status: 'added'; seq: number; names: string[] } | { status: 'unchanged' } | { status: 'refused'; text: string }
export const newCode: (context: SaveCodeContext, args: NewCodeArgs) => Promise<NewCodeOutcome>
export const addProps: (context: SaveCodeContext, args: AddPropsArgs) => Promise<AddPropsOutcome>

// src/tools/code-templates.ts (new)
export const scriptTemplate: (name: string) => string
export const viewTemplate: (
  label: string,
  name: string,
  props: readonly { name: string; label: string; type: FieldType }[],
) => string
export const addPropNames: (
  map: Readonly<Record<string, Id>>,
  fields: readonly FieldDefinition[],
  reserved: readonly string[],
) => { ok: true; map: Record<string, Id>; names: string[] } | { ok: false; text: string }

// src/tool-server.ts
export interface ToolServer {
  // ...each member that exists
  newCode(args: NewCodeArgs): Promise<NewCodeOutcome>
  addProps(args: AddPropsArgs): Promise<AddPropsOutcome>
}
```

### `workbench-app`

```ts
// src/tools/code-tab.ts (new): readCodeTab(storage), writeCodeTab(storage, value), clearCodeTab(storage) for the key `wishem.codeTab`
// scripts/code-routes.ts
export const CODE_NEW_PATH = '/@wishem/code/new'
export const CODE_PROPS_PATH = '/@wishem/code/props'
export interface CodeCalls {
  save: (args: SaveCodeArgs) => Promise<SaveCodeOutcome>
  newCode: (args: NewCodeArgs) => Promise<NewCodeOutcome>
  addProps: (args: AddPropsArgs) => Promise<AddPropsOutcome>
}
export const createCodeRoutes: (calls: CodeCalls, options: CodeRoutesOptions) => (request, response) => Promise<boolean>
export const codePlugin: (calls: CodeCalls, options: CodeRoutesOptions) => Plugin

// src/tools/save-code.ts: the page side, with the NO_ANSWER rule of saveCode
export const newCode: (args: NewCodeArgs, fetcher?: typeof fetch) => Promise<NewCodeOutcome>
export const addProps: (args: AddPropsArgs, fetcher?: typeof fetch) => Promise<AddPropsOutcome>

// src/tools/new-code.ts (new)
export const codeName: (label: string) => string | undefined
export const nameInUse: (code: CodePart, folder: 'scripts' | 'views', name: string) => boolean
export const missingProps: (
  code: CodePart,
  shown: string | undefined,
  definition: ComponentTypeDefinition | undefined,
) => { sidecar: string; fields: readonly FieldDefinition[] } | undefined

// src/components/ComponentTypePanel.tsx
export interface NewCodeProps {
  script: boolean // show New script
  view: boolean // show New view
  making?: 'script' | 'view'
  question?: { kind: 'script' | 'view'; name: string; error?: string }
  status?: string
  missing?: { sidecar: string; labels: readonly string[] }
  adding: boolean
  onNew: (kind: 'script' | 'view') => void
  onName: (name: string) => void
  onCreate: () => void
  onCancel: () => void
  onAdd: () => void
}
// ComponentTypePanelProps gets `newCode?: NewCodeProps` (product types only)

// src/components/CodeEditor.tsx: CodeEditorProps gets `focusKey?: number` (a new value focuses the editor)
```

Callers: `ComponentTypeTool` gives `newCode` from `info` (`status === 'none'`, `views.length === 0`), the part, the definition, and the outcomes; `CodeFile` passes `focusKey` from `CodeEditProps.focusKey?: number`.

## Data model

No persisted schema changes. The sidecars keep their format. New types: `NewCodeOutcome`, `AddPropsOutcome` (agent), `NewCodeProps` (page).

```mermaid
classDiagram
  class NewCodeArgs { kind; componentType; name }
  class NewCodeOutcome { status }
  class AddPropsArgs { path; fields }
  class AddPropsOutcome { status }
  class CodeProblem { file; line?; column?; code?; message }
  NewCodeOutcome --> "0..*" CodeProblem
```

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Making: New script, name free
  Idle --> Question: name in use or no name
  Question --> Making: Create, name valid and free
  Question --> Idle: Cancel or Esc
  Making --> Opened: made
  Making --> Question: name-used
  Making --> Idle: refused (status line)
  Opened --> Idle: file in the editor, focus in the editor
```

## The flow

```mermaid
sequenceDiagram
  participant P as Page (tab Code)
  participant R as Route /@wishem/code/new
  participant T as ToolServer.newCode
  participant C as Checker process
  participant H as Hub
  participant S as Code storage
  P->>P: codeName(label), nameInUse
  P->>R: POST {kind, componentType, name}
  R->>T: newCode(args)
  T->>H: read product model and code part
  T->>C: checkCode(kind, name, template, sidecar)
  C-->>T: problems
  T->>H: code/setFiles {code, sidecar} (source code-new)
  H->>S: write the two files
  H-->>P: new code part (link)
  T-->>R: {status: made, seq, path, problems}
  R-->>P: 200 JSON
  Note over T,H: a file of the name arrives during the check → verify fails → name-used, no input
```

## Failure modes

| Failure                                       | Behavior                                                   | Recovery                 |
| --------------------------------------------- | ---------------------------------------------------------- | ------------------------ |
| The name is in use, also during the check     | `name-used`, nothing written, the question                 | Give a different name    |
| The check stops (time, busy)                  | Written, `checkNote` in the status line                    | Save in the editor later |
| The tool server closes                        | `refused`, nothing written                                 | None needed              |
| The sidecar changes during `addProps`         | `refused`, nothing written                                 | Press again              |
| The route gets no answer                      | `Not made.` / `Not added.` `The workbench did not answer.` | Press again              |
| A draft is not saved when New view is pressed | Nothing sent, `Not made. Save each file first: ...`        | Save, then press again   |
| Two presses                                   | The button is disabled while a call runs                   | None needed              |

`newCode` is not idempotent: a second call finds the files and gives `refused` (the type has a script) or `name-used`. `addProps` is idempotent: a second call gives `unchanged`.

## Examples

```http
POST /@wishem/code/new
Origin: http://127.0.0.1:5173
{"kind":"script","componentType":"ct_5b0d2c41-7f3e-4a8b-9c16-2e4f6a8d0b13","name":"Player"}

200 {"status":"made","seq":57,"path":"scripts/Player.ts","problems":[],"more":0}
```

A name in use: `200 {"status":"name-used","text":"The name HealthBar is in use in the scripts folder."}`. Props:

```http
POST /@wishem/code/props
{"path":"views/Player.view.json","fields":["fld_0c7e9a12-3b45-4d6f-8a90-1b2c3d4e5f60"]}

200 {"status":"added","seq":61,"names":["lives"]}
```

## UI

Option: the controls at the top of the tab `Code`, above `File`; the prop map message as an `info` callout below them. Existing components only: `Button`, `Callout`, `Field`, `TextInput`, `ZeroState`. No new token.

```
┌─ Component type Player ─ Wish | Code ────────────────────────────────┐
│ [New script] [New view]          (each only when the type lacks it)   │
│ ┌ Name ─────────────────┐ (only for the question)                     │
│ │ HealthBar             │ The name HealthBar is in use in the scripts │
│ └───────────────────────┘ folder.          [Create] [Cancel]           │
│ Made scripts/Player.ts.                     (status line, role=status) │
│ ┌ info ─────────────────────────────────────────────────────────────┐ │
│ │ The prop map of views/Player.view.json has no prop for lives.      │ │
│ │ [Add to the prop map]                                              │ │
│ └────────────────────────────────────────────────────────────────────┘ │
│ File [views/Player.tsx ▾]                                              │
│ (editor of #1662)                                                      │
└────────────────────────────────────────────────────────────────────────┘
```

With no file: the `ZeroState` `This type has no script and no view.`, then `Select New script or New view to make one, or make a wish in the tab Wish.` (`text-small`), then the buttons.

- States in the style guide (group `type-panel`, `ComponentTypePanelSpecimens.tsx`): the specimens of the catalog spec. Light and dark. "Code editor, no file" of `CodeEditorSpecimens.tsx` gets the new zero-state text.
- Narrow (320 pixels): the button row and the question wrap; the callout text breaks.
- Keyboard: the order of the spec. The question opens with the focus in `Name`; Enter in `Name` is `Create`; Esc is `Cancel`. `Making…` shows as the `loading` state of the button.

## Package Impact

| Package                              | Published | Bump  | Why                                            |
| ------------------------------------ | --------- | ----- | ---------------------------------------------- |
| `@thrashplay/wishem-agent`           | private   | minor | `newCode`, `addProps`, one step for `code-new` |
| `@thrashplay/wishem-workbench-app`   | private   | minor | the routes, the controls, the prop map message |
| `@thrashplay/wishem`                 | private   | patch | depends on workbench-app and agent             |
| `@thrashplay/wishem-three-renderers` | private   | patch | depends on workbench-app                       |
| `@thrashplay/wishem-docs-check`      | private   | patch | depends on workbench-app and agent             |
| `@thrashplay/wishem-designer-driver` | private   | patch | depends on workbench-app                       |

The architecture does not change: the relationship of the page to the workbench process (`saves code [HTTP]`) covers the two routes. No package or dependency between packages changes.

## Open bugs

- #2534 (the draft of a file that leaves the code part): fixed by D10 in Task 3.
- #1673 (the stage message of a product with no view): not fixed here. It will name `New view` of this change. Its AC 3 (the first view shows with no reload) is not met by D12, which keeps the reload.
- #2559 (the UI sweep fails at step 5 of `code-edit.guide.spec.ts`): the change does not change the save path. It changes `openCode()` of that spec, because a page load restores the open tab `Code` (D12). Not fixed here.

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test of the race of `newCode` holds the call before its input with `holdBeforeSubmit`, writes a file of the name, and continues.
- A test of an undo or a rewind uses a state in which the restored value differs from the current value (the files exist before, and not after).

## The test guide

The section `Make a script and a view in the workbench` of `docs/milestones/manual-game-creation-r1.md` gives these steps. The fixture `workbench-app/tests/fixtures/new-code/model/` holds the types `Player` (number fields `x`, `score`), `Health bar`, and `Health-bar` (no field), and two entities with `Player` (`x` 10 and 20, `score` 3 and 4). The automated test is `workbench-app/tests/new-code.guide.spec.ts` (project `new-code`, mode `--new-code` of `e2e-server.ts`: the server of `--type-edit` with a copy of the fixture and empty scripts and views folders). Each wait 10 s (expected under 2 s); each page load, reload, and Run 30 s (expected under 8 s); each test has at most 6 waits at the limit and the timeout 90 s; the steps are split into tests that keep this rule. Steps 4, 5, and 7 reload the page; each test waits for the reload before it checks. The results are the results after the change.

1. Open the panel of `Player`, select `Code`: the tab shows `This type has no script and no view.`, the next sentence, `New script`, and `New view` (AC 8).
2. Press `New script`: `Made scripts/Player.ts.`; the folder has `Player.ts` and `Player.script.json`; the sidecar maps `x` and `score` to their IDs; the editor shows the code and has the focus; `New script` is gone (AC 1, 6).
3. Press Ctrl+S: `Saved.` (the check finds no problem) (AC 2).
   3a. Type one character in `scripts/Player.ts` and press `New view` with no save: the status line is `Not made. Save each file first: a new view reloads the page.`, and no file is written. Press Ctrl+S.
4. Press `New view`: `Made views/Player.tsx.`; the folder has `Player.tsx` and `Player.view.json` with `x` and `score`. The page reloads; then the panel of `Player` shows the tab `Code`, `File` shows `views/Player.tsx`, the status line, and the editor has the focus.
5. Press `Undo last change`: The page reloads. `views/Player.tsx` and its sidecar are gone, `scripts/Player.ts` stays, `New view` shows, and `File` does not name the view. Press `New view` again (AC 7).
6. Press `Run`: the run state is `Running`, the script status is `Hand-written`, no fault shows, and the stage shows `Player`, `x: 10`, `score: 3`, `x: 20`, and `score: 4` (AC 2, 3).
7. `Add field` `lives` (`number`). Select `views/Player.tsx`: the callout names `lives`. Press `Add to the prop map`: the page reloads, then `Added to the prop map: lives.`, the sidecar has `lives`, the callout goes. Add `{String(props.lives ?? '')}` to the view and save: `Saved.` (AC 4).
8. Open `Health bar`, press `New script`: `scripts/HealthBar.ts`. Open `Health-bar`, press `New script`: the question shows `The name HealthBar is in use in the scripts folder.` with the focus in `Name`. Type `HealthBar2`, press `Create`: `scripts/HealthBar2.ts` (AC 5).
9. Program only: type one character in `scripts/HealthBar2.ts`, rewind the hub to the input before step 8: the two `HealthBar` scripts are gone, and `Back to the product panel` closes with no check (AC 7, #2534).
10. With the keyboard only in the tab `Code` of `Player` (the script map has no `lives`): Tab reaches `Add to the prop map`, then `File`, then the editor; Enter on `Add to the prop map` adds `lives` to `scripts/Player.script.json`; axe finds no violation of the tab `Code`.
11. The style guide: `test:ui --project=style-guide --grep "type-panel"` (AC 9).

## Risks / Trade-offs

- [The view imports a generated file that is not on the disk for a product view] → The check makes it in memory and a type import is removed at the run; a text editor of the designer shows an unknown import (#733).
- [The template is not correct for one field type] → The unit test of D2 checks each field type with the real checker.

## Migration Plan

None. New routes, new members of `ToolServer`, and new UI. Rollback is a revert.
