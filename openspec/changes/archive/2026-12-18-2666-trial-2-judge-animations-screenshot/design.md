# Design

## Context

See proposal.md, "Why". This change needs two changes first:

- #2664 (`openspec/changes/2664-trial-game-animations-floor/`): the 35 slots, the manifest keys `animations` and `floor`, `SlotAnimation`, `SlotFloor`, `floorSlotAt`, and the entity `Floor`.
- #2665 (`openspec/changes/2665-trial-2-exact-checks/`): `SetGate` with `on`, `gateOnlySlots(runSlots, manifest)`, `finalCheckGates`, `Calibration.gates`, and the line of a failed set gate.

Apply starts after both changes merge. The MODIFIED blocks of `image-trial-submit` in this change start from the text of the #2665 delta. When #2665 merges with other text, apply updates each block from the main spec and keeps the additions of this change.

The current code:

- The judge is one file: `image-pipeline/stages/judge-core.ts` (`judgePictures`, `judgeSet`, `judgeVersion` `j2/...`, `scaleUp`, the two system texts). `loadJudge()` of `src/node.ts` loads it, and `node.ts` repeats the `Judge` interface. `judgeFixedTexts()` gives the two system texts in the marker form. The model host refuses a system text with the marker that is not a fixed text. `workbench-app/scripts/model-service.ts`, `submit.ts`, `evaluate.ts`, `baseline.ts`, and `calibrate.ts` pass `judgeFixedTexts()` to `createModelHost`.
- The final check is `image-trial/src/final-check.ts`. It judges each readable picture of the run, then the set. The pass rule and `result` are at the end of `finalCheck`.
- `formatResult` of `submit.ts` prints the lines. `judgeText` gives `judge <score>: <notes>`.
- `config.ts` reads `thresholds.picture` and `thresholds.set` (`inner`, `isPercent`). `submit.ts:359`, `evaluate.ts:307`, and `baseline.ts:319` refuse a `null` threshold.
- `sheet.ts` draws the sheet on the slot `background`, which #2664 removes. `evaluate.ts:403` writes `sheet.png` and `sheet-2x.png`.
- `calibrate.ts` judges the pictures and the full sets of each label.
- The view of the game (`trial-game/project/product/views/react/`) draws each piece with `Picture` at its `x` and `y`, at the slot size, with no scale. `Game.tsx` draws the lives icons at x `560 - 40 i`, y 4, and the text of the score and the wave.

## Goals / Non-Goals

Goals: the judge scores each animation as one creature and one screenshot of the game in each submit, with two thresholds of the run; the owner sees the sheets, the strips, and the screenshot of each judged set; `calibrate` proposes the two thresholds.

Non-goals:

- The numbers of the thresholds. #2671 runs `calibrate`, and the owner approves the numbers.
- A change of the picture judge or of the set judge, apart from the judge version.
- A browser at submit. See D3 and owner decision 1.
- The review pages of #2671, and the baseline endpoints of #2667.
- The in-app `Judge` and `Set judge` stages: they keep their texts. Their note `judge` gets `j3`.
- Text of the private vision or brief of trial 2.

## Decisions

### D1: The animation judge

`judgeAnimation(animation, o)` of `judge-core.ts` makes one ask with each frame as one picture, each through `scaleUp`, in the order of play. The text of the ask:

```text
Animation: explosion. It plays one time. Each frame shows for 100 ms.
a.png: explosion
b.png: explosion-2
c.png: explosion-3
d.png: explosion-4
Answer form: {"score": <0 to 100>, "notes": [<text>]}. Give at most 3 notes.
```

A loop gives `It plays in a loop.`. `frameMs` `null` gives `Each frame shows for one step of the game.`. The caller gives `frameMs` as `frameTicks * 50`, or `null` for `frameTicks` `null`. The system text is `animationJudgeSystemText`:

```text
You are an art director. The pictures are the frames of one animation, in the order of play. Score how well the animation meets the criteria as one creature or one effect in motion, from 0 to 100. Talk about the frames only, and name a frame by its file name when a note is about one frame. Do not quote the criteria. Answer with the JSON answer form and no other text.
Criteria: {{criteria}}
```

The samples, the mean, the spread, and the notes come from `judgeOne`, as for the other judges. See owner decision 3.

### D2: The screenshot judge

`judgeScreenshot(screenshot, o)` makes one ask with one picture (608 x 688; `scaleUp` keeps factor 1). `screenshot.slots` is the list of the different slots of the scene, in the order of the first piece of each. The text of the ask:

