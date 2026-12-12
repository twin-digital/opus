# Design record

This file holds text that no implementer needs. The review of the plan and the final review read it.

## Open work in the same files

On 2026-12-09 these planned changes, with no task done, edit the same files:

| File                                                                                                         | Changes                                       |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `workbench-app/src/Page.tsx`                                                                                 | 1636, 1638, 1639, 1640, 1641, 1649, 1864      |
| `workbench-app/scripts/start.ts`                                                                             | 1636, 1638, 1640                              |
| `workbench-app/tests/style-guide.spec.ts`                                                                    | 1636, 1639, 1640, 1641, 1649, 713             |
| `nodejs/wishem/docs/designer-guide.md`                                                                       | 1636, 1638, 1639, 1640, 1641, 1649, 1864, 713 |
| `agent/README.md`                                                                                            | 1573                                          |
| `workbench-app/README.md`                                                                                    | 1636, 1638, 1639, 1640, 1641, 1649, 1864, 713 |
| The entry of the components section of the style guide (`workbench-app/src/style-guide/sections/components`) | 1636, 1638, 1639, 1640, 1641, 1649, 713       |
| `nodejs/wishem/docs/architecture/README.md`                                                                  | none                                          |

This change keeps its edit of `Page.tsx` to one element and of `start.ts` to the subsystem list, the attach, and the close.

#1864 is a Bug that edits `Page.tsx`. This change does nothing about it. Only the merge order applies: the change that merges second merges the code of the other and keeps its behavior.

## Alternatives

- **The page sends `hub/rewind` itself**, with the target from the part. Rejected: a new change between the read and the send would go too, with no check. `changes/undo` with the `seq` of the step lets the subsystem and the runner refuse a stale undo.
- **`agent/undo` with no wish for a hand change.** Rejected: `agent/undo` with no wish already means the last wish that has changes, and the part `agent` is the wish list.
- **One input is one step for each source.** Rejected: one save of an asset file gives `bytes/add` and one `product/set-field` for each holder of the hash. An undo of only the last input leaves the other entities with the new image.
- **The button in the wish dock or in the run controls.** Rejected: the dock is the place of the wishes, and `Step back` in the run controls acts on time. A bar of its own is in view with each tab, and #1655 adds `Redo` to it.
- **A blocking `constructs/start`.** An undo over a start of a product would stop that product. The rule gives no step after a start; `Step back` and #1655 cover the rest.

## The brainstorm

The lead agent does the brainstorm alone (`autonomous-flow.md`, "How a change is made"). The planner chose the UI option of "UI" in design.md from the existing components (`Button`, the text and line tokens), with no new token.
