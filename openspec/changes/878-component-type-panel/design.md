# Design

## Context

See `proposal.md` for the reason. #870 gives the decisions of the owner. On `main` (a2242899):

- `scripts/src/sidecar.ts` (`parseScriptSidecar` reads `componentType` and `props`, ignores each other key), `scripts/src/random.ts` (an FNV-1a of 32 bits), `scripts/src/index.ts` (root entry, no Node.js API).
- `agent/src/tools/write-code.ts` (`write`, `writtenSidecar` keeps the other keys of the state sidecar), `tools/code-state.ts` (`codeTexts`, `parseSidecarObject`, `argumentSidecar`, `readCodeSidecars`, `lastCodeChange`), `tools/schemas.ts` (`writeScriptSchema = checkScriptSchema`), `tools/change.ts` (`submit`, `SESSION_CLOSED`), `tools/target.ts` (`resolveTarget`), `tools/types.ts` (`ToolContext`).
- `agent/src/sessions.ts` (`WishSession`, `OpenSession`, the port with the source of the wish), `tool-server.ts` (`startToolServer`, stores, folders, code parts), `runner/attach.ts` (`handleWish`: `openSession`, then `adapter.run`), `wishes/wish-list.ts` (`WishPlace` already has `{ kind: 'component-type'; target; componentType }`, and the hub caps `componentType` at 200 characters and the text at 20000), `adapters/prompt.ts` (`placeText` already prints the place), `prompt/system.md`, `guide/sidecars.md`, `guide/workbench-and-product.md`.
- `workbench-app/src/Page.tsx` (`Content`: `Below` → `ProductTool`; `Dock` → `WishTool`), `components/EntityInspector.tsx` (the legend shows `definition.label`), `components/PromptBox.tsx` (W1: `defaultValue` read one time, `working`, `disabled`, `disabledReason`; it empties after its own send), `tools/WishTool.tsx` (send, `sending`, the box remount with `key`), `tools/script-fault.ts` (`useScriptFault(stage)`, `faultText`), `tools/ScriptFault.tsx` (the part `update` of the page port), `tools/use-part.ts`, `style-guide/sections/components/*`, `tests/style-guide.spec.ts`, `scripts/e2e-server.ts` (`--wish-box`, port 4198), `tests/wish-box-agent.ts`, `src/start.wish-box.guide.test.ts`, `src/test/code-guide.ts`.

`design-record.md` has the options of the layout, the alternatives of the status, the reconciliation with the other work, and the open bugs.

## Goals / Non-Goals

Goals: each item of #878, and steps 3 to 5 of the Result of #870 through the page.

