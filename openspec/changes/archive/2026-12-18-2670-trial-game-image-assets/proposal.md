---
issue: https://github.com/twin-digital/opus/issues/2670
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

In dry runs 2 and 3 of image trial 1, the first wish for an image asset made the in-app agent change the type `Image` of the fixture game. The cause is in the fixture, not in the agent. The image pipeline needs an image type: a component type with a `bytes` field for images and the `number` fields `width` and `height`. A project that `wishem new` writes has that type. The fixture game `@thrashplay/wishem-trial-game` has a copy of the older `Image` type of the sample product, with only the `bytes` field. So no slot asset was an image asset, `addImageAsset` refused, and the agent added `width` and `height` to the type itself.

That change had three effects in each dry run:

- The agent changed a model file of the product before the designer made art. The README of the fixture tells the designer to change no model file.
- The agent did not see the slot assets, because they were not image assets and had no name. It made a second asset with the name of the slot (`player-ship`), with a new file. The final check reads the slot file, so the new art did not count. The designer then used more wishes to move the pipeline to the slot asset (dry run 2: the final check said `from a file`; dry run 3: a duplicate asset to remove).
- The type change gave the 13 slot assets a pipeline at once, as a side effect of a wish about one asset.

Image trial 2 (#2671) has 35 slots. The same fault would cost more wishes there, and it would mix a fixture fault into the measures of the designer.

## What Changes

- The type `Image` of the fixture gets the `number` fields `width` and `height`, with the field IDs of the type `Image` that `wishem new` writes. The fixture is then an image project at its start, as the README says.
- Each slot asset gets a component of a type `Name`, with the name of its slot. The type `Name` is the type that the workbench makes when it names an asset. The agent and the designer find the slot asset by its name.
- The fixture holds no pipeline. At the start of the workbench, the image pipeline gives each slot asset a pipeline with one `File` stage that holds its placeholder. No wish and no model change is necessary for this.
- A test of `@thrashplay/wishem-image-trial` reads the real fixture and checks that it is an image project: each slot asset is an image asset with its slot name, a new image asset needs no type change, and each slot asset can get its pipeline.
- `wishem-image-trial measures` gets the measure `product type changes`: the component types of the product that the run added, changed, or removed, against the fixture. A later run shows a type change of the agent in its measures.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/asset-trial/trial-game`: the fixture has an image type, each slot asset is a named image asset, and the workbench gives each slot asset its pipeline (three new requirements). Change 2664 adds this capability; this change adds requirements to it.
- `wishem/asset-trial/image-trial-measures`: the measure of the product type changes of a run (a new requirement).

## Impact

- `nodejs/wishem/trial-game`: the project model (`definitions/` of `Image` and a new `Name` type, `state.json`), the tests, `README.md`.
- `nodejs/wishem/image-trial`: a new test of the fixture, `src/measures.ts` and its test, `README.md`.
- No package is added or removed. No dependency between packages changes. No change at the C4 context or container level, and no new store.
- The build of this change starts after change 2664 (#2664) merges, because both change the model of the fixture.
