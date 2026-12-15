# Design

## Context

See proposal.md, "Why". The current state on `main`:

- `@thrashplay/wishem-core`: `storeInputs(id).setAssetName({ asset, name, ids? })` and `storeInputs(id).removeAsset(asset, { clear })`. `set-asset-name` writes the first `Name` field of the asset, or adds a `Name` component (and the type `Name` when the model has none) with the IDs of `ids`. An empty name clears each `Name` value. `remove-asset` with `clear: true` clears each `asset` value, `asset-list` item, and `image-list` candidate that names the asset, and removes the asset, in one input.
- `@thrashplay/wishem-agent`: `src/tools/assets.ts` has `addAsset` and `removeAsset` (with `clear`). `src/tools/new-id.ts` has `newId(prefix)` with the prefixes `ct`, `fld`, `e`, `a`, `c`. `guide/assets.md` says in "The name of an asset" that an asset has no name in the model. That text is not true since #1904.
- `@thrashplay/wishem-workbench-app`:
  - `AssetList` is a listbox. Each option is an `li role="option"` with a roving `tabIndex`. Its `onKeyDown` handles the arrow keys, Home, End, Enter, and Space.
  - `ProductPanel` holds the remove state of an entity (`check`, `removing`, `removeError`), and gives `entityCheck` and `onRemoveEntity` to `EntityInspector`. `ProductChange` has no `set-asset-name` and no `remove-asset`.
  - `EntityInspector` shows `Remove entity` on the heading line for an entity and for an asset. It shows `AssetHeader` below the check slot when it has `asset`.
  - `removal.ts` has `entityRemoval`, `componentRemoval`, and `hasImpact`. `RemoveCheck` has `kind: 'entity' | 'component'`.
  - `assets.ts` has `assetImageHash` and `assetUses`. `tools/upload.ts` has `uploadImage` and `fileProblem`. `tools/import-type.ts` has `mediaTypeOf`, `IMPORT_TYPES`, and `typesText`. `core` exports `acceptsMediaType`.
  - `ProductTool` sends each `ProductChange` as `<store>/<operation>` with `sendInput`, and moves the focus to the assets section when the selected asset goes away while the focus is in the inspector.
- `@thrashplay/wishem-ui`: `Menu` takes `label`, `items` (`id`, `label`, `disabled`, `shortcut`), `onSelect` (called after the menu closes and the focus is back on the target), `disabled`, `open`, and a render function that gets a `MenuTarget` (`ref`, `onContextMenu`, `onKeyDown`).

## Goals / Non-Goals

**Goals:**

- One input for each action: `set-asset-name`, `set-field` (after the upload), and `remove-asset` with `clear: true`. Each is one change step, so `Undo last change` gives the earlier state back.
- The same actions for a wish: `setAssetName` is new. Replace and remove use the tools that exist.

**Non-Goals:**

- No change in `core`, the host, the import route, or the record format.
- No replace for the model `Workbench (tools)`: `POST /import` keeps the bytes in the product only.
- No rename of the asset file. The file name stays (byte-storage spec "The name of an asset file is unique and stays").
- No multi-select and no removal of more than one asset.

## Decisions

### D1: The tool setAssetName

`setAssetNameSchema` is `{ target, asset: idSchema('the asset'), name: z.string() }`, with a describe text that says that an empty name clears the name. The store has no length limit for a name. The tool calls:

```ts
submit(
  context,
  'setAssetName',
  args.target,
  (inputs) =>
    inputs.setAssetName({
      asset: args.asset,
      name: args.name,
      ids: { componentType: newId('ct'), field: newId('fld'), component: newId('c') },
    }),
  { asset: args.asset, name: args.name.trim() },
)
```

The description in `src/mcp.ts`: `Sets the name of an asset. The name goes in the Name field of the asset. When the asset has no Name field, the tool adds a Name component. An empty name clears the name.` The README table gets the row `setAssetName` | `asset`, `name` | `asset`, `name`. The system prompt line: `` `setAssetName`: sets the name of an asset. An empty name clears it. `` The topic `assets` gets a new text for "The name of an asset" and a new section "Replace the picture of an asset" after "Make an image and use it" (spec `wishem/agent/guide`).

