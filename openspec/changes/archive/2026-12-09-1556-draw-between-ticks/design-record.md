# Design record

No implementer needs this file. The plan review and the final review can read it.

## The outline

The planner wrote this outline before the design. It has 9 tasks and no part that can merge alone and give a result: the key `smooth` alone changes no picture, and the renderer needs the key. So the plan is one change.

### Parts

- **The model.** A `number` field can have `smooth: true` (`core`). The agent tools can set it (`agent`).
- **The renderer.** `renderer-react` draws a smooth value between two ticks, from a frame source. A view with the same props is not called again.
- **The bench.** The frame case measures the commit of a tick, the commit of a frame, and the motion between two frames. The report decides the limits 2 and 3 from them.
- **The checks of a person.** A fixture with a moving ball on the stage of the workbench and on the page of a product build.
- **The numbers.** A new run of the bench writes the report.

### Seams

- `FieldDefinition.smooth` (core) → read by `renderer-react` and by the agent tools.
- `FrameSource` and the prop `frames` of `Renderer` → given by the bench page. The stage and the product page use the default.
- The part `time` (`now`, `ticks`) of the joined state → read by `renderer-react` (no import of `clock`).
- The result file of a frame case (`samples.second`, `motion`) → read by `bench:report`.

### Tasks

1. `core`: the key `smooth`, its validation, the store, the glossary.
2. `agent`: `addField` and `addComponentType` take `smooth`. The guide topics.
3. `renderer-react`: the pure module of the blends and the frame source.
4. `renderer-react`: `Renderer` draws between two ticks. A view with the same props is not called again. README, architecture text, `concepts.md`.
5. `bench`: the model marks `x` and `y` smooth. The page measures the tick commit, the frame commit, and the motion.
6. `bench`: the report with the new frame table and the limits 2 and 3.
7. `workbench-app`: the fixture `motion` and the guide test of the stage.
8. `product-build`: the fixture of the ball and the guide test of a build.
9. The run of the bench and the new report.

### Dependencies

- 2 needs 1. 3 needs 1. 4 needs 3. 5 needs 4. 6 needs 5. 7 and 8 need 4. 9 needs 6.
- 7 and 8 can run in parallel after 4.

## Alternatives that were not selected

- **A field type `position`.** Rejected: the key on a `number` field keeps the ten types and their rules. `concepts.md` says that the fact belongs to the design of the field types, and a key on the field is part of that design.
- **A blend from the value of the previous tick.** Rejected: when a tick comes late, the picture jumps back to the previous value. A blend from the drawn value has no jump.
- **One sample for each frame of the page, a sum of the tick commit and the frame commit in one number.** Rejected: one number hides which part is slow. The report gives both, and the limit 2 adds the two 95th percentiles.
- **The largest motion of one axis.** Rejected: a person sees the distance. The movers move on the two axes at the same time.
- **The limit 3 from the steps that pass the limits 1 and 2.** This was the rule of #1441, before a renderer drew between two ticks. With the draw between two ticks, the motion depends on the frame rate of the page, not on the step. So the page measures it.
- **One fixture of the ball, shared by `workbench-app` and `product-build`.** Rejected: a shared fixture needs a new dependency between the two packages, or a path into a package that is not a dependency. The fixture has four small files.
