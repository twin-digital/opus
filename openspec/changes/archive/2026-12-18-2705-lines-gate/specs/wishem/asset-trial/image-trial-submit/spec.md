## MODIFIED Requirements

### Requirement: The final check

The final check SHALL pass when each of these passes:

- each gate of the gate set of the run on its slots: `size` with the size of the manifest; `alpha` (with `opaque` for each floor tile of the manifest); `palette` on each slot; `body` on each slot that is not a floor tile and not a frame of the animation `explosion`, and not `player-shot` or `enemy-shot`; `setPalette` on all slots; `frames` on each animation of the manifest; `growth` on each animation that does not loop; `series` on `shield-block`, `shield-block-2`, and `shield-block-3`; `seams` on the floor; `contrast` on each slot of the run that is not a floor tile; `artifacts.lines` on each slot of the run that is not a floor tile and not `player-shot` or `enemy-shot`, and on each animation of the manifest as a set gate on the first frame; with the settings of `gates` of the run. The gates run only in the final check: no stage type of Wishem is a gate, and the in-app agent cannot offer or add one;
- the made-in-Wishem check of each slot;
- the picture judge on each slot: its score is at least `thresholds.picture`;
- the animation judge on each animation of the manifest whose frames are all slots of the run: its score is at least `thresholds.animation`;
- the screenshot judge on the screenshot of the game, when it is not advisory: its score is at least `thresholds.screenshot`;
- the set judge on all slots, named by slot: its score is at least `thresholds.set`.

The gate set of the run SHALL name `palette`, `body`, `setPalette`, `frames`, `growth`, `series`, `seams`, `contrast`, and `artifacts.lines`, and MAY name `size` and `alpha`. A gate set with another name, `pair` included, SHALL be refused with `the gate set of the run has an unknown check: <names>`.

`submit` SHALL also freeze the PNG file of each slot of the manifest that the run has not. The set gates SHALL run on these files and on the files of the run, and the screenshot SHALL draw these files and the files of the run. These files SHALL have no picture judge, no animation judge, no set judge, and no gate of a slot. A member slot of a set gate with no readable PNG file SHALL give the verdict `skipped`. A set gate with a member slot that is not a slot of the run SHALL be advisory: `setGates` SHALL record it as `{ check, on, verdict, advisory: true }`, the gate SHALL NOT count in the result, and the line to the designer SHALL name it `<check> (advisory)`. A set gate with all member slots in the run SHALL count. The final check of the baseline arm SHALL use the same frozen files and the same rule.

The notes of each slot judge, of each animation judge, of the screenshot judge, and of the set judge SHALL pass through a scrub before they go to the designer or to a file that the designer can read. The scrub SHALL replace each run of 5 or more consecutive words of a note that is also a run of consecutive words of the criteria with `[removed]`. Words are runs of letters and digits, without case. The scrub SHALL keep the rest of the note, and SHALL NOT drop, hold back, or count as refused a note.

The judge SHALL be `loadJudge()` of `image-pipeline/node`, with the settings `judge` of the run, through `createModelHost` with the model command of the run, the criteria of `private/criteria.txt`, and the fixed texts of the judge. Each judge call SHALL count as a model call of the run. No output, error, or record of `submit` SHALL hold the criteria. The picture judge SHALL see one slot in each call. The animation judge SHALL see the frames of one animation in each call. The screenshot judge SHALL see the screenshot only.

#### Scenario: A fail of one gate

- **WHEN** each slot passes except `enemy-shot`, which has a half-transparent pixel
- **THEN** the result is `fail`, and the line of `enemy-shot` names the `alpha` gate and its reason

#### Scenario: A failed gate gives its measured value

- **WHEN** `enemy-shot` has 30 colours and the `palette` gate allows 24
- **THEN** the line of `enemy-shot` has `palette`, the reason, and `measured: colours 30`

#### Scenario: A model command that refuses

- **WHEN** the model command refuses a judge call with exit code 3 (the safety stop)
- **THEN** `submit` prints `submit: the judge could not run: <reason>`, ends with exit code 1, records the submit as `no-result`, and ends the run with `model-calls`

#### Scenario: A judge that cannot run

- **WHEN** the model command fails for the judge calls of a slot, so that the judge has too few valid samples
- **THEN** `submit` prints `submit: the judge could not run: <k> of <n> samples are valid.` with at most one fixed text of the model command, ends with exit code 1, records the submit as `no-result`, and the run stays open

#### Scenario: A floor tile

- **WHEN** `floor-base` is fully opaque and has one body of all its pixels
- **THEN** its gates are `size`, `alpha` with `opaque`, and `palette`, and it has no `body` gate

#### Scenario: A floor tile with a transparent pixel

- **WHEN** `floor-patch` has one fully transparent pixel
- **THEN** the line of `floor-patch` names the `alpha` gate with `1 pixel is not fully opaque.`

#### Scenario: A gate set of trial 1

- **WHEN** the gate set of the run names `pair`
- **THEN** `submit` prints `submit: the gate set of the run has an unknown check: pair.`, ends with exit code 1, and counts no submit

#### Scenario: The gate files of a dry run

- **WHEN** the run has the slots `player-ship` and `enemy-a`
- **THEN** the folder of the submit has a PNG file of each of the 35 slots of the manifest, the `frames` gate of `enemy-a` and the `contrast` gate of each slot are advisory, and no picture judge scores `enemy-a-2`

#### Scenario: A failed animation judge

- **WHEN** each gate and each picture judge passes, and the animation judge of `enemy-c` scores below `thresholds.animation`
- **THEN** the result is `fail`

## ADDED Requirements

### Requirement: The lines gate

The gate set of the run SHALL name `artifacts.lines`. The gate SHALL run on each slot of the run that is not a floor tile and not `player-shot` or `enemy-shot`, and on each animation of the manifest.

A thin run is a horizontal or vertical run of 1 to `thick` pixels thickness (`thick` is 1 or 2) and at least `minRun` pixels length, inside the opaque shape: the pixels above and below the run (for a vertical run: left and right) are opaque. Each pixel of the run is transparent, or is opaque and differs from the pixel on each side by more than `step` (OKLab distance times 100). When the pixels of the run are opaque, the pixels on the two sides differ from each other by less than `sides` OKLab lightness times 100. A thin run is a line when its length is at least the larger of `minRun` and `share` percent of the width of the opaque shape (horizontal run) or of its height (vertical run). A shorter run is detail.

The gate of a picture SHALL fail when the picture holds a line. The reason SHALL name the row or the column. The gate of an animation SHALL fail when a frame differs from frame 1 and each differing pixel is on a line of that frame or of frame 1. The gate of an animation SHALL be a set gate on the first frame.

#### Scenario: A thin white line over a shape

- **WHEN** a picture has a white line of 1 pixel thickness and 16 pixels length in row 12 over a grey shape of 32 by 32 pixels
- **THEN** the gate fails and the reason names `row 12`

#### Scenario: A picture with no line

- **WHEN** a picture has no thin run of the least length
- **THEN** the gate passes

#### Scenario: A frame that differs only by lines

- **WHEN** frame 2 equals frame 1 except for a line
- **THEN** the gate of the animation fails and the reason names frame 2 and the line
