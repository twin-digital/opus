# Design Record

Text that no implementer needs: the options, the probes, and the result of the plan review.

## Approaches

| Question                                     | Chosen                                            | Not chosen                                                                                                                                                                                                |
| -------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How a React view gets the image              | two functions of `wishem`, the view makes `<img>` | a prop that is the URL (the prop map would need a path through two components); a `Sprite` element of the renderer (the renderer has no look)                                                             |
| How a PixiJS view gets the image             | the renderer holds the textures, the view asks    | `Assets` of PixiJS in the view (a global cache with no limits, no abort, and no release; its SVG path runs a different decoder); a URL for the view (each view would need its own loads)                  |
| How the end of a PixiJS load becomes visible | the renderer sets the display objects again       | a promise for the view (the view would hold state and change objects that are destroyed)                                                                                                                  |
| One change or two                            | one change with seven tasks                       | one for each renderer: both change `sample-product/model`, the guide texts, and the diagrams, so a split costs about 14 weighted units more for a second plan, review, and archive (decision of the lead) |
| The types of an image                        | in the sample product                             | in the core (the core knows no meaning of a component type); in each test (the pages could show nothing)                                                                                                  |

## Probes that ran

Run with Node 26, pixi.js 8.23.0, React 19 and jsdom:

- React memo: same `assets` and port → 1 draw; a new `assets` list → 2; a new port → 3.
- `<img>` hidden by a DOM change in `onError` stays hidden after a new URL (a bug); the state with the URL and the port does not: failure of `/2` → nothing, `/1` → drawn in a new `img`, `/2` with the same function → nothing, `/2` with a new function → drawn. With no failure a new `src` keeps the same element.
- PixiJS: `source.unload()` emits `unload` one time, empties the data of the graphics card, keeps the resource, and destroys neither source nor texture. `destroy({ children: true })` of a container destroys no texture; `destroy(true)` destroys texture and source. A destroyed sprite leaves a second sprite with the same texture correct. A new texture changes the size of a sprite that has a set size. A source of 0 by 0 throws nothing, so the side check needs the lower limit 1.

Read in the code of pixi.js 8.23.0: `Texture.destroy(true)` sets its source to `null`; `TextureSource.destroy` sets `destroyed` and `resource = null`, and calls `unload`; `loadTextures` uses `createImageBitmap(blob)` and an `ImageSource` with the default `alphaMode` `premultiply-alpha-on-upload`.

## Issues of the same files

- **#900** (built after this change): reads the count lines, the guide texts, and the guide tests of `workbench-app`; uses the type `Image`. This change alters no workbench UI and no style guide.
- **#899** (Godot): uses the same types; `renderer-godot` has no view `Sprite`, and ignores the component type.
- **#911** is deferred: nothing is shaped around it. **#832, #945, #765, #775**: not done.
- **#943**: the label "Starts [child process, detached]" of `render.mjs` is not moved or corrected. **#979**: no shared behavior. **#1001** (a sidecar lost at the workbench start): no test of this change writes a sidecar during a start of the workbench.
- **#894**: this change answers its question 4 (the cache of a renderer): one cache for each PixiJS renderer, for the hashes in use; React uses the cache of the browser.

## Plan review (one review: 0 Critical, 5 Important, 10 Minor)

Each finding was compared with the code and with the plans of #897 and #900. No finding is refused.

| Finding                                             | Result                                                                                                                                                                                                                      |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1 no new try after a refusal by a limit            | Correct. D6 "Refused by a limit", D8, the spec, Task 4. A second limit (2 times the pixels) bounds the textures that only `kept` holds: a component with two hashes, one of which loads for 30 seconds, could collect them. |
| I2 a release of a destroyed texture throws          | Correct (`_source = null`). D6, D7, the spec, Tasks 4 and 5.                                                                                                                                                                |
| I3 the probes come too late                         | Correct. Step 4.0.                                                                                                                                                                                                          |
| I4 the server `--bytes` has no views and no scripts | Correct. Step 3.4.                                                                                                                                                                                                          |
| I5 Task 1 is too wide                               | Correct. Tasks 1a and 1b. The specs of the refs have no `toHaveScreenshot`, so 1a has no new image.                                                                                                                         |
| M1 the shared state of `--bytes`                    | Step 3.4.                                                                                                                                                                                                                   |
| M2 `H1` from the cache of the browser               | Step 8 of the guide, step 3.4.                                                                                                                                                                                              |
| M3 "four images at a time"                          | D8, the spec.                                                                                                                                                                                                               |
| M4 a view that always throws collects hashes        | D6, step 5.2.                                                                                                                                                                                                               |
| M5 the example returns before `visible`             | "Examples".                                                                                                                                                                                                                 |
| M6 `src/types.ts`                                   | Files of Task 4.                                                                                                                                                                                                            |
| M7 the base requirement of the part store           | A MODIFIED requirement with the exception. The sentence on a rewind is a scenario now, for the limit of 500 characters.                                                                                                     |
| M8 step 10 of `project.guide.test.ts`               | Correct (the test copies each definition). D1, step 1b.4.                                                                                                                                                                   |
| M9 `product-{light,dark}.png`                       | Looked at: one entity and no list of types. No change. D1.                                                                                                                                                                  |
| M10 own models                                      | D1.                                                                                                                                                                                                                         |

The mock, the row `Picture`, and line 379 of the plan of #900 are corrected in the plan of #900.

## Decision of the lead agent (2026-11-30, after the merge of #897)

Each package that needs the fixture of `writeProduct` has its own test helper. Reason: #897 did the same, `product-build` cannot depend on `command` (a cycle), and the repository has no relative import from one package to a different package.