Alternative: no tool, and the agent uses `addComponent` and `setField`. Rejected: the agent must then find or add the type `Name`, which is the rule that the store input already holds.

### D2: Two new operations of ProductChange

`ProductChange` gets `{ operation: 'set-asset-name'; payload: SetAssetNamePayload }` and `{ operation: 'remove-asset'; payload: RemoveAssetPayload }`. `ProductTool` sends them as `<store>/<operation>`, as each other operation. `STRUCTURE` of `ProductTool` gets `remove-asset`, so the refusal text names `the panel`. `set-asset-name` uses `the name` as the subject of `outcomeText`. The panel makes the IDs of `set-asset-name` with `makeId('ct')`, `makeId('fld')`, and `makeId('c')`. The store reads only the IDs that it needs.

### D3: The impact of the removal of an asset

`removal.ts` gets `assetRemoval(holders, store, asset): RemovalImpact` and a new key `cleared: readonly RemovalHolder[]` in `RemovalImpact` (`entityRemoval` and `componentRemoval` give `cleared: []`). `cleared` holds one holder for each use in the model of `store`: an `asset` value equal to the ID, each `asset-list` item equal to the ID, and each `image-list` item whose `candidate` is the ID. It uses `holdersOf` with a `match` that counts the items, so a list with the ID two times gives two lines, as `assetUses` counts. `values` is the number of field values of the components of the asset. `broken` is `brokenBy(holders, <the component IDs of the asset>)`. `blocking` is `[]`.

`RemoveCheck` gets `kind: 'entity' | 'component' | 'asset'`. For `asset`, it shows `It clears 1 use.` or `It clears <n> uses.` (the length of `cleared`), then the lines of `cleared` below `These fields use the asset. The removal clears them:`, with a button for an entity holder and text for an asset holder (the form of the blocking lines). It does not show `It loses <n> values.` for an asset: the picture is the asset, and the line adds nothing. The refusal text is `The asset is not removed.`.

### D4: The check opens for each removal of an asset

