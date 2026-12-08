---
issue: https://github.com/twin-digital/opus/issues/1429
milestone: https://github.com/twin-digital/opus/milestone/26
---

## Why

A project from `wishem new` has no component type. So the import refuses each PNG file, and the designer must first make a wish for an image type (#1429). Step 1 of the result of `[WSH] Assets` (#894) is "a person drops a PNG, and it becomes an asset with an image component". A new project must do this with no wish.

## What Changes

- `wishem new` writes one component type `Image` into `product/model/definitions/`. It has one `bytes` field that accepts `image/*`. It is an ordinary definition file: the designer and the agent can change it or remove it. Its IDs are fixed, and equal to the IDs of the type `Image` of the sample product.
- A new project has no other starter type. An audio type waits for the milestone Sound (#488).
- The platform has no built-in component type.
- A project that exists gets no migration. When a product has no type for PNG images, the import shows the refusal text of this branch: `The product has no component type for PNG images. Make the wish "Add an image type for PNG files", and then import the file again.`
- The agent guide topic `assets` tells the agent to reuse the type `Image`, and to add a type like it when no type has a `bytes` field.
- The designer guide, the README of `workbench-archive`, and the architecture document describe the new project with the type `Image`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/project`: the requirement "A new project has an empty product" becomes "A new project has the component type Image and no entity".
- `wishem/workbench/import`: the requirement "The type of an imported asset" gets the refusal text with the next step, and the scenarios of a new project and of a product with no type.

## Impact

- `nodejs/wishem/workbench-archive/src/launcher/new-project.ts` and its tests, `tests/project.guide.test.ts`, `README.md`.
- `nodejs/wishem/agent/guide/assets.md`.
- `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/architecture/README.md` (text only, no diagram).
- The refusal text in `nodejs/wishem/workbench-app/src/tools/use-import.ts` is already on the branch (commit `1c73d22a`).
