---
issue: https://github.com/twin-digital/opus/issues/1659
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (finding F8) found that a person cannot put two entities in one playfield without a board view that holds the other entity through a reference field. #1635 made the stage a closed area with one coordinate space, but each view must still place itself with `position: absolute`. An entity must be able to have a position, and the renderer must place the views of the entity there.

## What Changes

- A new project has the component type `Position`, with the number fields `x` and `y`. It is a normal component type. A script reads and writes it as each other type.
- The `Position` type has a fixed ID. The fixed ID is the mark by which a renderer finds the type. The label does not matter.
- The React renderer places the views of a top-level entity that has an enabled `Position` component at `x`, `y` from the top left corner of the picture. The views of an entity with no `Position` stay in the normal flow.
- The order of the entities is the paint order of the placed entities.
- The page of a build is the containing block of the placed views, as the stage picture is.
- A project with no `Position` type draws as before.
- The guide topics of the agent, the specifications, and the test guide of the milestone give the position.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/renderer-html/renderer`: the renderer places the views of an entity with an enabled `Position` component.
- `wishem/distribution/project`: a new project has the component types `Image` and `Position`.
- `wishem/distribution/product-page`: the page of a build places the views as the stage does.
- `wishem/workbench/stage`: the stage places the views of an entity with a `Position` in the coordinate space of the picture.

## Impact

- `@thrashplay/wishem-core`: the constants of the `Position` type.
- `@thrashplay/wishem-renderer-react`: the placement.
- `@thrashplay/wishem-workbench-archive`: the template of `wishem new`.
- `@thrashplay/wishem-product-build`: the CSS of the page, a fixture, and a UI test.
- `@thrashplay/wishem-workbench-app`: a UI test of the stage.
- `@thrashplay/wishem-agent`: the guide topics `view-api` and `model-contract`.
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: a section of the test guide.
- #1761 (Bug): not fixed. Task 2 builds `@thrashplay/wishem-workbench-archive` before its lint.
- #1660 (Bug): not fixed. `position.guide.spec.ts` guards the containing block for a later fix.
- No tool makes the type `Position` with its fixed ID. The guide topic and `designer-guide.md` give the definition file to copy (design D1).
- Out of scope: a drag of an entity, a camera, layers, a rotation (#484), the PixiJS page, and the Godot application.