```text
Screenshot: 608 x 688 pixels. Slots in it: floor-base, floor-base-2, ..., lives-icon.
Answer form: {"score": <0 to 100>, "notes": [<text>]}. Give at most 5 notes.
```

The system text is `screenshotJudgeSystemText`:

```text
You are an art director. The picture is a screenshot of the game, with each piece of art at its place in play. Score how well the art in the game meets the criteria, from 0 to 100. Talk about the picture only, and name a slot when a note is about one piece. Do not quote the criteria. Answer with the JSON answer form and no other text.
Criteria: {{criteria}}
```

### D3: The screenshot is a drawn scene, not a browser shot

The screenshot is drawn in Node.js from the frozen files and the scene of the fixture game (D4), with no browser and no copy of the project. So `submit`, `evaluate`, `baseline`, and `calibrate` draw the same picture from the same files, and a submit gets no new process. `drawScreenshot(scene, pictures)` of `image-trial/src/scene.ts` makes an opaque black stage of 608 x 688 pixels and draws each piece in order: the picture of its slot with its left top corner at `x`, `y`, blended by its alpha, cut at the edge of the stage. A slot with no readable picture draws nothing, as the game does when an image fails. The text of the game (score, wave) is not drawn. See owner decisions 1 and 2.

### D4: The scene of the fixture game

`sceneOf(manifest)` of `trial-game/src/scene.ts` gives the pieces in the order of drawing:

1. The floor: one piece for each cell of `manifest.floor`, at `x = tile * column`, `y = tile * row`, with `floorSlotAt`.
2. The other pieces in the order of `sprites` of the entity `Game` in the start state (`state.json`), each at the place of its entity in the start state, with these changes:
   - Each enemy shows the first frame of its row (`enemy-a`, `enemy-b`, or `enemy-c`).
   - The fourth enemy of the bottom row is replaced by `explosion-2` at its place.
   - One `player-shot` at x `player.x + 29`, y `player.y - 120`.
   - One `enemy-shot` below the second enemy of the bottom row: x `enemy.x + 27`, y `enemy.y + 124`.
   - The shield blocks of the first shield show `shield-block`. The top row of blocks of the second shield shows `shield-block-2`, and the top row of the third shield shows `shield-block-3`. Each other block shows `shield-block`.
3. Three `lives-icon` pieces at x 560, 520, and 480, y 4 (the places of `Game.tsx`).

`scene.test.ts` reads the start state with the helpers of `test-support.ts` and checks the place of each enemy, of the player, and of each shield block. It also checks that each slot of the scene is in the manifest. See owner decision 2.

### D5: The frozen files of a submit

`gateOnlySlots(runSlots, manifest)` gives each slot of the manifest that the run has not, in the order of the manifest. Its three callers do not change. So a submit has a frozen file of each of the 35 slots, and the set gates of #2665 read the same files as before. The screenshot reads the frozen files of the run and the gate files. The screenshot is advisory when a slot of the scene is not a slot of the run.

### D6: The final check

After the picture judges, `finalCheck` runs, in this order:

1. `judgeAnimation` for each entry of `manifest.animations` whose frames are all slots of the run and all readable, in the order of the manifest.
2. `judgeScreenshot` one time, on `drawScreenshot(sceneOf(manifest), pictures)` with the pictures of the run and the gate files.
3. `judgeSet`, as now.

Each result passes through the scrub, as now. An animation passes when its score is at least `thresholds.animation`. The screenshot passes when its score is at least `thresholds.screenshot`. A `problem` of any judge gives `no-result`. The result is `pass` when each slot passes, each counted set gate passes, each animation passes, the screenshot passes or is advisory, and the set passes. `judgeVersion` gives `j3/...`.

### D7: The lines for the designer

The line of the first frame of a judged animation ends with `animation <score>: <notes>` (the form of `judgeText` with the head `animation`). The line is `fail` when the animation fails. The line `screenshot` comes after the slot lines and before the line `set`: `screenshot` then `pass`, `fail`, or `advisory`, then `judge <score>: <notes>`.

### D8: The thresholds

`thresholds` of the run configuration gets `animation` and `screenshot`. Each is read with `isPercent`, as `picture` and `set`, and each is required. `RunFacts.thresholds` gets the two keys. `submit`, `evaluate`, and `baseline` refuse a run when any of the four is `null`. `run-config.example.json` gets `"animation": null` and `"screenshot": null`.

### D9: The contact sheets of the owner

`writeContactSheets(folder, manifest, files)` of `sheet.ts` writes these files with mode 0600:

- `sheet.png` and `sheet-2x.png`: `drawSheets` with each cell filled with the `floor-base` picture, repeated from the left top corner of the cell, in place of the slot `background`. With no readable `floor-base`, the cell is black. A floor tile is drawn as each other slot. See owner decision 7.
- `animation-<name>.png`: for each animation whose frames are all in `files`, the frames left to right with a gap of 2 black pixels between frames, each frame on the `floor-base` ground; the whole strip is at scale 2, so the gap is 4 pixels in the file, as in `sheet-2x.png`.
- `screenshot.png`: `drawScreenshot(sceneOf(manifest), pictures)`. It has the pixels of the screenshot of the judge because both come from the same function and the same files.

`evaluate` writes them into `private/`, `baseline` into `private/baseline/`, and `calibrate` into `private/calibration/<label>/` for each label. See owner decision 8.

### D10: The report and the compare

`report.md` of `evaluate` gets the section `## Animations and screenshot` after `## Slots`, a table `| judge | score at submit | score at evaluation |` with one row `animation <name>` for each animation and one row `screenshot`. An advisory screenshot has the text `(advisory)` after its score. `compare --baseline` gets the same rows, after the slot rows and before the set row.

### D11: The calibration

For each label, `calibrate` runs `judgeAnimation` on each animation whose frames are all in the label. When the label holds all slots of the run, it also runs `judgeScreenshot` and `judgeSet`. Then it writes the contact sheets of the label (D9). The proposals:

- `animation`: the mean of the lowest `good` animation score and the highest `middle` animation score, with one decimal; `null` when one of the two labels has no animation score.
- `screenshot`: the mean of the `good` and the `middle` screenshot scores, with one decimal; `null` when one of them is missing.

The line of a label gets `  animation <low> to <high>` and `  screenshot <score>` when it has them. The last line names the four thresholds in the order picture, animation, screenshot, set, each as `<name> threshold <n>` or `no <name> threshold`.

## Interfaces

Owner: `@thrashplay/wishem-image-pipeline`, `stages/judge-core.ts` and `src/node.ts` (`Judge`). Callers: `finalCheck` and `calibrate` of `image-trial`; `judgeFixedTexts()` also `workbench-app`.

```ts
export interface JudgedAnimation {
  name: string
  /** The frames, in the order of play. */
  frames: readonly NamedPicture[]
  loop: boolean
  /** The time of one frame, or `null` for one step of the game. */
  frameMs: number | null
}

export interface JudgedScreenshot {
  picture: Rgba
  /** The slots in the screenshot, each one time. */
  slots: readonly string[]
}

export interface Judge {
  // as now, with:
  animationJudgeSystemText(criteria: string): string
  screenshotJudgeSystemText(criteria: string): string
  judgeAnimation(animation: JudgedAnimation, o: JudgeOptions): Promise<JudgeResult>
  judgeScreenshot(screenshot: JudgedScreenshot, o: JudgeOptions): Promise<JudgeResult>
}

/** The four system texts in the marker form: picture, set, animation, screenshot. */
export const judgeFixedTexts: () => Promise<readonly string[]>
```

Owner: `@thrashplay/wishem-trial-game`, `src/scene.ts`, exported from `src/index.ts`. Caller: `image-trial`.

```ts
export interface ScenePiece {
  slot: string
  x: number
  y: number
}

export interface Scene {
  width: number
  height: number
  /** In the order of drawing. */
  pieces: readonly ScenePiece[]
}

/** The scene of the screenshot of the judge. */
export const sceneOf: (manifest: AssetSlots) => Scene
```

Owner: `@thrashplay/wishem-image-trial`. Callers: `final-check.ts`, `evaluate.ts`, `baseline.ts`, `calibrate.ts`.

```ts
// src/scene.ts
/** The screenshot: the stage, opaque black, with each piece of the scene drawn in order. */
export const drawScreenshot: (scene: Scene, pictures: ReadonlyMap<string, Rgba>) => Rgba
/** The slots of the scene, each one time, in the order of the first piece of each. */
export const sceneSlots: (scene: Scene) => string[]

// src/sheet.ts
export const writeContactSheets: (
  folder: string,
  manifest: AssetSlots,
  files: ReadonlyMap<string, Uint8Array>,
) => Promise<void>

// src/final-check.ts
export interface AnimationResult {
  name: string
  judge: JudgeResult
  pass: boolean
}

export interface ScreenshotResult {
  judge: JudgeResult
  pass: boolean
  advisory?: true
}

export interface SubmitResult {
  // as now, with:
  animations: readonly AnimationResult[]
  screenshot?: ScreenshotResult
  thresholds: { picture: number; animation: number; screenshot: number; set: number }
}

// src/config.ts
export interface RunConfig {
  // as now, with:
  thresholds: { picture: number | null; animation: number | null; screenshot: number | null; set: number | null }
}

// src/calibrate.ts
export interface LabelScores {
  mean: number
  low: number
  high: number
  set?: number
  animation?: { low: number; high: number }
  screenshot?: number
}

export interface Calibration {
  // as now, with:
  animation: number | null
  screenshot: number | null
}
```