Non-goals: an editor of code or fields (#872), a history of behaviors (#481), the views of a renderer that is not in the code part (for example the PixiJS views of the sample product, which no code part holds), a wish while the product construct is paused (#870 question 2).

## Decisions

### D1. The send label is `Make a wish`

The W1 spec "The prompt box" fixes the button `Make a wish`, and says "The prompt box SHALL NOT know what a wish does". `brand.md` names `Make a wish` as the one use of "wish" as a verb on the prompt button. `Make it` is only in the **Proposed** sketch of #870, and no **Agreed** item names a label. The panel reuses `PromptBox` with no change. A later change of the label is one constant.

### D2. The stored wish and the code mark live in the script sidecar

Sidecar keys (`scripts`, root entry):

```json
{
  "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512",
  "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" },
  "wish": { "text": "Flicker between warm colors, two times a second.", "by": "designer" },
  "wishCode": "fnv1a64-3c1f0e9a7b2d4c58"
}
```

- `codeMark(text)`: FNV-1a of 64 bits (offset `0xcbf29ce484222325`, prime `0x100000001b3`, with `BigInt` and `BigInt.asUintN(64, …)`) over the UTF-8 bytes (`TextEncoder`), as `fnv1a64-` and 16 lowercase hex digits. It is a mark of identity, not a security digest: a person who wants a wrong status can edit the sidecar. It is synchronous in the page (`crypto.subtle` is asynchronous).
- `parseStoredWish(file, sidecar)`: `{ wish?: StoredWish; problem?: string }`. Correct: an object with `text` (string, 1 to `STORED_WISH_LIMIT` = 20000 characters, the `MAX_TEXT` of the wish list) and `by` (`designer` or `agent`), and no check of other keys. No key: `{}`. Else `{ problem: 'The stored wish of <file> is not correct.' }`.
- `parseScriptSidecar` does not change. The code storage writes the sidecar as each code file, with `prepareChange` (#1013), so a hand edit of the sidecar keeps its copy in `.wishem/replaced/`.

### D3. writeScript sets the code mark and the stored wish

In `write-code.ts`, for `kind.kind === 'script'` only, `writtenSidecar` gets `extra: { wishCode: codeMark(code), wish?: StoredWish }` and sets the keys on `object` before the compare with the state. So a write with the same code and the same mark is `unchanged`, and a write of the same code with no mark writes only the sidecar (spec `wishem/agent/code-write`). The order of the keys: `componentType`, `props`, the other keys, then `wish`, `wishCode`.

The `wish` value (new `tools/stored-wish.ts`, `storedWishOf(context, componentType, target, argument)`):

1. Read the entry of the wish: `(context.port.read()[AGENT_ID] as AgentPart).wishes.find((e) => e.wish === context.wish)`. No entry: as the wish box.
2. Place `component-type`: an argument `wish` → refuse with the text of the spec. When `place.target === target` and `place.componentType` is the `componentType` of the written sidecar → `{ text: entry.text, by: 'designer' }`. Else keep the state value.
3. Place `wish-box`, with an argument `wish`: refuse when the state sidecar has `wish.by === 'designer'`. Refuse when no live input of the wish (`liveInputs(context.record())`, `source === context.wish`) has the type `<stores[target]>/add-component-type` with `payload.componentType.id === componentType`. Else `{ text: argument, by: 'agent' }`.
4. No argument: keep the state value (also a value that is not correct: the tool does not repair a hand edit).

Schema: `writeScriptSchema = checkScriptSchema.extend({ wish: z.string().min(1).max(STORED_WISH_LIMIT).optional().describe('The stored wish of a component type that this wish added. Only in a wish from the wish box.') })`. `writeView` does not take `wish`. The refusal comes before the check, so no check runs.

### D4. The start of a wish of a component type

New `WishSession.storeWish(place, text): Promise<StoreWishResult>` (`tool-server.ts`, code in `tools/stored-wish.ts` as `storeDesignerWish`). It uses the port of the session (source = the wish), `stores`, `folders`, and `codeParts`:

1. `resolveTarget`; no product → `{ ok: false, text: 'The workbench has no product.' }`.
2. The model of the target has no definition of the ID → `The component type <ID> is not in the <target>.`
3. The script sidecar of the type: the first file (sorted) of `codeTexts(part, 'scripts')` that ends with `.script.json` and whose parsed `componentType` is the ID. None → `{ ok: true, written: false }`.
4. `folders.readOnly` holds `scripts` → `The scripts folder of the <target> is only read, so the stored wish was not written.`
5. The parsed sidecar already has `wish` equal to `{ text, by: 'designer' }` → `{ ok: true, written: false }`. A sidecar text that is not a JSON object → `The sidecar <file> is not correct, so the stored wish was not written.`
6. Else one `codeInputs(part).setFiles({ [path]: text })` through `port.submit`, with the key order of D3. A refusal → the problem lines of `submit`.

`attach.ts`, after `openSession` and before `adapter.run`, for a place `component-type`: `const stored = await session.storeWish(entry.place, entry.text)`; not ok → `await session.close()`, `run = undefined`, `fail(entry, { code: 'failed', message: stored.text })`. The `changes` count of the wish counts this input, so `Undo last wish` restores it.

### D5. The guide and the system prompt

`prompt/system.md` gets two rules (spec `wishem/agent/guide`). `guide/workbench-and-product.md` gets the section "The panel of a component type" (the place line, what to do, no argument `wish`), and the rule of the argument `wish` for a new type from the wish box. `guide/sidecars.md` gets `wish` and `wishCode` in the example and the list of keys. The guide tests of #1014 check each code example; the topics add no code example.

### D6. The status of a script

`workbench-app/src/components/script-status.ts`: `scriptStatus({ part, componentType, fault }) → ScriptInfo`:

- `script`: the first sorted `scripts/<Name>.script.json` of the code part whose JSON `componentType` is the ID (a sidecar that does not parse is skipped), with `codePath` = `scripts/<Name>.ts`.
- status: no script → `none`; `fault?.script === Name` → `error`; `sidecar.wishCode === codeMark(part[codePath] ?? '')` → `from-wish`; else `hand-written`.
- `views`: each `views/<name>.view.json` whose `componentType` is the ID, as `{ name, kind }` (`kind` a text, else `react`).
- `stored`: `parseStoredWish(file, sidecar)`.

The parts: target `product` → `product-code`, the model `product`, the fault of `useScriptFault(stage)`; target `workbench` → `code`, the model `store`, the fault of `usePart(port, 'update')`. A status follows the parts, so a hand edit gives `hand-written` after the code storage sends `set-files`, and a restart reads the same sidecar.

### D7. The page

- `ProductPanel` and `EntityInspector` get `onOpenType?: (component: Id, type: Id) => void`. With it, the legend label is `<Button variant='quiet'>` with `accessibleName` `Open the component type <label>` and `data-type-button={component}`; with no value, the legend stays text (the style guide specimens of the inspector do not change).
- `ProductTool` gets `onOpenType?: (open: { target: PanelModel; type: Id; component: Id }) => void`; `target` is its `source`.
- `Page` keeps `open: { target, type, component } | undefined`. `Below` renders `ProductTool` in a wrapper with `hidden={open !== undefined}`, and, when open, `<ComponentTypeTool>` after it. `ProductTool` stays mounted, so its selection and `onSelection` stay. A change of the select `Model` cannot occur while the product panel is hidden.
- Close: `setOpen(undefined)`, then in a layout effect focus `[data-type-button="<component>"]`, else the `nav` of the entity list.
- Open: the heading of the panel (`tabIndex={-1}`) takes the focus in a layout effect of the mount.

### D8. The tool of the panel

`tools/ComponentTypeTool.tsx` reads the parts and gives props to the pure `ComponentTypePanel`. Page state: `tab` (`wish` | `code`), `sending` (the wish ID of a send in flight), `sendLine`, `box` (`{ key, draft }`), and `ownWish` (the wish ID of the last send of this panel).

- **Send:** as `WishTool` (D6 of #877): `wish = 'wish-' + crypto.randomUUID()`, `sending = wish`, `ownWish = wish`, `sendInput(input, agentInputs.wish({ wish, text, place: { kind: 'component-type', target, componentType }, selection, turns: lastTurns(part) }))`. `selection` is the prop of the page. Not ok → `Not sent. ` + `outcomeText(outcome, 'the wishes')`, and the box remounts with the text.
- **Working:** `sending !== undefined`, or the entry of `ownWish` is `running` or `stopping` → `working`; `Stop` sends `agentInputs.stop(ownWish)`. Another entry `running` or `stopping` → `disabled` with `A wish runs.`. No input → `disabled` with `Not connected`.
- **The box text:** when `working` ends, and when `stored?.text` changes while not `working`, `box = { key: key + 1, draft: stored?.text ?? sentText }`. The remount restores the focus to the text when the focus was in the box (as `WishDock`).
- **Gone:** no definition of the type in the model → the zero state of the spec.

### D9. Plain text

Each text goes into React as a string child: no `dangerouslySetInnerHTML`, no Markdown, no `href` or `style` from a text. The code is a `<pre>` with a string child. A test (Task 5) reads each new `.ts` and `.tsx` file of the panel and fails on `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `createContextualFragment`, or `DOMParser`, as the test of #877 does.

### D10. Test adapters

- `e2e-server.ts --type-panel` (port 4200; #969 takes 4199): the mode `--wish-box` with its own folders (`.e2e-type-panel-*-` from `mkdtemp`, removed at the stop), the adapter `createWishBoxAdapter` with `tests/fixtures/type-panel/scripts.json`, the routes `/__wish-requests` and `/__wish-box-syncs` of #877 (shared code, no copy), and the run area as in `--wish-box`. The model copy gets one more entity from `tests/fixtures/type-panel/entity.json`: `Sprite holder` with a `Sprite` component and no value, so the inspector can open `Sprite`.
- The fixture texts: `Flicker between warm colors, two times a second.` (read `Color`, `writeScript` `Color` with a warm flicker, `reply`), `Hold still.` (`writeScript` `Sprite` with a `sidecar` of `Sprite`, `reply`), `add a flame` (`addComponentType` `Flame`, `addEntity`, `addComponent` of `Flame` on it, `writeScript` `Flame` with `wish: "Flicker between orange and red."`, `reply`), `wait` (as #877: one write, then wait for the stop).
- Hold point of a hand edit: the `onCodeSync` count of #877 (D9 of #877).

## Interfaces

```ts
// scripts: src/stored-wish.ts (root entry)
export type WishAuthor = 'designer' | 'agent'
export interface StoredWish {
  readonly text: string
  readonly by: WishAuthor
}
export const STORED_WISH_LIMIT = 20000
export const parseStoredWish: (file: string, sidecar: unknown) => { wish?: StoredWish; problem?: string }
export const codeMark: (text: string) => string // 'fnv1a64-' + 16 hex digits

// agent: src/tools/stored-wish.ts
export const storedWishOf: (
  context: ToolContext,
  sidecar: { componentType: string; stateWish: unknown },
  target: Target,
  argument: string | undefined,
) => { ok: true; wish?: StoredWish } | { ok: false; text: string }
export const storeDesignerWish: (
  context: StoreWishContext,
  place: Extract<WishPlace, { kind: 'component-type' }>,
  text: string,
) => Promise<StoreWishResult>
export type StoreWishResult = { ok: true; written: boolean } | { ok: false; text: string }
// agent: src/sessions.ts / src/tool-server.ts
interface WishSession {
  /* … */ storeWish(place: Extract<WishPlace, { kind: 'component-type' }>, text: string): Promise<StoreWishResult>
}
// agent: src/tools/schemas.ts
export const writeScriptSchema // checkScriptSchema + wish?: string (1..20000)

// workbench-app: src/components/script-status.ts
export type ScriptStatus = 'none' | 'from-wish' | 'hand-written' | 'error'
export interface ScriptInfo {
  status: ScriptStatus
  codePath?: string // 'scripts/Color.ts'
  code?: string
  views: readonly { name: string; kind: string }[]
  stored?: StoredWish
  storedProblem?: string
}
export const scriptStatus: (options: {
  part: CodePart
  componentType: Id
  fault: ScriptFault | undefined
}) => ScriptInfo
// workbench-app: src/components/Tabs.tsx
export interface TabItem {
  id: string
  label: string
  disabled?: boolean
}
export interface TabsProps {
  label: string // the name of the tab list
  items: readonly TabItem[]
  selected: string
  onSelect: (id: string) => void
  children: ReactNode // the panel of the selected tab
}
// workbench-app: src/components/ComponentTypePanel.tsx
export interface ComponentTypePanelProps {
  label: string
  target: 'product' | 'workbench'
  fields: readonly { label: string; type: string }[]
  info: ScriptInfo
  faultText?: string
  entityCount: number
  tab: 'wish' | 'code'
  onTab: (tab: 'wish' | 'code') => void
  box: { key: number; draft: string }
  working: boolean
  disabledReason?: string // 'Not connected', 'A wish runs.'
  sendLine?: string
  gone: boolean
  onSend: (text: string) => void
  onStop: () => void
  onBack: () => void
}
// workbench-app: src/tools/ComponentTypeTool.tsx
export interface ComponentTypeToolProps {
  port: PagePort
  input: InputPort | undefined
  stage: StageState
  target: 'product' | 'workbench'
  type: Id
  selection: readonly string[]
  onBack: () => void
}
// workbench-app: ProductTool, ProductPanel, EntityInspector get onOpenType (D7)
```

## Data Model

New: `StoredWish`, the keys `wish` and `wishCode` of a script sidecar, `ScriptInfo`. Modified: `WishSession`. The panel state of the page is new.

```mermaid
classDiagram
  ComponentTypeDefinition "1" <-- "0..1" ScriptSidecar : componentType
  ScriptSidecar "1" o-- "0..1" StoredWish : wish
  ScriptSidecar "1" --> "1" CodeFile : wishCode = codeMark(code)
  ComponentTypeDefinition "1" <-- "0..*" ViewSidecar : componentType
  ScriptInfo ..> ScriptSidecar : scriptStatus
  ScriptInfo ..> ScriptFault : error
```

```mermaid
stateDiagram-v2
  [*] --> none
  none --> fromWish : a wish writes the script
  fromWish --> handWritten : a person edits the code
  handWritten --> fromWish : a wish writes the script
  fromWish --> error : a handler faults
  handWritten --> error : a handler faults
  error --> fromWish : Resume, mark = code
  error --> handWritten : Resume, mark != code
  fromWish --> none : undo removes the script
```

## Sequence

```mermaid
sequenceDiagram
  participant P as Page (type tool)
  participant H as Workbench construct
  participant R as Agent subsystem
  participant T as Tool server
  participant S as Code storage
  participant A as Adapter
  P->>H: agent/wish {place component-type, text}
  H-->>R: applied
  R->>T: openSession(wish), storeWish(place, text)
  alt type not in the model, or refused
    R->>H: agent/report failed (text)
  else sidecar exists, wish differs
    T->>H: product-code/set-files {Color.script.json}, source = wish
    H-->>S: write the sidecar
  end
  R->>A: run (prompt: the panel of the component type …)
  A->>T: readScript, writeScript (Color)
  T->>H: product-code/set-files {Color.ts, Color.script.json (wish, wishCode)}
  H-->>P: part product-code: status from wish, new code
  A->>T: reply
  R->>H: agent/report done
  Note over S,P: a hand edit: S sends set-files (source person), status hand-written
```

## C4 diagrams

No change of the context level or the container level, and no new dependency between packages (`workbench-app` and `agent` already depend on `scripts`). The final review runs `node nodejs/wishem/docs/architecture/render.mjs --check`. The READMEs of `scripts`, `agent`, and `workbench-app` and the lines of these packages in `nodejs/wishem/CLAUDE.md` name the new exports and the panel.

## UI

Option chosen: **the panel in place of the product panel, in the same column** (the two other options are in `design-record.md`). Reason: the code needs the width of the column, the run area and the wish dock stay in view, and the product panel keeps its selection.

At 1280 by 720 (the column is 608 pixels wide beside the run area of 672 pixels; the dock takes at most 360 pixels; the column scrolls):

```text
┌ [‹ Back to the product panel] ─────────────────────────────────┐
│ Color                                      [COMPONENT TYPE]     │
│ FIELDS    color · string                                        │
│ SCRIPT    scripts/Color.ts  [FROM WISH]                         │
│ VIEWS     ClearColor · react                                    │
│ USED BY   1 entity                                              │
│ ┌ Script error ─────────────────────────────── (only Error) ┐   │
│ │ The script Color failed at the event time/advance: …      │   │
│ └───────────────────────────────────────────────────────────┘   │
│  Wish    Code                                                   │
│ ═════────────────────────────────────────────────────────────── │
│ ┌ Stored wish ──────────────────────────────────────────────┐   │
│ │ Flicker between warm colors, two times a second.          │   │
│ └ Enter to send · Shift+Enter for a new line  [Make a wish] ┘   │
│ The agent wrote this wish.            (only by: agent)          │
│ Not sent. …                           (only after a refusal)    │
└─────────────────────────────────────────────────────────────────┘
Tab Code:
│ scripts/Color.ts                                                │
│ ┌ code (pre, max-h-80, overflow-auto, tabIndex 0) ──────────┐   │
│ │ import type { Handlers } from './Color.script.gen.js'     │   │
```

At 320 pixels (one column; the run area is above the column): the header wraps; each row puts its name above the value (`grid-cols-1`, from 480 pixels `grid-cols-[6rem_minmax(0,1fr)]`); the tab list fits (two short tabs); the prompt box uses `minLines` 2; the code region scrolls in both axes inside its box; the page has no horizontal scroll.

Components (each new one in the style guide in each state of the catalog spec):

- `Tabs` (new): `role='tablist'` with `aria-label`, `flex gap-1 border-b border-line`; each tab a `button` `role='tab'` with `id`, `aria-selected`, `aria-controls`, `tabIndex` 0 only for the selected tab, `-mb-px border-b-2 px-3 py-1.5 text-ui font-medium`; selected `border-accent-text text-fg`; else `border-transparent text-fg-muted st-hover:text-fg`; disabled `disabled` and `opacity-50`; the focus ring of `Button` (`st-focus-visible:outline-2 … outline-maker-text`); the panel `role='tabpanel'` with `aria-labelledby` and `pt-3`. Keyboard: the spec. The style guide forces hover and focus with `data-force`.
- `ScriptStatusBadge` (new, small): `Badge` with `neutral No script`, `spirit From wish`, `maker Hand-written`, `danger Error`.
- `ComponentTypePanel` (new): `<section aria-label='Component type <label>'>` with `bg-surface p-4 grid gap-3`; `Button quiet` back with the text `Back to the product panel` after a `‹` with `aria-hidden`; `h2 text-ui font-semibold text-fg` + `Badge neutral Component type`; a `dl` of the rows with `dt` `font-mono text-label uppercase text-fg-muted` and `dd` `text-ui text-fg break-words` (path and names in `font-mono`); `Callout danger` `Script error`; `Tabs`; `PromptBox` (`label 'Stored wish'`, `minLines` 2, `maxLines` 8); the line of the agent `text-small text-fg-muted`; `Not sent.` in `text-small text-danger-text`; the code `pre` in `font-mono text-small text-fg bg-ground border border-line rounded-md p-3 max-h-80 overflow-auto whitespace-pre`, `tabIndex={0}`, `aria-label='Code of <path>'`; gone and no script: `ZeroState`.
- No new token. Reused: `Badge`, `Button`, `Callout`, `PromptBox`, `ZeroState`.

States: the specimens of the catalog spec, light and dark. Loading: `working` (Stop). Empty: no script, no fields, no views, no entity. Error: the status `Error`, `Not sent.`, a stored wish that is not correct. Disabled: `Not connected`, `A wish runs.`.

Keyboard and focus: the spec "The panel with a keyboard". The panel comes before the wish dock and after the run area (wide) in the order of the page.

## Examples

The page sends (through the link):

```json
{
  "type": "agent/wish",
  "payload": {
    "wish": "wish-0f3c2b1a-9d8e-4c7b-a6f5-e4d3c2b1a098",
    "text": "Flicker between warm colors, two times a second.",
    "place": {
      "kind": "component-type",
      "target": "product",
      "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512"
    },
    "selection": ["product:e_99969ed3-f499-4dbb-bf6d-958db4542884"],
    "turns": []
  }
}
```

The hub answers `{ "ok": true, "seq": 41 }`. The first line of the prompt is `The place of the wish: the panel of the component type ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512 of the product.` Refusals: a second wish gives `A wish runs. Stop it or wait for its reply.`; a removed type gives the failed turn `The component type ct_… is not in the product.`; `writeScript` with `wish` for `Color` from the wish box gives `The stored wish of a component type can be written only for a type that this wish added, so the script Color was not written.`

## Security

- D9: no text becomes markup.
- The write of the stored wish of the agent is only in a wish from the wish box, only for a type that a live input of that wish added, and never over `by: designer` (D3). The text of the designer goes into the sidecar from the recorded input of the wish, not from an argument of the agent.
- The hub caps the input that sets a stored wish: `agent/wish` refuses a text over 20000 characters and a `componentType` over 200 characters (`wish-list.ts`), and D4 refuses a type that the model does not have. The argument `wish` has the same cap of 20000 (D3). The sidecar stays under the limit of a code file (256 KiB).
- `codeMark` is not a security check (D2).

## Failure Modes

| Failure                                                  | Behavior                                                             | Recovery                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------- |
| The type is gone at the start of the wish                | The wish fails with the text of D4; the panel shows the zero state   | `Back to the product panel`.                          |
| The scripts folder is only read                          | The wish fails with the text of D4                                   | None.                                                 |
| The sidecar is not a JSON object                         | The wish fails with the text of D4                                   | Repair the sidecar in a text editor.                  |
| The agent writes no script for a type with no script     | No stored wish on the disk; the box shows the sent text (D8)         | Press `Make a wish` again.                            |
| The agent does not call `writeScript` after a hand edit  | The status stays `Hand-written` (the guide asks for the call, D5)    | Press `Make a wish` again.                            |
| A hand edit of the sidecar breaks `wish`                 | The panel shows the problem text; `writeScript` keeps the value      | Repair the sidecar; the next `Make a wish` writes it. |
| The stored wish changes while the designer edits the box | The box remounts with the stored wish (D8); the unsent edit is lost  | Type it again.                                        |
| The link ends during a send                              | `Not sent. The connection ended before an answer. …` (`outcomeText`) | The part shows the truth after the link connects.     |

The storeWish input and each write are idempotent: an equal value sends no input (D4 step 5, D3).

## Migration Plan

None. The keys are optional; a sidecar with no key gives `No script`/`Hand-written` as the rules say.

## Package Impact

| Package                            | Published | Bump  | Why                                                    |
| ---------------------------------- | --------- | ----- | ------------------------------------------------------ |
| `@thrashplay/wishem-scripts`       | private   | minor | `StoredWish`, `parseStoredWish`, `codeMark`.           |
| `@thrashplay/wishem-agent`         | private   | minor | `writeScript` mark and `wish`, `storeWish`, the guide. |
| `@thrashplay/wishem-workbench-app` | private   | minor | `Tabs`, the component type panel, e2e mode.            |
| `@thrashplay/wishem`               | private   | patch | Dependent.                                             |

Changesets: `878-01-stored-wish.md` (scripts minor, agent minor, wishem patch), `878-02-type-panel.md` (workbench-app minor, wishem patch).

## The test guide

The results are the results after the change; the plan ran no step (the behavior is not on `main`). Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Start: `cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --type-panel`, open `http://127.0.0.1:4200/`. `REQ` is `curl -s http://127.0.0.1:4200/__wish-requests` (it also gives the folders: `F.scripts`).

1. Select the entity `Counter, Color`, and press `Color` in the inspector. Result: the panel `Color` with `color · string`, `scripts/Color.ts` `HAND-WRITTEN`, `ClearColor · react`, `1 entity`; the tab `Wish` is selected; the box is empty with its placeholder.
2. Press Right. Result: the tab `Code` is selected and shows `scripts/Color.ts` and the text of `Color.ts` with `COLORS`.
3. Press Left, type `Flicker between warm colors, two times a second.` Result: the last item of `REQ` does not change, and `F.scripts/Color.script.json` has no `wish`. Press `Make a wish`. Result: the box shows `Stop`, then the status `FROM WISH`; `Color.script.json` holds the wish with `by: designer` and a `wishCode`; the tab `Code` shows the new code; the box shows the stored wish; the last item of `REQ` has the place `component-type`, `product`, and the ID of `Color`.
4. Edit `F.scripts/Color.ts` by hand (add a comment), and wait for its sync event (D10). Result: `HAND-WRITTEN`, and the tab `Code` shows the comment.
5. Press `Make a wish` again. Result: `FROM WISH`; the request of the adapter is the stored wish.
6. Press `Undo last wish`. Result: `HAND-WRITTEN`, and the code has the comment (the hand edit is before this wish, so no check opens). Press it again. Result: the undo check names `product: scripts/Color.ts` (the hand edit is after the first wish). Press `Undo all`. Result: `Color.ts` has its first text, `Color.script.json` has no `wish` and no `wishCode`, the box is empty, and the status is `HAND-WRITTEN`.
7. Press `Back to the product panel`. Result: the product panel with the entity selected; the focus is on `Color`. Select `Sprite holder` and press `Sprite` in the inspector. Result: `NO SCRIPT`; the tab `Code` shows the text of no script. Type `Hold still.` and press Enter. Result: `FROM WISH`, `scripts/Sprite.ts`, and the box shows `Hold still.`
8. Send `add a flame` in the wish box. Press `Back to the product panel` if the panel shows, select the new entity, and press `Flame`. Result: the line `The agent wrote this wish.` and the box shows `Flicker between orange and red.`
9. Send `wait` in the wish box, and look at the panel. Result: the box is disabled with `A wish runs.`. Press `Stop` in the dock.
10. Make `Color.script.json` hold the stored wish of the spec scenario "A stored wish with HTML". Result: the box shows each character, the page has no new element, and the console has no error.
11. Make the handler of `Color.ts` throw `Error: boom`, press Run. Result: the panel shows `ERROR` and the callout `The script Color failed at the event time/advance: Error: boom`.
12. Stop the server and start it again with the same folders (`--model-copy`). Result: the status of `Sprite` is `FROM WISH`.
13. The owner only, with approval (a real call of Anthropic, manual step): `wishem workbench` in a project of the sample product. Steps 3 to 5 of the Result of #870 with the real model: the code agrees with the new wish, the hand edit gives `Hand-written`, and the next `Make a wish` starts from the hand-written code and gives `From wish`.

Automated forms: steps 1 to 11 in `workbench-app/tests/type-panel.guide.spec.ts` (Task 7); step 12 in `src/start.type-panel.guide.test.ts` (Task 7, real processes, a restart). The start of a component-type wish with the Claude adapter and the fake command, and the restore of the stored wish by one undo: `src/start.type-panel.guide.test.ts` (Task 7). Hold points: the `applied` events, the entry of the wish in the part `agent`, the `onCodeSync` count of D10, the line `fake: waiting`. Each wait has its own limit of at least 3 times the expected time (15 s for a wish, 10 s for a sync), each under the test timeout (400 s for the real-process file, 120 s for each Playwright test); each test kills each process it started, also on a failure (`untilNoProcess`). The tests with real processes run with Node.js 26 (the version of the repository). No test starts the real `claude`.

## Other work and open bugs

- **#969 (`969-package-inputs`, apply running).** Same files: `Page.tsx` (`Content`: #969 adds `<PackagesTool>` after `<Below>`; this change changes `Below`), `style-guide/sections/Components.tsx`, the baselines `components-{light,dark}.png`, `e2e-server.ts` (a mode each: 4199 and 4200), `playwright.config.ts`, `.gitignore` of `workbench-app`, `e2e-server.modes.test.ts`, the READMEs, `nodejs/wishem/CLAUDE.md`. The second to merge rebases, keeps both, updates the baselines, and runs the style guide tests. While the type panel shows, the Packages panel stays where #969 puts it.
- **#917 (not planned).** Live values of a running product after a change of a definition. The panel reads the definitions and the parts live and changes no definition, so it does not meet #917. When #917 lands, the `Fields` row follows the part as now.
- Open bugs: see `design-record.md` (#1215, #1213, #1063, #1039, #1085, #1007).
