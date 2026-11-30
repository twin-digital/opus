# Design record

This file holds the text that no implementer needs.

## The review of the plan

The review of commit 3a2733ac gave 13 findings. Each one was compared with the code.

| Finding | Result                                                                                                                | Where                                          |
| ------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| C1      | Fixed. `slug` of `asset-files.ts` keeps the text of the extension and of the folders. The route gives `put` the stem. | D4, import spec, Tasks 4.1, 4.3, 6.1           |
| I1      | Refused. The delta of #900 is the same as the delta of #897.                                                          | below                                          |
| I2      | Fixed. The delta starts from the delta of #898 (cb804391).                                                            | diagrams spec, Task 5.6, "Workflow follow-up"  |
| I3      | Fixed for `asset`.                                                                                                    | D1, product panel and catalog specs, Task 1.2  |
| I4      | Fixed. The 503 is tested at the handler with a `put` of the test. The scenario says new bytes.                        | import spec, D7, Tasks 4.1, 4.3, 5.4, 6.2      |
| I5      | Fixed.                                                                                                                | Task 3.2, "Issues of the same files"           |
| M1      | Fixed. The three facts are in the specs again.                                                                        | product panel and catalog specs                |
| M2      | Fixed.                                                                                                                | D7, "Failure Modes", import spec               |
| M3      | Fixed.                                                                                                                | "Issues of the same files"                     |
| M4      | Fixed.                                                                                                                | D8, catalog spec, Task 5.4                     |
| M5      | Fixed with a limit of 67 108 864 pixels. The text of a 415 in the page changed, because it also covers the size.      | D4, D8, import spec, Task 4.1                  |
| M6      | Fixed with a flag of `dragstart`.                                                                                     | D6, import spec, Tasks 5.3, 5.5, guide step 7a |
| M7      | Fixed.                                                                                                                | guide steps 3, 3a, 4, 4a                       |

**I1.** The review read the worktree of #897 during its task 4. At that time the label was shorter. Commit c2dab90c of #897 put the full label back, in the spec and in `render.mjs` (`T4-I1` of its `triage.md`). The delta of #897 at a75f8862 has "Starts, stops, reaches the hub, and gives bytes [child process, link and bytes over IPC]" three times, and so has the delta of #900. A comparison by script of main plus the delta of #897 with the delta of #900 shows no difference except the scenarios that #900 changes on purpose.

**I3, the `component` branch.** A draft of a `component` field that is removed has the same fault (`FieldRow.tsx`, `invalid` is false when `known` is not `value`). It is not in the scope of this change. The issue is #1007.

**The order of the checks of the route.** The outline checked the name and the product after the body, and it had no check of the width and the height.

**M6.** A probe in the pinned Playwright image (Chromium, main 44d040b7) gave:

- `Input.dispatchDragEvent` of CDP with `files` (a path in the browser container) makes trusted `dragenter`, `dragover`, and `drop` with `types` `['Files']`, and the file can be read. `dragCancel` gives no `dragleave`.
- With no `preventDefault`, no `drop` comes, a new page opens with the `file:` URL, and the URL of the old page stays. So a check of the URL alone does not find the fault.
- A drag of an `img` with the mouse of Playwright gives a trusted `dragstart` with `text/uri-list`, `text/html`, and `Files`. Playwright removes `Files` from the events after it, so the mouse alone cannot test the flag. A `DragEvent` with `Files` that the test makes during the drag reaches the listeners.
- During the drag there is no `pointermove`. The release gives `dragend` (no `drop`).

Task 5.5 uses these facts.

**The pixel limit.** Options: the limit of PixiJS of #898 (4096 pixels of a side) refuses a usual sprite sheet of 8192 by 2048, which the React renderer draws. A limit of 67 108 864 pixels permits the largest square texture of many graphics devices, 8192 by 8192, and limits a decoded image to 256 MiB.

## The check against the merged #898

The check was made on `main` 44d040b7. Each MODIFIED requirement has each scenario of `main`, and the only changes of text are those of this change. The other corrections are:

- The thumbnails change the request counts of `images.guide.spec.ts` and `bytes.guide.spec.ts`, and the screenshots of `run.guide.spec.ts` (Tasks 3 and 5).
- The tests use the helpers that #897 and #898 made (`start-bytes-guide.ts`, `bytes-support.ts`).
- `src/main.tsx` is in the files of Task 3, and `.gitignore` and `scripts/browser-server.ts` are in the files of Task 5.
- #1001 is closed.