`Remove asset`, Delete, and the menu item open the check also when the asset has no use. The removal of an entity or a component with no impact sends at once (#713). An asset is different: it holds its picture, and the designer cannot see the bytes in the check. A removal with one key press (Delete) and no question loses the picture with no warning. The undo gives it back, but the check costs one press and keeps the keyboard path safe.

### D5: The remove state of the panel covers an asset

`ProductPanel` keeps one check at a time. Its `check` state becomes `{ owner: Id; target: Id | 'entity' | 'asset'; from?: 'row' }`. `owner` is the entity or the asset. `press('asset')` and `remove('asset')` work as for `entity`, with `assetRemoval` and `{ operation: 'remove-asset', payload: { asset, clear: true } }`. The check of an asset goes in the slot `entityCheck` of `EntityInspector` (below the heading line). `onRemoveEntity` is given only for an entity; the new prop `onRemoveAsset` is given only for an asset. `EntityInspector` shows `Remove entity` with `onRemoveEntity` and an entity, and `Remove asset` (`data-remove-asset`) with an asset. Delete and the menu item call `onRemoveAsset` of the panel through a new prop of `AssetList` (`onRemove(id)`), which first selects the asset (`onSelectAsset`) and then opens the check with `from: 'row'`. `Cancel` and Escape put the focus on the option of the asset when `from` is `row`, else on `Remove asset`. After the removal, the existing effect of `ProductTool` moves the focus to the assets section; for a removal from the row, the focus is in the inspector at that time (on `Remove` of the check), so the same effect applies.

### D6: The name form over the row

An option of a listbox cannot hold a text input: the role `option` has presentational children (axe `nested-interactive`). So the name form is not in the `li`. `AssetList` draws it as the last child of its root `div` (which gets `relative`), with `position: absolute`, at the `offsetTop` and the `offsetHeight` of the option, from the start of the label column to the end of the row. A `useLayoutEffect` reads the place of the option after each render while the form is open. The option stays in the listbox, with `aria-hidden` content under the form. The form is `AssetNameForm`, a new component in `src/components/AssetNameForm.tsx`, so the style guide can show it alone.

The form follows the rename of the title in `AppBar`: Enter and a blur save, Escape closes, a text equal to the current text closes with no input. It has one `TextInput` with the visible label `Asset name` (`Field`), a `Spinner` while the input waits, and an alert line `The name is not saved. <reason>` after a refusal. The first text is the name of the asset (`nameOf`) or, with no name, its label. An empty text sends `''`.

`AssetList` gets the props `onRename?: (id: Id, name: string) => Promise<ChangeOutcome>` and `renaming?: Id` (the first state, for the style guide and the tests). F2 and a double click open the form when `onRename` has a value. A long list that hides the option, or a model change that removes the asset, closes the form.

### D7: Replace image

`assets.ts` gets `assetImageField(asset, definitions): { component: Id; field: Id; accept: readonly string[] } | undefined`. It gives the field whose hash `assetImageHash` shows (the first `bytes` field that accepts an image and holds a hash, in the order of the components and of their fields). With no such hash, it gives the first `bytes` field that accepts an image. So `Replace image` changes the picture that the header shows. `assetImageHash` does not change.

A new module `src/tools/replace-image.ts` holds `replaceImage(file, target, send, options)`: `fileProblem(file)`, then `mediaTypeOf` of the first 12 bytes, then `acceptsMediaType(target.accept, mediaType)`, then `uploadImage(file, mediaType)`, then `send({ operation: 'set-field', payload: { component, field, value: hash } })`. It gives `{ saved: true }` or `{ saved: false, reason }`. The reason of a type that the field does not accept is `The field accepts only <typesText of the accepted IMPORT_TYPES> files.`; of a type that is not an image, `The file is not a PNG, JPEG, or WebP image.`.

`AssetHeader` gets `onReplace`, `accept`, `pickerRef`, and `initial` (see Interfaces). With no `onReplace` or no `accept`, `Replace image` is disabled. It holds a hidden `<input type="file">` with `accept` set to the accepted `IMPORT_TYPES` of the field, and the quiet button `Replace image`, which clicks the input. The button shows its loading state while `onReplace` waits, and the header shows `The image is not replaced. <reason>` after a refusal. `ProductPanel` gets `onReplaceImage?: (asset: Id, file: File) => Promise<ChangeOutcome>`, which `ProductTool` gives only for the model `product` and only with an input port. The menu item `Replace image` opens the same picker through `pickerRef`, after it selects the asset.

### D8: The row menu

Each option of `AssetList` is the target of one `Menu` (`label='Asset actions'`). The items are `rename` (`Rename`, `F2`), `replace` (`Replace image`), and `remove` (`Remove`, `Delete`). The option spreads the `MenuTarget`; its `onKeyDown` calls `target.onKeyDown(event)` first and acts only when `event.defaultPrevented` is false. The list-level `onKeyDown` of the `ul` keeps the arrow keys. F2 and Delete go in the same switch. The menu is `disabled` when `AssetList` has no `onRename` and no `onRemove`. `AssetList` gets `canReplace?: (id: Id) => boolean` and `onReplace?: (id: Id) => void` for the item `Replace image`.

### D9: Keep one change

Rule 2 of "The size of a plan" applies (T1 can merge alone). The lead kept one change by rule 3: 6 tasks, a split costs a final review, a PR, an archive, and CI; owner rule c619 asks for the wish path and the hand path together (ruling `/workspace/.agent/wishem/reports/1907/ruling.txt`, R1).

## UI

The lead agent did the brainstorm alone (`docs/autonomous-flow.md`, "How a change is made"; ruling R2). The chosen option is the pattern of #713: quiet buttons on the inspector, and the check in the inspector below the heading line. Reasons: the designer knows this pattern from `Remove entity`; the inspector already shows the picture that `Replace image` changes; the narrow assets column (18rem) has no space for buttons in each row. The rename is in place, over the row, because the issue asks for an inline edit, and the form is a sibling of the listbox because an option cannot hold an input (D6).

Asset inspector (wide):

```
┌ Inspector ───────────────────────────────────────────────┐
│ Hero                                    [Remove asset]   │
│ A_5F0E1D2C-...                                           │
│ ┌ check (when open) ─────────────────────────────────┐   │
│ │ Remove the asset Hero · a_5f0e1d2c?                │   │
│ │ It clears 2 uses.                                  │   │
│ │ These fields use the asset. The removal clears them:│  │
│ │ [sprite of Player · e_1a2b3c4d]                    │   │
│ │ [sprite of Enemy · e_5e6f7a8b]                     │   │
│ │                              [Cancel] [Remove]     │   │
│ └────────────────────────────────────────────────────┘   │
│ ┌──────┐  MEDIA TYPE image/png                           │
│ │ 128  │  SIZE       2 × 2 px                            │
│ │ px   │  USES       2 uses                              │
│ └──────┘  [Replace image]                                │
│           (alert) The image is not replaced. <reason>    │
│ [x] Asset enabled                                        │
│ ── Image ───────────────────────── [Remove]              │
└──────────────────────────────────────────────────────────┘
```

A row of the assets section with the name form:

```
┌ ASSETS                                  3 ┐
│ ┌──┐ gold-ring                            │
│ └──┘ A_1A2B3C4D · 0 USES                  │
│ ┌──┐ ┌ Asset name ──────────────┐ (spin)  │  ← form over the row of hero
│ └──┘ │ Hero█                    │         │
│      └──────────────────────────┘         │
│      (alert) The name is not saved. <reason>
│ ┌──┐ moon                                 │
│ └──┘ A_9F8E7D6C · 1 USE                   │
└───────────────────────────────────────────┘
```

The row menu (right click, Shift+F10, or the menu key on a row):

```
┌ Asset actions ──────────┐
│ Rename              F2  │
│ Replace image           │
│ Remove          Delete  │
└─────────────────────────┘
```

Components: all are reused. `Button` (`quiet` for `Remove asset` and `Replace image`, `danger` for `Remove` of the check), `Field`, `TextInput`, `Spinner`, `Menu`, `Callout` (through `RemoveCheck`). New components of `workbench-app`: `AssetNameForm`. Changed: `AssetList`, `AssetHeader`, `EntityInspector`, `RemoveCheck`. No new design token. The alert lines use `text-danger-text`, as the other refusals.

States of each new or changed component, each in the style guide in light and dark:

- `AssetList`: a row with the name form open; the form while it sends (spinner, read-only input); the form with a refusal; a row with the menu held open (`Menu` `open`); the menu with `Replace image` disabled.
- `AssetHeader`: `Replace image` enabled, loading, and disabled; the refusal alert.
- `EntityInspector` of an asset: `Remove asset` enabled, loading, and disabled (no input port).
- `RemoveCheck` of `kind="asset"`: no use; two uses (one entity holder, one asset holder); a broken `component` field; removing (loading `Remove`); a refusal.

Narrow viewport (below 768 pixels, one column): the inspector is below the list. The check opens in the inspector, and the focus on `Cancel` scrolls it into view. The name form keeps the width of the row; the text input shrinks to the row (`min-w-0`). The alert line of the form wraps below the input and makes the form taller than the row; the form then covers the top of the next row, and it closes on a blur. The menu fits in `min(320px, 100vw - 16px)` (`Menu`).

Keyboard and focus:

- On an option: F2 opens the name form; Delete opens the check of the removal; Shift+F10 and the menu key open the menu; the arrow keys, Home, End, Enter, and Space keep their actions.
- A double click on an option opens the name form (the first click selects, as now).
- In the name form: Enter saves, Escape closes, Tab moves out and saves (blur). After a save or Escape, the focus goes to the option.
- The check: the focus goes to `Cancel`; Escape and `Cancel` return the focus to its opener (D5); after `Remove`, the focus goes to the assets section.
- `Replace image`: the focus stays on the button while the picker is open and after the upload.
- The menu returns the focus to the option before `onSelect`; then each item does what its key does.

## Interfaces

```ts
// agent: src/tools/schemas.ts
export const setAssetNameSchema: z.ZodObject<{ target: typeof targetSchema; asset: z.ZodString; name: z.ZodString }>
export type SetAssetNameArgs = z.infer<typeof setAssetNameSchema>
// agent: src/tools/assets.ts
export const setAssetName: Tool<SetAssetNameArgs> // result data: { asset: Id; name: string }

// workbench-app: src/components/ProductPanel.tsx
export type ProductChange =
  | /* ...each current member */
  | { operation: 'set-asset-name'; payload: SetAssetNamePayload }
  | { operation: 'remove-asset'; payload: RemoveAssetPayload }
export interface ProductPanelProps {
  /* ...each current prop */
  /** Replaces the image of the asset. With no value, `Replace image` is disabled. */
  onReplaceImage?: (asset: Id, file: File) => Promise<ChangeOutcome>
}

// workbench-app: src/components/removal.ts
export interface RemovalImpact {
  values: number
  blocking: readonly RemovalHolder[]
  broken: readonly RemovalHolder[]
  /** The uses that a removal of an asset clears. `[]` for an entity and a component. */
  cleared: readonly RemovalHolder[]
}
export const assetRemoval: (holders: ReferenceScope, store: string, asset: Id) => RemovalImpact

// workbench-app: src/components/RemoveCheck.tsx
export interface RemoveCheckProps { kind: 'entity' | 'component' | 'asset' /* ...each current prop */ }

// workbench-app: src/components/assets.ts
export interface AssetImageField { component: Id; field: Id; accept: readonly string[] }
export const assetImageField: (asset: Asset, definitions: readonly ComponentTypeDefinition[]) => AssetImageField | undefined

// workbench-app: src/components/AssetNameForm.tsx
export interface AssetNameFormProps {
  /** The first text: the name, else the label. */
  text: string
  onSave: (name: string) => Promise<ChangeOutcome>
  onClose: () => void
  /** The first state, for the style guide. */
  initial?: { text?: string; phase?: 'sending' | 'refused'; reason?: string }
}
export const AssetNameForm: (props: AssetNameFormProps) => ReactNode

// workbench-app: src/components/AssetList.tsx (new props)
export interface AssetListProps {
  /* ...each current prop */
  onRename?: (id: Id, name: string) => Promise<ChangeOutcome>
  onRemove?: (id: Id) => void
  onReplace?: (id: Id) => void
  canReplace?: (id: Id) => boolean
  /** The current name of each asset, by ID, for the first text of the form. */
  names?: Readonly<Record<Id, string>>
  /** First states, for the style guide and the tests. */
  renaming?: Id
  menuOpen?: Id
}

// workbench-app: src/components/AssetHeader.tsx (new props)
export interface AssetHeaderProps {
  /* ...each current prop */
  onReplace?: (file: File) => Promise<ChangeOutcome>
  /** The media types of the file picker. */
  accept?: readonly string[]
  /** Sets the function that opens the file picker, for the row menu. */
  pickerRef?: Ref<(() => void) | undefined>
  initial?: { phase?: 'uploading'; error?: string }
}

// workbench-app: src/components/EntityInspector.tsx (new props)
export interface EntityInspectorProps {
  /* ...each current prop */
  /** Called by `Remove asset`. With no value, the button is disabled. */
  onRemoveAsset?: () => void
}

// workbench-app: src/tools/replace-image.ts
export interface ReplaceTarget { component: Id; field: Id; accept: readonly string[] }
export const replaceImage: (
  file: File,
  target: ReplaceTarget,
  send: (change: { operation: 'set-field'; payload: SetFieldPayload }) => Promise<ChangeOutcome>,
  options?: UploadOptions,
) => Promise<ChangeOutcome>
```

## Data Model

No persisted schema changes. The changed page types (`RemovalImpact` gets `cleared`; `AssetImageField` is new):

```mermaid
classDiagram
  class RemovalImpact {
    values: number
    blocking: RemovalHolder[]
    broken: RemovalHolder[]
    cleared: RemovalHolder[]
  }
  class RemovalHolder {
    store: string
    ownerKind: entity | asset
    owner: Id
    fieldLabel: string
  }
  class AssetImageField {
    component: Id
    field: Id
    accept: string[]
  }
  class Asset
  RemovalImpact --> "*" RemovalHolder
  Asset ..> AssetImageField : first image bytes field
```

## The flow

```mermaid
sequenceDiagram
  participant D as Designer
  participant P as ProductPanel
  participant T as ProductTool
  participant R as POST /import
  participant H as Workbench hub
  D->>P: Replace image, select Gold Ring.png
  P->>T: onReplaceImage(asset, file)
  T->>T: fileProblem, mediaTypeOf, acceptsMediaType
  alt refused by the page
    T-->>P: saved false, reason
  else
    T->>R: POST bytes
    alt upload fails
      R-->>T: status not 200
      T-->>P: saved false, reason
    else
      R-->>T: 200 {hash}
      T->>H: product/set-field {component, field, value: hash}
      H-->>T: outcome
      T-->>P: saved, or saved false with the reason
    end
  end
  D->>P: Delete on the row of hero
  P->>P: select hero, open the check (assetRemoval)
  D->>P: Remove
  P->>T: remove-asset {asset, clear: true}
  T->>H: product/remove-asset
  D->>H: Undo last change (bar Changes)
  H-->>P: asset and its uses back
```

## Failure Modes

| Failure                                                                  | Behavior                                                                                          | Recovery                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| The upload fails (timeout, 415, 503, link ends)                          | No input is sent. The header shows `The image is not replaced.` and the text of `uploadImage`.    | Press `Replace image` again.              |
| The upload passes and `set-field` is refused                             | The bytes stay in the hidden store with no use. The header shows the reason.                      | Press `Replace image` again.              |
| The asset goes away during the upload                                    | `set-field` names a missing component; the store refuses it. No alert shows (the header is gone). | None needed.                              |
| Two presses of `Remove` or of `Replace image`                            | The busy ref and the loading state drop the second press.                                         | None needed.                              |
| The store refuses `set-asset-name`                                       | The form stays open with the text and the reason.                                                 | Edit the text and press Enter, or Escape. |
| A different client removes the asset while the form or the check is open | The form closes; the check closes with the selection (existing rule).                             | None needed.                              |

Each action is one input. A second `set-asset-name` with the same name keeps the same part (store rule), and a second `remove-asset` of a missing asset is refused, so no action has a duplicate effect. An upload of the same bytes gives the same hash.

## Examples

MCP call of the new tool (success):

```json
{
  "name": "setAssetName",
  "arguments": { "target": "product", "asset": "a_5f0e1d2c-1111-4111-8111-aaaaaaaaaaaa", "name": "Gold ring" }
}
```

Result text: `ok` with `{ "asset": "a_5f0e1d2c-1111-4111-8111-aaaaaaaaaaaa", "name": "Gold ring" }`. The hub applies `{ "type": "product/set-asset-name", "payload": { "asset": "a_5f0e1d2c-…", "name": "Gold ring", "ids": { "componentType": "ct_…", "field": "fld_…", "component": "c_…" } } }`. With an asset ID that the product does not hold, the result has `isError: true` and the problem of the store, and the record holds no new input.

Replace from the page: `POST /import?name=gold.png` with `Content-Type: image/png` gives `200 {"hash":"sha256-…","entry":{…}}`, then the page sends `{ "type": "product/set-field", "payload": { "component": "c_…", "field": "fld_…", "value": "sha256-…" } }`. A 503 gives the alert `The image is not replaced. The workbench does not run. Start it, and try again.`

## Package Impact

| Package                            | Published or private | Bump  | Why                                                              |
| ---------------------------------- | -------------------- | ----- | ---------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private              | minor | D1: the tool `setAssetName`; the guide and the prompt.           |
| `@thrashplay/wishem-workbench-app` | private              | minor | D2 to D8: rename, replace, remove, and the row menu of an asset. |
| dependents of the two packages     | private              | patch | The gate of the changesets asks each dependent for a changeset.  |

The dependents are those that `review-gate.mjs` names (for example `@thrashplay/wishem` and `@thrashplay/wishem-docs-check`). The docs change of Task 6 touches no package code; it gets an empty changeset when no package file changes.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- A test of the agent tool uses the fixture of `agent/src/tools/assets.test.ts` (`startFixture`, `toolContext`, `USED`, `HOLDER_ENTITY`) and checks the record: the type, the payload, and the source.
- A component test of `workbench-app` uses Testing Library in the form of `AssetList.test.tsx`, `RemoveCheck.test.tsx`, `ProductPanel.test.tsx`, and `ProductTool.assets.test.tsx`. A test of an input checks the type and the payload that `sendInput` gets.
- `replace-image.ts` gets a unit test with a fake `fetch` (as `tools/upload.test.ts`) and a fake `send`.
- Each style guide specimen of a new state gets an entry in the axe test of the style guide (`ProductPanelSpecimens.test.tsx`, or the specimen test of its file). Only CI compares screenshots; the task takes the new baselines from the CI run of its pull request (`ci-baselines.mjs`).
- The browser test `tests/asset-actions.guide.spec.ts` follows the margin rule of the test guide: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and no process stays after a pass or a failure. It starts its own server (as `tests/asset-select.guide.spec.ts`) on the port name `asset-actions` (`tests/e2e-urls.ts`) and has the project `asset-actions` in `playwright.config.ts`.

## The test guide

The section "Rename, replace, and remove an asset" of `docs/milestones/manual-game-creation-r1.md`. Each step uses the repository root and Node.js 26. The automated test is `nodejs/wishem/workbench-app/tests/asset-actions.guide.spec.ts`.

1. Copy the sample product to `D=$(mktemp -d)`. Add the entity of `nodejs/wishem/workbench-app/tests/fixtures/type-panel/entity.json` two times to `entities` of `model/state.json` in the copy, with two new entity IDs and component IDs. Start the workbench on the copy (as in "Import a JPEG file and a WebP file", step 3).
2. Drop `tests/fixtures/import/drop/hero.png`. Select the new asset in the field `image` of the `Sprite` component of each of the two entities. Result: the row of the asset shows `hero` and `2 uses`.
3. Focus the row `hero` and press F2. Type `Hero` and press Enter. Result: the row shows `Hero`, and the closed select `image` of each entity shows `Hero` and the short ID. (AC3, AC7)
4. Press `Run`. Select the asset `Hero`, press `Replace image`, and select `tests/fixtures/import/drop/Gold Ring.png` (a second PNG). Result: the header shows the new picture, and the stage draws the new picture for each of the two entities. (AC4)
5. Press `Pause`. Focus the row `Hero` and press Delete. Result: the check shows `Remove the asset Hero · <short ID>?`, `It clears 2 uses.`, and two lines. Press `Remove`. Result: the row is gone, and the field `image` of each entity has no value. (AC5, AC7)
6. Press `Undo last change`. Result: the row `Hero` is back with `2 uses`, and each field `image` names it again. (AC6)
7. Open the row menu of `Hero` with a right click. Result: the items `Rename`, `Replace image`, and `Remove`. Choose `Rename`. Result: the name form opens. Press Escape.
8. Wish path: run `node nodejs/wishem/workbench-app/scripts/call-tools.ts` with a `setAssetName` call on a copy of the sample product (the form of the test guide of #2049). Result: the line of `setAssetName` is `ok`, and `query` gives the name.

Steps 2 to 7 are the browser test. Step 8 is in `agent/src/tools/assets.test.ts`.

## Risks / Trade-offs

- [The name form over the row hides the row and can cover the next row when the alert wraps] → The form is short-lived, it closes on a blur, and the alert is one line in a wide panel.
- [`Replace image` keeps the old bytes in the hidden store] → The undo needs them; each change of a `bytes` value keeps them in the same way now.
- [A Delete press in a text field reaches the row] → The key handler of the option acts only when the event target is the option itself.
- [The menu and the roving focus of the listbox conflict] → The option calls `target.onKeyDown` first and the list acts only when `defaultPrevented` is false (contract of `Menu`).
- [#2234 is open: a removal while a script runs can stop the script] → Not fixed here. The test guide presses Pause before step 5.
- [#2174 is open: `structure.guide.spec.ts` fails on a focus race in CI] → Not fixed here. Task 2 runs `structure.guide.spec.ts` and reports a failure with the #2174 text.
- [PR 2001 (#1917), change 1640-go-to-problem, and 1665-plan change the same files] → Tasks 2 to 5 apply after PR 2001 merges. The implementer reads `AssetList.tsx` on main first (the filter and the long list) and reports a difference. Order: PR 2001, then Task 1 (independent), then Tasks 2 to 6. 1640 and 1665 rebase on 1907, or the reverse, as the lead rules.

## Migration Plan

No migration. The record format and the payloads stay the same.
