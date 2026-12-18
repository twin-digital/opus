# Design record

Text moved from `design.md`. No task needs it.

## Alternatives

- D2: a frame counter of its own in each enemy. Rejected: the step of the formation is the beat of the game, and all enemies move together.
- D4: 12 asset fields on `Game`. Rejected: the view of the game holds the text and the lives. A type of its own keeps "one piece, one type, one view" of the README.

## Consumers that other issues change

These lines name `background` or one-picture slots. They have no effect until the trial 2 run, which needs #2665, #2666, and #2667 first.

- `image-trial/src/final-check.ts:49,92`: `alpha` with `opaque` only for `background`, and `NO_BODY` without the explosion frames and the floor tiles. With the new manifest, a floor tile fails `alpha` and `body`. #2665 (the exact checks of trial 2) owns the final check.
- `image-trial/src/sheet.ts:11` and the spec `image-trial-measures` ("the slots on the background slot"): with no `background` slot, the sheet has a black ground. #2666 (contact sheets and the game screenshot).
- `image-trial/src/baseline.ts:345`: the baseline asks for a transparent picture for each slot but `background`, so also for a floor tile. #2667 (the tileset endpoint).
- `art-judge` `measure`: contrast uses the `background` slot of the brief. The fixture brief names `floor-base`.

## Owner decisions: the options

1. The patch holds its border. Option: 4 x 4 inner patch cells in a 6 x 6 area with the border.
2. The stage size. Option: a stage of 608 x 704 (22 full rows), which changes the place of the player and most play-tests.
3. The explosion time. Option: 6 ticks as now, with frames of 2, 2, 1, and 1 ticks.
4. The enemy beat. Option: a fixed time for each frame.
5. The slot `background`. Option: keep it under the floor, where it is not visible.
6. The place of the patch and the base pattern. Option: another fixed place.
7. The group of the floor. Option: two groups (base and patch tiles).

## Risks

- 418 `img` elements of the floor in each render: the floor props never change, so React changes no element of the floor in a tick. `Floor.tsx` is a plain function component, as each other view. Step 5 of the test guide shows if the stage is slow. A slow stage is a finding of the task, not a reason to change the layout.
- The open draft PR 2641 (#2085) has a browser test that puts a new `enemy-b.png` over the copy and expects a change of the middle row. After this change, the middle row shows `enemy-b` only at frame 1 (one step of four). The change that merges second makes the browser test wait for frame 1 or give the same image to all four frames. This change runs no UI test.
- The change 2668 (PR 2675) changes `image-trial/README.md`. The two changes edit different sections. The second to merge resolves the text.
- A designer of trial 1 reruns it on the new fixture. A trial 1 run uses the commit of its pin.
