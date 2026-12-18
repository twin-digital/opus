# Design

## Context

See proposal.md, "Why". The facts below come from the code on `main` and from the model files and the wish replies of the copies of dry runs 2 and 3. No text of the vision, the brief, or a wish is in this change.

- `image-pipeline/src/definitions.ts`: `IMAGE_REQUIRES` is `bytes` (`image/*`), `width` (`number`), and `height` (`number`). `imageType(product)` is the first type that meets it. `imageOf(state, asset)` is the first component of an asset whose type meets it.
- `image-pipeline/src/actions.ts`: `newImageAsset` refuses with `The product has no image type: a component type with the fields bytes, width, and height.` when `imageType` gives no type. With a name, it names the asset through `setAssetName`, which uses the type whose label is `Name` (or makes one).
- `image-pipeline/src/reconciler.ts`: rule R5 (`adopt`) gives each image asset with no pipeline a pipeline entity in the workbench model. An asset with a picture gets one `File` stage that holds it. R5 runs at the start of the workbench and after each change of the model.
- `workbench-archive/src/launcher/new-project.ts`: `wishem new` writes the type `Image` (`ct_2835dcbe-…`) with `bytes` (`fld_88820135-…`), `width` (`fld_3d0f6c1e-9a7b-4e52-8c41-6b2f9d0a7e13`), and `height` (`fld_a4c82f57-1b3d-4c9e-95f0-7e6a1d2b8c44`). The sample product keeps the older type with `bytes` only, and `wishem new` replaces it.
- `trial-game/project/product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json` is the older type, with `bytes` only. Each slot asset has one `Image` component and no name. `trial-game/README.md` says that `project/` has the layout that `wishem new` writes, and that each piece of art is one image asset. Neither is true on `main`.
- `image-trial/src/made-fixture.ts` (the test model of `made`) has an `Image` type with `width` and `height`. So the tests of `image-trial` did not see the fault of the real fixture.
- `image-trial/src/made.ts`: `assetOfSlot` finds the asset of a slot by its file `assets/<slot>.png`, and `readCopy` reads the product model, the workbench model, and the stage types of a copy.
- What the dry runs did: at the first wish for an image asset, the agent added `width` and `height` to the type `Image` with new random field IDs (`addField`), and the image pipeline then adopted all 13 slot assets. The agent also made a new asset with the name of the slot and a new file, which is not the slot asset. In dry run 2 the designer used one more wish to move the pipelines to the slot assets after the final check said `from a file`. In dry run 3 the agent reported two assets named `player-ship`, and the next wish removed the duplicate.

## Goals / Non-Goals

Goals: a fresh copy of the fixture is an image project with a named image asset for each slot, so that the first image wish needs no type change and finds the slot asset; a test that reads the real fixture and fails on this fault; a measure that shows a product type change in each later run.

Non-goals:

- A change of the in-app agent, of its guide, or of the image pipeline. The agent did the correct thing for a product with no image type. See D1.
- A refusal of a duplicate asset name in `newImageAsset`. See "Findings outside the scope".
- Pipelines in the fixture. See D3.
- The slots, the frames, and the floor of image trial 2: change 2664 owns them. This change works on the slot list of the manifest, whatever its length.

## Decisions

### D1: Fix the fixture, not the agent

The fixture is the fault: it is not what `wishem new` writes, and its README says that it is. With the fixed fixture, the agent has no reason to change a type.

Alternatives:

- Make `width` and `height` optional in `IMAGE_REQUIRES`. This changes the contract of the image pipeline for all products, and the pipeline writes the size to those fields at a restore (`restore.ts`).
- Tell the agent in its guide to ask before it changes a type. This adds a question to each first image wish of each project with an older type, and it does not make the slot assets image assets.

### D2: The slot assets get the names of their slots

