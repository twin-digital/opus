---
issue: https://github.com/twin-digital/opus/issues/1556
milestone: https://github.com/twin-digital/opus/milestone/37
---

# Proposal

## Why

The React renderer draws a value only when a tick arrives. A sprite at 70 logical pixels each second then moves 3.5 logical pixels at each tick of 50 ms. The limit of the milestone `[WSH] Smooth motion` is 2 logical pixels or less between two frames. The measurement report (`docs/milestones/smooth-motion-measurement.md`) gives `fail` for the limit 3. The owner approved this work on 2026-12-08 (#1440).

`docs/concepts.md` holds the **Agreed** decision "interpolation in a renderer": a renderer keeps the state of the last two ticks and draws a value between them from its own real time, one tick late. The model says which fields a renderer draws between two values, and which fields jump.

## What Changes

- A `number` field of a component type can have the key `smooth: true`. The validation refuses the key on another field type. A change of the key keeps the values. The agent tools `addField` and `addComponentType` take the key.
- The React renderer draws a smooth value between two ticks. When a tick arrives, it moves the value from the last value, after the running blend, to the value of the tick, in the time of one tick. A value that jumps (a rewind, a step back, a stop and a start, a write that is not a tick, a new component) is drawn at once. The renderer asks for a frame only while a value moves. It sends no input and changes no value of the model.
- The page can give the renderer a frame source. The default is `requestAnimationFrame` of the browser. The stage of the workbench and the page of a product build use the default.
- A view whose props and tools are the same objects is not called again.
- The bench marks `x` and `y` of a mover as smooth. The frame case measures the commit of each tick, the commit of each frame, and the motion of the first mover between two frames.
- The report has a new frame table. The limit 2 adds the 95th percentile of the tick commit and of the frame commit. The limit 3 is the 95th percentile of the motion, on the worse of the production page and the development page. The report holds the new numbers. It has two lines of held work: #676 and the PixiJS stage.
- A fixture product with a moving ball checks the stage of the workbench and the page of a product build with real processes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/model`: the key `smooth` of a `number` field.
- `wishem/core/store`: a change of the key `smooth` keeps the values.
- `wishem/agent/tool-server`: `addField` and `addComponentType` take `smooth`.
- `wishem/agent/guide`: the topics `model-contract` and `view-api` give the key `smooth`.
- `wishem/renderer-html/renderer`: the draw between two ticks, the frame source, and a view that is not called again.
- `wishem/workbench/stage`: the stage draws a smooth value between two ticks.
- `wishem/distribution/product-page`: the page of a build draws a smooth value between two ticks.
- `wishem/bench/full-size-model`: `x` and `y` of a mover are smooth.
- `wishem/bench/tick-frame-bench`: the frame case, the motion, the limits 2 and 3, and the held work.

## Impact

- `core`, `agent`, `renderer-react`, and `bench`: source code and READMEs.
- `workbench-app` and `product-build`: test fixtures and guide tests only. The stage and the product page change because the renderer changes.
- `docs/concepts.md`, `docs/glossary.md`, `docs/architecture/README.md` (the steps of the path to a new picture), and `docs/milestones/smooth-motion-measurement.md`.
- No package, process, relationship, or import between packages is added or removed. The package dependency view does not change.
- No new Godot feature. The Godot renderer and the PixiJS renderer ignore the key `smooth`.
- #676 (the batch write of a tick) is planned at the same time. The two changes meet in the measurement report and in `core/src/store.ts` (see the design).