## Data Model

New: `JudgedAnimation`, `JudgedScreenshot`, `ScenePiece`, `Scene`, `AnimationResult`, `ScreenshotResult`. Modified: `Judge`, `SubmitResult`, `RunConfig.thresholds`, `LabelScores`, `Calibration`.

```mermaid
classDiagram
  class SubmitResult {
    slots
    animations
    screenshot
    set
    thresholds
  }
  class AnimationResult {
    name
    judge
    pass
  }
  class ScreenshotResult {
    judge
    pass
    advisory
  }
  class Scene {
    width
    height
  }
  class ScenePiece {
    slot
    x
    y
  }
  class Calibration {
    animation
    screenshot
  }
  SubmitResult "1" --> "*" AnimationResult
  SubmitResult "1" --> "0..1" ScreenshotResult
  Scene "1" --> "*" ScenePiece
  ScreenshotResult ..> Scene : drawn from
```

## Examples

A submit of all slots (part of the output):

```text
enemy-a          pass  judge 78.4: The outline is clean.  animation 74.0: b.png and c.png keep one body.
enemy-c          fail  judge 76.0  animation 58.5: c.png is a different creature.
explosion        pass  judge 71.0  animation 69.2
floor-base       pass  judge 73.5
screenshot       fail  judge 61.0: The enemies of the bottom row are hard to see on the floor.
set                    judge 74.0
submit 6: fail
```

A dry run of `player-ship` and `enemy-a`:

```text
player-ship      pass  judge 80.2
enemy-a          pass  judge 77.9
screenshot       advisory  judge 40.0: Most of the art is one flat colour.
set                    judge 75.5
submit 1: pass
```

A run configuration of trial 1:

```text
$ wishem-image-trial init /t/run-1 --project /t/copy --config /t/trial-1.json --brief /t/brief.md --criteria /t/criteria.txt
init: /t/trial-1.json: thresholds.animation is missing
$ echo $?
1
```

`calibrate` (the label lines and the last line):

```text
good    mean 85.1  low 80.0  high 90.3  set 85.0  animation 70.0 to 82.0  screenshot 80.0
middle  mean 62.4  low 55.0  high 70.0  set 60.0  animation 50.0 to 62.0  screenshot 64.0
bad     mean 21.7  low 10.2  high 35.5  animation 12.0 to 30.5
picture threshold 75.0, animation threshold 66.0, screenshot threshold 72.0, set threshold 72.5: the owner approves the thresholds
```

## Failure Modes

The new judge calls go through the model host and the model command of the run, as the picture judge and the set judge. No new network call, scheduled job, or store.

| Failure                                                    | Behavior                                                                                                             | Recovery                                                  |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| An animation or screenshot judge has too few valid samples | The result is `no-result`; `submit: the judge could not run: <k> of <n> samples are valid.`; the submit is counted   | The designer submits again                                |
| The model command refuses at the safety stop               | As now: `model-calls` ends the run when `modelCalls` is a number                                                     | None; trial 2 has `modelCalls` `null`                     |
| A frozen file is not a PNG file                            | Its slot fails `notPng`; its animation is not judged; the screenshot draws no piece of it                            | The designer fixes the slot                               |
| A write of a contact sheet fails                           | `evaluate`, `baseline`, or `calibrate` ends with exit code 1 after its judge calls; the files written before it stay | Run the command again; `baseline` reuses its option files |

Each judge call is a new sample; a repeated submit is a new submit, as now. The sheets are written again in full at each run of the command.

## Package Impact