Each slot asset gets a `Name` component with the slot name. The type `Name` has the shape that `setAssetName` makes: label `Name`, one `string` field with label `Name`. Its IDs are new fixed IDs of the fixture. So the agent and the designer find the slot asset by the name that the brief and the manifest use, and `setAssetName` uses this type for each later name.

Alternative: no names, and the agent finds a slot by its file. The query tools of the agent list assets by name, and the dry runs show that the agent made a duplicate when the slot had no name.

### D3: The fixture holds no pipeline

The fixture holds no pipeline entity. At the start of the workbench, R5 gives each slot asset a pipeline with one `File` stage of its placeholder. A pipeline in the fixture would need the marks of the stage types (`componentMark`), which change with each change of the code of a built-in stage type, so the fixture would go out of date with no visible fault.

The `Image` components of the slot assets hold no `width` and no `height` value. The pipeline that R5 makes has no size, and a value on the target that does not agree with the pipeline would mislead. The designer or the agent sets the size of the result (`setResult`), as in the dry runs.

### D4: A test of the real fixture in `image-trial`

`image-trial` depends on `@thrashplay/wishem-image-pipeline` and `@thrashplay/wishem-trial-game`, so its test can check the fixture against the real contract with no new dependency. The new test `src/fixture.test.ts` reads the project of the package `trial-game` with `readCopy` and checks the scenarios of the three new requirements of `wishem/asset-trial/trial-game`. The workbench model of the fixture does not hold the definitions of the built-in types; the test adds `builtInDefinitions` to it, as the workbench does at its start, before it asks `actions.adopt`.

`trial-game` keeps its own test of the file shape (the field IDs and the names), with no new dependency.

### D5: The measure `product type changes`

`measures` reads the product definitions of the copy and of the fixture project (`projectFolder` of `trial-game`, at the commit of the pin) and compares them by ID. A type is changed when its JSON differs after a parse (so a change of the format of the file is not a change). The value is a table `{ added, changed, removed }`. The measure holds no label and no wish text. A copy whose product model cannot be read gives `not recorded (product/model/definitions)`.

Alternative: a gate at submit that refuses a run with a type change. The designer may have a reason to add a type, and a gate stops a paid run. A measure shows the change and stops nothing.

## Interfaces

No exported function or type changes. The CLI output of `wishem-image-trial measures` gets one line (see "Examples"), and `private/measures.json` gets one entry:

```ts
// @thrashplay/wishem-image-trial, src/measures.ts (the existing type)
interface Measure {
  name: 'product type changes'
  value: { added: number; changed: number; removed: number } | `not recorded (${string})`
  source: 'product/model/definitions of the copy and of the fixture'
}
```

## Data Model

Modified: the type `Image` of the fixture (two fields). New: the type `Name` of the fixture, and one `Name` component on each slot asset. The pipeline entity is in the workbench model, and R5 makes it at the start (not in the fixture).

```mermaid
classDiagram
  class Image {
    bytes : image/*
    width : number
    height : number
  }
  class Name {
    Name : string
  }
  class SlotAsset {
    file : assets/slot.png
  }
  class Pipeline {
    File stage
    Result
  }
  SlotAsset "1" --> "1" Image : component
  SlotAsset "1" --> "1" Name : component
  Pipeline "1" --> "1" Image : target
```

## Examples

`wishem-image-trial measures /t/run-1` after a run with no type change (the other lines are as before):

```text
product type changes                added 0, changed 0, removed 0  product/model/definitions of the copy and of the fixture
```

After a run of the copy of dry run 3 (two new field IDs on `Image`; the type `Name` that the agent made): `added 1, changed 1, removed 0`. After the fix, the fixture has the type `Name`, so a later name adds no type.

The test of the fixture, before the fix:

```text
FAIL src/fixture.test.ts > the fixture game > is an image project
AssertionError: expected undefined to be defined (imageType of the product)
```

## Failure Modes

No network call, no scheduled job, and no multi-step write. The fixture change is files. The measure only reads files, and a missing or not correct model gives `not recorded`.

