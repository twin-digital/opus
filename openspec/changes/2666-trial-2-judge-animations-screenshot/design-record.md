# Design record

The text that an implementer does not need. design.md is the design.

## Reasons of the decisions

- D3: A browser shot at each submit needs a fresh copy with the frozen art, a driver session, a browser container, and a wait for a fixed tick. It adds time and a new way for a submit to fail, and the baseline arm and `calibrate` would need it too. A drawn scene from the frozen files is the same for each arm and each label, and it is the same picture each time for the same files.
- D4: The start state gives places that a test can check. One explosion frame, one shot of each kind, and the three frames of the shield series put each kind of piece on the floor one time. The text of the score is not art, so the scene leaves it out.
- D5: Freezing each slot of the manifest gives the screenshot a full stage in a dry run. The set gates of #2665 read only their members, so they do not change.
- D8: Two thresholds of their own, because an animation score and a screenshot score are not on the scale of a picture score or of a set score. Calibration sets each one apart.

## Owner decisions, with options

The lead decided each by its recommendation (rule "When to ask the owner"; ruling 2666-r1 P-5). The owner can change one in the review issue of the milestone.

1. **The source of the screenshot.** Recommendation: a scene drawn in Node.js from the frozen files (D3). Option: a browser shot of a fresh copy with the frozen art, through `wishem-driver` (`open`, `click Run`, a wait, `shot`), cut to the stage. It shows the real view, and it costs a browser at each submit, at the baseline, and at each calibration label.
2. **The moment of the scene.** Recommendation: the scene of D4. Options: each enemy at its second frame; the text of the score and the wave drawn in a fixed font; more than one explosion.
3. **The input of the animation judge.** Recommendation: each frame as one picture, in order (D1). Option: one strip picture of the frames, left to right.
4. **The set judge.** Recommendation: no change, each of the 35 slots as one picture in one call. Option: one contact sheet of all slots in place of the 35 pictures (fewer tokens, less detail for each slot).
5. **The screenshot of a run of a few slots.** Recommendation: always judged, and advisory when a slot of the scene is not in the run (D5). Option: judged only when the run has all slots.
6. **The thresholds.** Recommendation: `thresholds.animation` and `thresholds.screenshot` (D8, D11). Option: the animation and the screenshot use `thresholds.set`.
7. **The ground of the sheets of the owner.** Recommendation: the `floor-base` picture (D9). Options: black; a checkerboard that shows the transparent pixels.
8. **Where the owner sees the sheets.** Recommendation: `evaluate`, `baseline`, and `calibrate` (D9). Option: each submit also writes them into `private/submits/<n>/`.
9. **The designer and the screenshot.** Recommendation: the designer gets the score and the notes only. Option: a submit writes the screenshot into `work/`, so the designer sees what the judge saw.

## Risks

- #2668 (the designer sees its own pictures and screenshots): no change. Decision 9 keeps the screenshot out of `work/`.
- The drawn scene does not show a fault of the views (for example, a piece drawn at the wrong scale). Such a fault is a fault of the fixture game, and the kept play-tests and the view tests of #2664 cover the views.
- The animation judge sees each frame scaled up to 512 pixels apart. It does not see the frames at game size. The screenshot shows the first frames at game size.
- The change 2667 (the baseline endpoints) changes `baseline.ts`. This change edits only the thresholds check and the call of `writeContactSheets` in it. The second change to merge resolves the text.