| Package                             | Published | Bump  | Why                                                                                                            |
| ----------------------------------- | --------- | ----- | -------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-image-pipeline` | private   | minor | The animation judge and the screenshot judge; four fixed texts; the judge version `j3`.                        |
| `@thrashplay/wishem-trial-game`     | private   | minor | The scene of the screenshot (`sceneOf`).                                                                       |
| `@thrashplay/wishem-image-trial`    | private   | major | Two required thresholds; the new judges in the final check; the contact sheets; `calibrate` proposes two more. |
| `@thrashplay/wishem-workbench-app`  | private   | patch | Its model service accepts the two new fixed texts of the judge (no code change).                               |

The major bump of a private package changes no published consumer.

## The architecture document

No task adds a command, a store, a package, a process, or a dependency between packages: `image-trial` already depends on `trial-game` and `image-pipeline`. The new files go in `private/` of the run, which is the run folder of the existing command. Task 5 adds the new files of `private/` to the row "Image trial run folder" and to the file list of the prose in `docs/architecture/README.md`. No task changes `render.mjs` or the alt text: there is no new container and no new relation.

## Rules of the tests

- Run the type check, lint, and the tests of each package through `heavy.mjs`, one package for each command.
- The judge tests use a fake `call` that records each request. No test calls a real model.
- Each picture test uses synthetic pictures that the test makes (filled rectangles of distinct colours). No test reads a picture of a trial or of the calibration.
- The final check, submit, evaluate, baseline, and calibrate tests use the fake model call (`ModelCall`) of the existing tests and a manifest with the keys of #2664.
- A test that the screenshot of `evaluate` is the picture of the judge decodes `screenshot.png` and the image of the recorded screenshot request, and compares the pixels.
- No new test starts a process that the existing tests do not start, or uses a port.

## The test guide

The results are the results after the change. Steps 1 to 6 are automated tests (named in each step). The owner step after them is not a numbered step.

1. `pnpm --filter @thrashplay/wishem-image-pipeline test`. Result: each test passes; `judge-core.test.ts` has the tests of `judgeAnimation` and `judgeScreenshot`, and `judge-fixed-texts.test.ts` expects four texts.
2. `pnpm --filter @thrashplay/wishem-trial-game test`. Result: `scene.test.ts` passes: the scene agrees with the start state.
3. Draw the screenshot of a set where each slot is one colour. Result: the pixel at the centre of the player is the colour of `player-ship`, and the pixel at x 420, y 330 is the colour of `floor-patch` (`scene.test.ts` of `image-trial`).
4. A final check of all 35 slots with a fake judge that gives 50 to the animation of `enemy-c` and 90 to each other call, with `thresholds.animation` 60. Result: the line of `enemy-c` is `fail` with `animation 50.0`, and the result is `fail` (`final-check.test.ts`, `submit.test.ts`).
5. A submit of the run slots `player-ship` and `enemy-a`. Result: the submit folder has 35 PNG files, no animation is judged, and the line `screenshot` has `advisory` (`submit.test.ts`).
6. `calibrate` with three labels of synthetic pictures and a fake model command. Result: the last line names the four thresholds, and `private/calibration/good/` has `screenshot.png` (`calibrate.test.ts`).
   Owner step (not numbered; done in #2671, not in this change): after #2671 makes the calibration pictures, run `wishem-image-trial calibrate <run> --pictures <folder>`. Open `private/calibration/<label>/screenshot.png` and the animation files. Result: the owner sees each label in the game and approves the four thresholds.

## Owner decisions (recommendations)

These are open. The plan uses the recommendation of each. The lead records the answer of the owner. The options are in design-record.md.

1. **The source of the screenshot.** A scene drawn in Node.js from the frozen files and the start state of the game (D3).
2. **The moment of the scene.** The start places, the first frame of each enemy, one explosion at frame 2, one shot of each kind, the shield series, three lives, and no text (D4).
3. **The input of the animation judge.** Each frame as one picture, in order (D1).
4. **The set judge.** No change: each slot as one picture in one call.
5. **The screenshot of a run of a few slots.** Always judged, and advisory when a slot of the scene is not in the run (D5).
6. **The thresholds.** Two new thresholds, `animation` (each animation) and `screenshot`, proposed as the picture and the set thresholds are (D8, D11).
7. **The ground of the sheets of the owner.** The `floor-base` picture (D9).
8. **Where the owner sees the sheets.** `evaluate`, `baseline`, and `calibrate` write them; a submit does not (D9).
9. **The designer and the screenshot.** The designer gets the notes and the score of the screenshot, not the picture.

## Risks / Trade-offs

- [The drawn scene can differ from the game in the browser.] → `scene.test.ts` ties each place to the start state; the views draw each piece at `x`, `y` at the slot size with no scale. The owner sees `screenshot.png` in #2671 and can compare it with a driver shot.
- [A submit of all slots has 41 judge calls times the samples (205 with 5 samples), not 36 times.] → Trial 2 has `modelCalls` `null`. The judge tokens are a measure of the run.
- [The screenshot judge scores the whole set again.] → It is the only judge that sees the art in the game; the set judge sees the pictures one by one.
- [#2665 changes `final-check.ts`, `submit.ts`, and the same spec blocks.] → Apply starts after #2665 merges (see "Context").

## Migration Plan

None. A trial 1 run uses the commit of its pin. A trial 2 run configuration has the four thresholds with the approved numbers.