## Package Impact

| Package                          | Published | Bump  | Why                                                             |
| -------------------------------- | --------- | ----- | --------------------------------------------------------------- |
| `@thrashplay/wishem-trial-game`  | private   | patch | The fixture is an image project with named slot assets (a fix). |
| `@thrashplay/wishem-image-trial` | private   | minor | The measure `product type changes`, and a test of the fixture.  |

## The architecture document

No task adds a command, a store, a read or a write of a store, a package, or a dependency. No task changes `docs/architecture/README.md` or `render.mjs`.

## Rules of the tests

- Run the type check, lint, and the tests of each package through `heavy.mjs`, one package for each command.
- Each new test runs first against the code before the change and fails. Show the failing run in the report of the task.
- `fixture.test.ts` reads the real project folder of `trial-game` and starts no process.

## The test guide

The results are the results after the change. Steps 1 to 3 are automated tests.

1. `pnpm --filter @thrashplay/wishem-trial-game test`. Result: each test passes, and the slot test checks the type `Image`, the type `Name`, and one named asset for each slot.
2. `pnpm --filter @thrashplay/wishem-image-trial test`. Result: `fixture.test.ts` passes: the product has an image type, each slot has one named image asset, and `actions.adopt` gives each slot asset a pipeline with one `File` stage of its placeholder.
3. `measures.test.ts`: a copy with one added type and one changed type gives `added 1, changed 1, removed 0`; a copy with no product model gives `not recorded (product/model/definitions)`.
4. `fresh-copy /t/c`, then `wishem workbench /t/c`, and make the wish `Give the slot player-ship a Generate step.` with a fake image service. Result: the agent changes the pipeline of the asset `player-ship`, the type `Image` stays as in the fixture, and no second asset with the name `player-ship` exists. This step needs a workbench and the model of the in-app agent; the dry run of #2671 does it, and its measure `product type changes` is `added 0, changed 0, removed 0` when the designer adds no type.

## Owner decisions (recommendations)

These are open. The plan uses the recommendation of each. The lead records the answer of the owner.

1. **Where to fix the fault.** Recommendation: the fixture (D1). Options: the fixture; optional `width` and `height` in the image pipeline; a rule in the guide of the agent.
2. **Names on the slot assets.** Recommendation: yes, the slot name on each slot asset (D2). Option: no names.
3. **Pipelines in the fixture.** Recommendation: no; the workbench adopts each slot asset at its start (D3). Option: a pipeline entity for each slot in the workbench model of the fixture, with the size of the slot on its result.
4. **A measure or a gate.** Recommendation: the measure `product type changes`, with no gate (D5). Options: no measure; a gate at submit.

## Risks / Trade-offs

- [Change 2664 (#2664) changes `state.json` and the slot list] → The build of this change starts after #2664 merges. Each test and each step works on the slot list of the manifest, not on a fixed count.
- [Changes 2668, 2665, 2666, and 2667 change `image-trial/README.md` and `measures.ts`] → The change that merges second resolves the text. This change adds one row to the table of measures and one entry to the list of `measureRun`.
- [R5 gives each of the 35 slot assets a pipeline at the start] → Each pipeline has one `File` stage that costs no money. The dry runs did the same with 13 slot assets, after the type change.
- [The trial 1 copies of the dry runs] → A trial run uses the commit of its pin. This change has no effect on a finished run.

## Findings outside the scope

These are for the lead. This change does not do them.

- `newImageAsset` accepts a name that another asset has. In dry run 3 the agent made a second asset `player-ship`. With D2 the agent sees the slot name, but the action still permits a duplicate.
- In dry run 2 the agent moved a paid `Generate` picture to another pipeline with its price and run record (wish replies, "I copied in the picture you already paid for … with its prompt, settings, price and run record"). The measure `image cost of a result` can then count one paid picture two times.
