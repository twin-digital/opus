# Design record

The text that an implementer does not need. design.md is the design.

## Context of the current code

- The check functions are one file: `image-pipeline/stages/image-checks.ts`. It imports nothing and uses no Node.js API. `loadChecks()` of `image-pipeline/src/node.ts` loads it, and `node.ts` repeats the `Checks` interface. The README row of `loadChecks()` says "The seven check functions".
- The final check is `image-trial/src/final-check.ts`. `slotChecks` gives `size`, `alpha` (`opaque` only for `background`), `palette`, and `body` (not for `NO_BODY`: `player-shot`, `enemy-shot`, `explosion`, `background`). `setChecks` gives `setPalette` (the run slots), `pair` (`PAIR`), and `series` (`SERIES`), and marks a gate advisory by its index in `[[], PAIR, SERIES]`. `KNOWN_CHECKS` and `REQUIRED_CHECKS` give the gate set rule (`gateSetProblem`).
- `gateOnlySlots(runSlots, manifestNames)` gives the pair and series slots that are not in the run. Its callers: `submit.ts:411`, `baseline.ts:477`, and `evaluate.ts:311`. Each freezes these files and passes them to `finalCheck` as `gateFiles`.
- `submit.ts:242` maps `pair` to `enemy-a` and `series` to `shield-block` (`ATTACHED`) to put a failed set gate on a slot line.
- `calibrate.ts` judges the pictures of `good`, `middle`, and `bad` and proposes the two judge thresholds. It reads no gate.
- The made-in-Wishem check (`made.ts`) is the source check of each picture. `walkPipeline` follows an `Asset` stage to the followed pipeline, and a stage after the source does not change the outcome.
- `art-judge/src/measures/contrast.ts` measures the mean OKLab lightness. The image pipeline does not import the art judge.
- #2583 (PR #2594) removed the check stage types. The gates run only in the final check.

## Reasons of the decisions

- D1: No stage type comes back: #2583 decided that the designer must pass the gates with general tools.
- D3: The upper limit catches a frame that is a new picture and not a step of the motion. `pair` required one colour set; `frames` does not, because `setPalette` holds the colours.
- D4: The rectangle, not the opaque count, measures the growth: an explosion that breaks into parts can cover a larger place with fewer opaque pixels.

## Owner decisions, with options

These are open. The plan uses the recommendation of each. The lead records the answer of the owner.

1. **"The check steps of Wishem".** Recommendation: the check functions of `image-checks.ts` (D1); no stage type. Option: check stage types that the in-app agent can add (against #2583).
2. **The gate `pair`.** Recommendation: remove it; `frames` of `enemy-a` covers it. Option: keep `pair` as a known gate that the gate set may omit.
3. **The measure of the explosion growth.** Recommendation: the rectangle of the opaque pixels grows at each frame (D4). Options: the count of opaque pixels grows for frames 1 to 3 only, with no rule for frame 4 (a fade).
4. **The grounds of the contrast.** Recommendation: the 2 base and 2 patch tiles, measured one by one (D6). Options: the mean of all 12 tiles; the contrast of the edge pixels of a sprite only (an outline can give contrast to a sprite whose mean is near the floor).
5. **One palette.** Recommendation: `setPalette` on all slots of the run (D2). Option: a fixed palette file that each picture must use.
6. **The source of each picture.** Recommendation: the made-in-Wishem check with no new rule, with tests on frames and tiles. Option: a rule that each frame of one animation has the same `Generate` source.
7. **The calibration proposal.** Recommendation: the bounds of the `good` values (D10), so each good picture passes. Option: the mean of the worst `good` and the best `middle` value, as for the judge threshold.
8. **The `frames` upper limit.** Recommendation: a `differMax` setting, so a frame that is a new picture fails. Option: a lower limit only.

## Risks / Trade-offs

- [The defaults of D9 can stop good art.] → The defaults are starting values. #2671 replaces them with the approved numbers before a run.
- [The seam ratio of a tile with no inner step (one colour) uses an inner step of 1, so a seam step of 4 gives a ratio of 4.] → Calibration on real tiles sets `ratio`; a flat floor rarely fails because a flat tile next to a matching tile has a seam step of 0.
- [Mean lightness misses a sprite with a strong outline and a mean near the floor.] → Owner decision 4. The judge (#2666) also sees the game screenshot.
- [`contrast` adds 23 set gates to `result.json`.] → Each is small; the output shows only a failed gate.
- [#2666 and #2667 change `sheet.ts` and `baseline.ts` at the same time.] → This change edits only the `gateOnlySlots` call of `baseline.ts`. The second change to merge resolves the text.

## Migration Plan

None. A trial 1 run uses the commit of its pin. A trial 2 run configuration uses the gate set of `run-config.example.json` with the approved numbers.
