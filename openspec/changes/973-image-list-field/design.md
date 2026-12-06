# Design

## Context

See `proposal.md` for the reason. The brief #492 gives the decisions of the owner: images go from step to step as a list; each item holds the image, a reference to its candidate, and notes; a list field cannot push into a field of one image. `design-record.md` holds the alternatives and the facts that the planner checked on `main` (dd506db9).

## Goals / Non-Goals

**Goals:**

- One field type `image-list` whose item holds an image, an optional candidate, and notes.
- The same rules as `bytes` for the image, and the same rules as `asset` for the candidate.
- No new input type, no new store, and no new process.

**Non-Goals:**

- The batch size, the list setting, and the push of a generator (#974). `eachImage`, its cache, and the guide topic `image filters` (#975). The empty-list rule of a select step (question 1 of #492, decided in #975). The size at which a view shows only part of a list (question 3 of #492, decided in #974).
- A control that adds, removes, or edits an item in the panel. A gallery and a pick by the designer are out of the milestone.
- The removal of old candidates (#902).

## Decisions

### D1: A separate type `image-list`

`image-list` is a new member of `FieldType`, after `asset-list` in `FIELD_TYPES`: `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, `component`. `design-record.md` gives the reasons and the other options.

### D2: The value

```json
[
  { "image": "sha256-e105…d228", "candidate": "a_5f0e1d2c-…", "notes": {} },
  { "image": "sha256-41ac…07d0", "notes": { "changed": 12, "dropped": "fills 40 %" } }
]
```

- `image` (required): a content hash (`isBytesHash`). The validation does not check the bytes. A store with a byte index refuses a hash with no entry, or with a media type that `acceptsMediaType(['image/*'], …)` refuses (D4).
- `candidate` (optional): an asset ID of the same model (`checkId(…, 'a', …)` and an entry in `assetUses` with no `requires`). It is optional. This changes the Agreed item of #492 ("each item holds the image, a reference to the candidate, and notes"): an image that no candidate makes, for example one that the agent sets with `setField`, or one that a step makes with no candidate, is a correct item. A candidate is a use: the store refuses `remove-asset` while an item names the asset.
- `notes` (required, `{}` is correct): a plain object. Each key is a text that is not empty. Each value is a string, a finite number, or a boolean. One fixed form makes the reads of a later step simple (`item.notes.changed`). A measure step of #975 gives the reason of a dropped image as a note.
- No other key. No `accept` and no `requires` on the field: the item media type is always `image/*`.
- An item can repeat. `[]` is a value that differs from no value. No cap on the length (as `asset-list`).

The validation builds a new plain object for each item with only the three keys, and a new `notes` object, so the model holds a copy and no getter of the input. A `candidate` with the value `undefined` counts as no candidate, and the copy omits the key. The copy of `notes` uses `Object.fromEntries`, so a note named `__proto__` is an own key. Messages, with `<at>` = `Entity <ID> has the field "<label>" of "<type>", which has an item at the index <i> that`:

| Case                   | Message                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| value not a list       | the message of a value of the wrong type (`… but the type of the field is "image-list"`)            |
| item not an object     | `<at> is not an object`                                                                             |
| other key              | `<at> has the key "<key>", but an item has only "image", "candidate", and "notes"`                  |
| bad `image`            | `<at> has the image <value>, which is not "sha256-" and 64 hexadecimal digits in lowercase`         |
| bad `candidate` ID     | the `checkId` text with the thing `<at> has a candidate that`                                       |
| `candidate` names none | `<at> has a candidate that refers to the asset "<ID>", and no asset has that ID`                    |
| `notes` not an object  | `<at> has no "notes" object`                                                                        |
| bad note               | `<at> has the note "<name>" with the value <value>, but a note is a string, a number, or a boolean` |
| empty note name        | `<at> has a note with an empty name`                                                                |

Each problem has the path `[…fieldPath, i]`, `[…, i, 'image']`, `[…, i, 'candidate']`, or `[…, i, 'notes', name]`.

### D3: The requirement of a component field

`readRequirements` of `validate-model.ts` already takes each `FieldType` as the `type` of an item, and refuses `accept` on an item that is not `bytes`. `meetsItem` compares the types, so `image-list` against `bytes` fails in each direction. The change adds no code here. It adds the tests of the spec (`references.test.ts`, `validate-model.test.ts`, `update/src/through.test.ts`) and the text of the guide. The message of a write that is not valid is the message of #926 with `describeRequirementItem`.

### D4: The store and the byte index

- `set-field` and `clear-field` need no change: `withFields` runs the validation and keeps the copy. `isEqual` sorts the keys, so notes in a different key order are equal (the part stays).
- `locateList` refuses an `image-list` field with the message of a field of another type. `LIST_KINDS` stays with two keys; the text of the message does not change.
- `remove-asset`: the validation of the next model gives the problem of D2 at the candidate. The current code of `removeAsset` runs the validation, so the refusal comes with no new branch. The task checks it with a test.
- `bytesProblems` (`byte-index.ts`) also walks the items of each `image-list` value. It takes the part before the input as a fourth argument, and `checkBytes` of `store.ts` passes it. An item image that an item of that part already holds gives no problem, so a start that found no bytes for an item image (D6) does not block each later input. A hash with no entry: `<Kind> <ID> has the image "<hash>" at the index <i> of the field "<label>" of "<type>", and the byte index "<id>" has no bytes with that hash`. A media type that is not an image: `…, which is bytes of the media type "<type>", and an item of a list of images accepts only "image/*"`. The path is `[list, owner, 'components', c, 'fields', fieldId, i, 'image']`.
- New export of `core`: `modelHashes(model): ModelHash[]`, each hash of a `bytes` value and of an item image, with its place. `host-nodejs` uses it (D6).

### D5: The generated types and the run

- `scripts`: `PropValue` gets `readonly ImageItem[]`. `propType` gives `readonly IMAGE_ITEM[] | undefined`, with `IMAGE_ITEM` the inline text `{ readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }`. The text is inline so that the generated file imports nothing new (a script folder of a project resolves only `@thrashplay/wishem-scripts`).
- `renderer-react`: `valueType` gives `readonly IMAGE_ITEM[]` and `propType` adds `| undefined`. The same inline text. The PixiJS and Godot renderers pass a value as it is, so they need no change (the task reads their props code and reports a renderer that does not).
- `update`: `freezeValue` of `through.ts` and of `scripts/src/lookups.ts` gives a frozen copy of the list, of each object item, and of its `notes`. The store part is frozen only in the process of the store: in the script process of the workbench the state comes from an IPC message (`construct-manager/src/script-host/process.ts`) and is not frozen. The cast `as string[]` becomes `as readonly unknown[]`. A test goes through the script process (the pattern of the `script-host/host*.test.ts` files) and shows that an assignment to `images[0].notes.x` in a handler throws; the implementer breaks the item freeze once to show that it fails.
- `construct-manager`: `namedBy` gives `{ kind: 'asset', id: item.candidate }` for each item with a string `candidate`.

### D6: The byte storage

`bytesValues` (`model-bytes.ts`) and `bytesHashes` (`model-folder-storage.ts`) use `modelHashes` of `core`. An item image is a value with `list` and an `item` index. It has no asset file: `readModelBytes` filters each value with an `item` out of `assets` in the map step and in the search of `assets/`, and `assetValues` (`asset-files.ts`) stays with `bytes` values only. The start reads its bytes from the hidden store. A hash with no bytes does not fail the start: `readModelBytes` gives one warning in `warnings` for each such item (the entity or asset, component, field, index, and hash), and the byte index holds no entry. The panel then shows the image as `not shown`. `addEntries` sends `bytes/add` before `replace-model`. `product-build` gets the entries through `readModelBytes` with no code change, and the build writes `bytes/<hash>` (a test proves it).

### D7: The agent

- `schemas.ts`: `valueSchema` becomes a union with `z.array(imageItemSchema)`, where `imageItemSchema` is `z.object({ image: z.string(), candidate: z.string().optional(), notes: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])) }).strict()`. The description names the item form.
- `query.ts`: `uses` counts each string `candidate` of an `image-list` value.
- `mcp.ts`: `removeAsset` says that a candidate of an item also blocks it.
- Guide: `model-contract.md` (the row `image-list`), `assets.md` (the item form, the example item, no asset file, `add-reference` does not apply), `view-api.md` (the row of the prop type), `script-api.md` (the write of a list replaces the list; a list cannot go into a `bytes` field; one example `push` that passes the type check).

### D8: The panel

`ProductPanel` gives an `image-list` field `{ assets: assetListView(model, field).assets }`: with no `requires`, each asset of the model is an option, so `FieldRow` finds the text and the short ID of each candidate. `FieldRow` gets a branch for `image-list` (`isImages`). It uses `Thumbnail` with the hash of the item and `bytesUrl`. It sends nothing but `onClear`. `assetUses` (`assets.ts`) counts each candidate. No new component and no new token (see "UI").

### D9: Notes on the panel

The row sorts the notes by name (`localeCompare`), because the order of the keys is not part of the value. A number shows as `String(value)`, a boolean as `true` or `false`.

## Interfaces

`@thrashplay/wishem-core` (`src/model.ts`, `src/byte-index.ts`, exported from `src/index.ts`):

```ts
export type FieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'reference'
  | 'reference-list'
  | 'bytes'
  | 'asset'
  | 'asset-list'
  | 'image-list'
  | 'component'

/** One item of an `image-list` value. */
export interface ImageItem {
  /** A content hash of image bytes. */
  readonly image: string
  /** The ID of an asset of the same model. */
  readonly candidate?: Id
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

export type FieldValue = string | number | boolean | readonly Id[] | readonly ImageItem[]

/** A hash of a `bytes` value, or of the image of an item when `item` is set. */
export interface ModelHash {
  list: 'entities' | 'assets'
  ownerIndex: number
  ownerId: Id
  componentIndex: number
  componentId: Id
  fieldId: Id
  fieldLabel: string
  typeLabel: string
  hash: string
  /** The index of the item in an `image-list` value. */
  item?: number
}

/** Each hash of the model, in the order of the owners, the components, the fields, and the items. */
export const modelHashes: (model: Model) => ModelHash[]
```

`@thrashplay/wishem-scripts` (`src/types.ts`): `PropValue = string | number | boolean | readonly string[] | readonly ImageItem[] | undefined` (`ImageItem` imported as a type from `core`).

`@thrashplay/wishem-workbench-app` (private): `FieldRow` takes `assets`, `bytesUrl`, and `imageStates` (thumbnail states for specimens) also for an `image-list` field. `InspectedComponent.targetFields[fieldId]` of an `image-list` field is `{ assets }`.

## Data Model

The schema of `state.json` changes: a `FieldValue` can be a list of items. Modified: `FieldValue`. New: `ImageItem`. The relationship "Uses" from `FieldValue` to `Asset` (zero or more) already exists and now also covers a candidate, so the entity diagram of the model folder keeps its shapes. Its `alt`, its `render.mjs` description, the container row of the hidden byte stores in `README.md`, and the text of the hidden byte store diagram change (Task 3).

```mermaid
erDiagram
  Component ||--o{ FieldValue : holds
  FieldValue }o--|| FieldDefinition : "is a value of"
  FieldValue ||--o{ ImageItem : "holds (image-list)"
  ImageItem }o--o| Asset : "candidate"
  ImageItem }o--|| Bytes : "image (hash)"
  FieldValue }o--o{ Asset : "Uses (asset, asset-list, image-list)"
```

```mermaid
classDiagram
  class FieldDefinition {
    id: Id
    type: FieldType
  }
  class ImageListValue {
    <<FieldValue>>
    readonly ImageItem[]
  }
  class ImageItem {
    image: string
    candidate?: Id
    notes: Record~string, string|number|boolean~
  }
  FieldDefinition <.. ImageListValue : type image-list
  ImageListValue *-- "0..*" ImageItem
  ImageItem --> "0..1" Asset : candidate
```

## The path of a write through a reference

```mermaid
sequenceDiagram
  participant C as Link client
  participant H as Hub of the workbench construct
  participant U as Update subsystem
  participant P as Workbench script process
  participant S as Store store
  participant M as Storage subsystem
  C->>H: update/send { component: snap, name: push }
  H->>U: apply
  U->>P: call the handler push (parts store, bytes)
  P-->>U: { through: { target: { images: [C] } } }
  U->>U: throughWrites: checkComponentReference(target)
  alt the target has images of the type image-list
    U->>S: set-field { component: select, field: images, value: [C] }
    S->>S: validate items, check the byte index
    S-->>H: next part (images of select = [C])
    H-->>C: accepted
    H->>M: the part store
    M->>M: write state.json (no asset file for the item image)
  else the target field is bytes (a list into one image)
    U-->>H: ReferenceWriteError (requirement)
    H-->>C: rejected: The reference "target" is not valid: …
  else an item that is not correct
    S-->>H: InputRefusedError (index and key)
    H-->>C: rejected with the problems
  end
```

## Failure Modes

| Failure                                                      | Behavior                                                                                               | Recovery                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| An item image has no entry in the byte index                 | The store refuses the input; the record holds nothing                                                  | Put the bytes first (`putImage`, `bytes.put` of #948)    |
| A clone with no `.wishem/blobs/` and a list of images        | The start prints one warning for each item image with no bytes; the row shows `not shown`              | Start, then run the step again; or copy `.wishem/blobs/` |
| A hand edit of `state.json` with an item that is not correct | The storage sends the model, the store refuses it, and the storage keeps the file (the rule of `main`) | The person corrects the file                             |
| A write through a reference of a list into a `bytes` field   | A handler error: a fault in a product construct, a refused input in the workbench                      | Set the target to a step with an `image-list` field      |
| `remove-asset` of a candidate                                | Refused                                                                                                | Replace or clear the list first                          |
| A handler returns an item with a getter or a Proxy           | The rule of #1058 of a list value (no change)                                                          | #1058                                                    |

Each input is idempotent: a second `set-field` of an equal list keeps the part, and a second `clear-field` of no value keeps it.

## Examples

A link client sends, and the hub accepts:

```json
{
  "type": "store/set-field",
  "payload": {
    "component": "c_6b1f0c2e-3a4d-4e5f-8a9b-0c1d2e3f4a5b",
    "field": "fld_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    "value": [
      {
        "image": "sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0",
        "candidate": "a_7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f",
        "notes": { "changed": 12 }
      }
    ]
  }
}
```

The result: `{ "ok": true, "seq": 14 }`.

The same input with `"notes": { "size": { "width": 32 } }`:

```json
{
  "ok": false,
  "reason": "invalid",
  "problems": [
    {
      "message": "Entity e_1d2e3f4a-5b6c-4d7e-8f90-a1b2c3d4e5f6 has the field \"images\" of \"Step\", which has an item at the index 0 that has the note \"size\" with the value {\"width\":32}, but a note is a string, a number, or a boolean",
      "path": ["entities", 2, "components", 0, "fields", "fld_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", 0, "notes", "size"]
    }
  ]
}
```

A handler of the step `snap` writes a list into the image of an asset:

```text
wishem: problem: The reference "target" is not valid: the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a of the type "Image" has no field "images" of the type "image-list".
```

## UI

The look follows the list control of a list of assets of #955: the same thumbnail, the same text of an asset, and the same states. The row is read only except `Clear` (`design-record.md` gives the two other options).

```
images         IMAGE-LIST
               1. ┌────┐ Image, Generation  A_5F0E1D2C        [Clear]
                  │ ▓▓ │ no notes
                  └────┘
               2. ┌────┐ no candidate
                  │ ░░ │ CHANGED  12
                  └────┘ DROPPED  fills 40 %
```

- Components: `FieldRow` (new branch), `Thumbnail` (no change, decorative), `Button` (no change). No new token, no new component.
- Markup: `<ol aria-labelledby=<label id>>`; each `<li data-item>` holds the thumbnail, a `<span>` with the candidate text, and a `<dl>` with a `<dt>` (mono label) and a `<dd>` (`text-ui text-fg`) for each note, or `no notes`. The number of the item is the list marker: `<ol className='grid list-decimal gap-2 pl-6'>` (the preflight of Tailwind removes the marker, so the classes are required).
- States: items with images; `empty list`; `no value`; clearing (`Clear` disabled, `aria-busy="true"` on the list, the label `Saving`); not cleared (the alert line `The value is not cleared. <reason>`); no clear function (`Clear` disabled); the image states of the thumbnail (no image cannot happen: an item always has an image; not shown; loading). Light mode and dark mode.
- Narrow viewport: the row follows its container (`@lg`). Below 512 pixels, the control spans the two columns. A long note value wraps beside the thumbnail, and `Clear` stays in view. The specimen "Field row, image list, narrow" (`Narrow.tsx`, a box of 320 pixels with a long note value) and step 9 of the test guide check it.
- Keyboard and focus: the items have no control, so the Tab order of the row is `Clear` only. After a clear, the focus stays on `Clear` (disabled with `focusableWhenDisabled`, as on `main`).
- Style guide: the seven specimens of `wishem/design-system/component-catalog` "The style guide shows the field row of a list of images", in `ProductPanelSpecimens.tsx` (group `product`), with the images `RING_HASH` and `WIDE_HASH` of `AssetSpecimens.tsx` and `specimenBytesUrl`. The screenshots are `tests/__screenshots__/components-product-{light,dark}.png`.

## Package Impact

| Package                                | Published | Bump  | Changeset                                            |
| -------------------------------------- | --------- | ----- | ---------------------------------------------------- |
| `@thrashplay/wishem-core`              | no        | minor | `973-01-image-list-core`: the type and `modelHashes` |
| `@thrashplay/wishem-scripts`           | no        | minor | `973-02-image-list-scripts`: the script types        |
| `@thrashplay/wishem-renderer-react`    | no        | minor | `973-02-image-list-view-types`: the view types       |
| `@thrashplay/wishem-update`            | no        | patch | `973-02-image-list-update`: the frozen items         |
| `@thrashplay/wishem-construct-manager` | no        | minor | `973-02-image-list-construct-manager`: `namedBy`     |
| `@thrashplay/wishem-host-nodejs`       | no        | minor | `973-03-image-list-bytes`                            |
| `@thrashplay/wishem-product-build`     | no        | none  | a test only                                          |
| `@thrashplay/wishem-agent`             | no        | minor | `973-04-image-list-agent`                            |
| `@thrashplay/wishem-workbench-app`     | no        | minor | `973-05-image-list-panel`                            |

No change is breaking: a model of `main` stays correct, and no input or export goes away. A consumer that switches over `FieldType` with no default branch gets a type error; the packages above are the ones that do so.

## Tests and fixtures

- Each wait in a test with real processes or a browser has its own limit of at least 3 times the expected time, and the sum of the limits is less than the timeout of the test. A test leaves no process behind on a pass or a failure: it closes the workbench and kills the process group of each child that it starts.
- A test of a rewind targets the sequence number BEFORE the input to undo, and uses a history in which each restored value differs from the value before the rewind (`[A, B]` against `[C]`).
- No test sends a signal or an event during a start, so no hold point is necessary. A test that must do so later uses an event as the hold point, not a delay or a poll.
- The tests with real processes run with Node.js 24 and Node.js 26.
- An implementer that writes a test of real processes after its code breaks the code on purpose once, shows the failing run, and restores the code.
- Constants: `RING` (`H1`) and `RING2` (`H2`) of `workbench-app/src/test/start-bytes-guide.ts`; `H3`, a third PNG of 2 by 2 pixels that the test makes with `putImage`.
- Fixture `workbench-app/tests/fixtures/image-list/`: `model/` is the base workbench model plus the types `Image` (`bytes` field `image`, `accept: ["image/png"]`) `Still` (`bytes` field `images`), and `Step` (`image-list` field `images`, `component` field `target` with `requires: [{ "name": "images", "type": "image-list" }]`), the assets `first` (`H1`) and `second` (`H2`) with their asset files, the entity `still` (a `Still` component, `images` = `H1`), and the entities `snap` (`images` = `[{ H1, candidate first, notes {} }, { H2, notes { changed: 12, dropped: "fills 40 %" } }]`, `target` = the `Step` of `select`) and `select` (`images` = `[{ H2, candidate second, notes {} }]`, no `target`). `scripts/` is the scripts folder of the base workbench plus `Step.ts` with the handler `push` (`({ images }) => ({ through: { target: { images: images ?? [] } } })`), `Step.script.json`, and `Step.script.gen.ts`.
- E2e mode `--image-list`: port 4205 (no other package uses it; #971 takes 4204), flag group `withProduct` and not `withProductCode`, the folders `.e2e-image-list-model-<id>/`, `.e2e-image-list-product-<id>/`, and `.e2e-image-list-wb-views/`, as `--asset-list`.

## The test guide

The results are the results after the change. `main` has no `image-list` type. Automated tests: `workbench-app/src/start.image-list.guide.test.ts` (steps 1 to 6: `startWorkbench` with copies of the fixture and the sample product, a tool client, and a link client; Node.js 24 and 26) and `workbench-app/tests/image-list.guide.spec.ts` (steps 7 to 9, the e2e mode `--image-list`). Limits (expected time in brackets): a start 15 s (3 s); a tool call 5 s (0.5 s); a wait for a file 5 s (0.5 s); a rewind 5 s (0.5 s); a close 10 s (2 s); a Playwright step 10 s (1 s). The timeout of each test is the sum of its limits plus 20 %.

1. Copy the fixture model, the fixture scripts, and the sample product to a temporary folder, and start the workbench with them (`scripts` set to the copy). Result: the part `store` holds `snap` with two items and `select` with one item; the part `bytes` holds `H1` and `H2`; no warning about `snap`.
2. Call `putImage` for the target `workbench` with a third grid of pixels. Result: the hash `H3`, `.wishem/blobs/H3` holds the bytes, and `assets/` has no new file. Call `setField` for `images` of `snap` with `[{ image: H3, candidate: first, notes: { changed: 3 } }]`. Result: one `store/set-field`; `state.json` holds the one item; `assets/` and `asset-files.json` do not change.
3. Call `setField` for `images` of `snap` with an item whose image is `sha256-` and 64 zeros, then with an item with no `notes`, then with the candidate set to the ID of the entity `select`. Result: three error results; the first names the hash, the second names `setField` (the schema refuses an item with no `notes`), the third names the prefix `a_`; the record has no new input; `state.json` does not change. Call `removeAsset` for `first`. Result: an error result that names the ID of the entity `snap`, `images`, and the index `0`.
4. Send `update/send` with the name `push` for the `Step` component of `snap` through the link client. Result: accepted; `images` of `select` is the one item of `H3`; `state.json` holds it. Send `hub/rewind` to the sequence number before the `update/send`. Result: `images` of `select` is the item of `H2` again, in the part and in `state.json`.
5. Call `setField` for `target` of `snap` with the ID of the `Still` component of `still`. Result: `ok`; the tool `query` gives a warning that names `"images" of the type "image-list"`. Send `update/send` `push` for `snap`. Result: rejected; the problem names the script `Step`, the reference `target`, the component `<ID>` of the type `Still`, and `no field "images" of the type "image-list"`; the part `store` does not change.
6. Stop the workbench. Start it again with the same folders. Result: the part `bytes` holds `H3`, and `GET /bytes/H3` at the address of the page gives the bytes. Stop it. Edit `state.json` so that the item of `snap` names `H2` in place of `H3`, and start again. Result: the part `store` holds `H2` in that item. While it runs, edit `state.json` again to `H3`. Result: the record holds `bytes/add` for `H3` and then `store/replace-model`. Stop it, move `.wishem/blobs/H3` away, and start again. Result: the start succeeds with one warning line that names the absolute path of `state.json`, the ID of the entity `snap`, `images`, the index `0`, and `H3`; the part `bytes` has no entry for `H3`; a `setField` for another field of `snap` is accepted.
7. Open the page of the e2e mode `--image-list`. Select `Workbench` in the select `Model`, and select the entity `snap`. Result: the row `images` shows the type `IMAGE-LIST` and two items: the first with the image of `H1`, `Image` and the short ID of `first`, and `no notes`; the second with the image of `H2`, `no candidate`, `changed 12`, and `dropped fills 40 %`. The assets section shows `first` with `1 use` and `second` with `1 use`.
8. A link client sends `store/set-field` for `images` of `snap` with `[{ image: H2, candidate: second, notes: {} }]`. Result: the row shows one item with no reload, and `second` shows `2 uses`. The link client sends `hub/rewind` to the sequence number before it. Result: the row shows the two items again. Activate `Clear`. Result: one `store/clear-field` whose source is `page-<hex>-input`; the row shows `no value`; the focus stays on `Clear`.
9. Resize the page to 320 pixels wide and select `snap` after a rewind of the clear. Result: the row needs no horizontal scroll, `Clear` is in view, and, after a click on the type label, the Tab key moves the focus to `Clear`, and no item has a focus stop.

The tests of the other packages (no real process): `core` (each scenario of the `core` deltas), `scripts` and `renderer-react` (the generated text and the type checks), `update` (`through.test.ts`: the replace, the empty list, the same list, the two mismatches, a frozen `ref`), `construct-manager` (`product-changes.test.ts` with a real store), `host-nodejs` (`model-bytes.test.ts` and a storage test: a start with an item hash only in the hidden store, a missing hash, a read of `state.json` that adds the entry), `product-build` (`build-product.bytes.test.ts`: `bytes.json` and `bytes/<H2>` for an item), `agent` (tools and guide).

## Open work in the same files

- #971 (`971-agent-package-tools`, final review): `core/src/model.ts` and `store.ts`, `agent/src/tools/schemas.ts`, `agent/src/mcp.ts`, `agent/guide/script-api.md`, `agent/src/guide-topics.test.ts`, `workbench-app/src/components/FieldRow.tsx`, `playwright.config.ts`, `scripts/e2e-server.ts`, `src/e2e-server.modes.test.ts`, `.gitignore`, `tests/style-guide.spec.ts`, `docs/flow/ports.md` (4194 to 4198 and 4204), `docs/glossary.md`, `docs/designer-guide.md`, the architecture README and `render.mjs`, and the READMEs of `agent` and `workbench-app`. This change edits no `style-guide.spec.ts`, and its screenshots are `components-product-{light,dark}.png`. The second change to merge rebases, keeps 4205 apart from 4204, takes the screenshots again, and runs `render.mjs --check`.
- #1264 (`1264-task-chains`, plan): `core/src/validate-model.ts` (a map of component IDs) and its test, `core/src/index.ts`, `core/README.md`, `agent/guide/script-api.md`, `docs/concepts.md`, `docs/glossary.md`, and an ADDED delta of `wishem/core/model`. It also sends `changed` for a write through a reference in a task result, so a write of a whole list through a reference works the same in a task result. Text and code merge; the change that merges second rebases and runs the core tests.

#956, #1231, and #949 change other nearby files, and #974 and #975 build on this change: see `design-record.md` "Other open work".

Open bugs that touch the same files or behavior:

- #1058 (a list value with `toJSON` or a Proxy ends the process): an item object of a handler result has the same risk. No change; the validation copy of D2 does not run before `isEqual` of `setField`.
- #1063, #1039, and #1222 (servers left on a port after a cut or a timeout, and the Vite cache): they apply to the server `--image-list` (port 4205). The implementer stops a server on 4205 by its process group, runs a test that the cache fails alone again, and reports each case.
- #1227, #1213, #1183, #1007, and #979 need no change: `design-record.md` gives the reasons.

## Risks / Trade-offs

- [A clone of a project has no hidden store, and each list of a pipeline holds derived images with no asset file, so each committed pipeline starts with warnings and with images that show `not shown`] → The start does not fail. Starting and running the step again gives the list. The architecture README and `concepts.md` say so. #1271 (files that a clone gets for item images) is the follow-up.
- [A candidate is a use, so a removal of old candidates (#902) is refused while a list names them] → #902 first replaces each list that names the candidates.
- [A long list makes a long row] → Question 3 of #492 is in #974.
- [Notes can hold any name] → The panel sorts them; #975 gives the names that the guide topic uses.

## Migration Plan

None. A model of `main` holds no `image-list` field.
