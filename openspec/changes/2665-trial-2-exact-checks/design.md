# Design

## Context

See proposal.md, "Why". This change needs the change of #2664 (`openspec/changes/2664-trial-game-animations-floor/`): the 35 slots, the manifest keys `animations` and `floor`, `SlotAnimation`, `SlotFloor`, and `floorSlotAt` of `@thrashplay/wishem-trial-game`. Apply starts after that change merges.

- The check functions are one file: `image-pipeline/stages/image-checks.ts`. It imports nothing and uses no Node.js API. `loadChecks()` of `image-pipeline/src/node.ts` loads it, and `node.ts` repeats the `Checks` interface. The README row of `loadChecks()` says "The seven check functions".
- The final check is `image-trial/src/final-check.ts`. `slotChecks` gives `size`, `alpha` (`opaque` only for `background`), `palette`, and `body` (not for `NO_BODY`: `player-shot`, `enemy-shot`, `explosion`, `background`). `setChecks` gives `setPalette` (the run slots), `pair` (`PAIR`), and `series` (`SERIES`), and marks a gate advisory by its index in `[[], PAIR, SERIES]`. `KNOWN_CHECKS` and `REQUIRED_CHECKS` give the gate set rule (`gateSetProblem`).
- `gateOnlySlots(runSlots, manifestNames)` gives the pair and series slots that are not in the run. Its callers: `submit.ts:411`, `baseline.ts:477`, and `evaluate.ts:311`. Each freezes these files and passes them to `finalCheck` as `gateFiles`.
- `submit.ts:242` maps `pair` to `enemy-a` and `series` to `shield-block` (`ATTACHED`) to put a failed set gate on a slot line.
- `calibrate.ts` judges the pictures of `good`, `middle`, and `bad` and proposes the two judge thresholds. It reads no gate.
- The made-in-Wishem check (`made.ts`) is the source check of each picture. `walkPipeline` follows an `Asset` stage to the followed pipeline, and a stage after the source does not change the outcome.
- `art-judge/src/measures/contrast.ts` measures the mean OKLab lightness. The image pipeline does not import the art judge.
- #2583 (PR #2594) removed the check stage types. The gates run only in the final check.

## Goals / Non-Goals

Goals: exact, repeatable checks of the trial 2 properties in the final check, on all 35 slots, with each number from a gate setting of the run, and a proposal of each number from the calibration pictures.

Non-goals:

- The numbers of trial 2. #2671 runs `calibrate` on the calibration pictures, and the owner approves the numbers.
- A check stage type, or a check that the in-app agent can offer.
- The judge of animations and of a game screenshot (#2666), and the baseline (#2667).
- A new rule of the made-in-Wishem check.
- Text of the private vision or brief of trial 2.

## Decisions

### D1: "The check steps of Wishem" are the check functions of the image pipeline

The new checks go into `stages/image-checks.ts`, the one file of the checks of Wishem, and `loadChecks()` gives them to the final check. No stage type comes back: #2583 decided that the designer must pass the gates with general tools. See owner decision 1.

### D2: One palette

`setPalette` on all slots of the run is the "one palette" gate. With the trial 2 fixture, it covers the 16 frames and the 12 floor tiles. The `palette` gate of each slot stays. No new check.

### D3: The frames gate

`frames(set, { loop, differMin, differMax })` takes the frames of one animation in order. The frames must have one size, else the gate fails with the size fault of `setFault`. For each frame `i` after the first, `differ.<frame i>` is the percent of pixels whose RGBA value differs from frame `i - 1` (as `pair` counts). With `loop`, `differ.<first frame>` is the step from the last frame to the first frame. Each value must be in `differMin` to `differMax`. The upper limit catches a frame that is a new picture and not a step of the motion. `pair` required one colour set; `frames` does not, because `setPalette` holds the colours.

The final check runs `frames` on each entry of `manifest.animations`, with `loop` of the entry.

### D4: The growth gate

`growth(set, { grow })` takes the frames of an animation that does not loop. The area of a frame is the area of the smallest rectangle that holds each opaque pixel (0 when it has none). Each frame after the first must have an area of at least the area before it times `1 + grow / 100`. The measures are `area.<frame>`. The rectangle, not the opaque count, measures the growth: an explosion that breaks into parts can cover a larger place with fewer opaque pixels. See owner decision 3.

The final check runs `growth` on each animation with `loop: false`. In the trial 2 fixture, that is `explosion` only.

### D5: The seams gate

`seams(set, { pairs, ratio })` takes the floor tiles and the list of pairs. `seamPairs(floor)` of `final-check.ts` makes the list from the layout: for each cell, the cell to the right and the cell below, as `{ first, second, side }` with `side` `right` or `below`, each different pair one time, in the order of the layout. A pair of one slot with itself (for example `floor-base` to the right of `floor-base`) is a pair.

For a pair with `side` `right`, the seam step is the mean colour step between the last column of `first` and the first column of `second`, row by row. The inner step is the mean colour step between each two pixels next to each other in a row, inside `first` and inside `second`. `below` uses rows in place of columns. A colour step is `(|dr| + |dg| + |db|) / 3`. The ratio is `seam / max(inner, 1)`. The gate passes when each ratio is at most `ratio`. The measures are `ratio` (the largest, two decimals) and `pairs` (the count). The reason names the pair with the largest ratio:

`The seam of floor-base and floor-edge-w (right) is 4.12 times the steps inside the tiles, more than 3.`

A tile that is not the size of the floor tile fails the gate with `<slot> is <w> x <h> pixels, not <tile> x <tile>.`

### D6: The contrast gate

`contrast(p, grounds, { lightness })` measures the mean OKLab lightness times 100 of the opaque pixels of `p` and of each ground. The measures are `lightness.<ground>` (the absolute difference, two decimals) and `lightness` (the smallest). It passes when the smallest is at least `lightness`. A picture with no opaque pixel fails with `The picture has no opaque pixel.` The OKLab formula is in `image-checks.ts` (it imports nothing, and the image pipeline gets no new dependency). A test checks the lightness of black (0), white (100), and three other colours against fixed reference values, to two decimals.

The grounds are `floor-base`, `floor-base-2`, `floor-patch`, and `floor-patch-2`: the tiles under most of the play. An edge or corner tile holds both. See owner decision 4.

The final check runs `contrast` on each slot of the run that is not a floor tile (23 slots of the trial 2 fixture), with `on` the slot.

### D7: The gates of a slot

`alpha` gets `{ opaque: true }` for each floor tile (each value of `manifest.floor.tiles`). `body` does not run on a floor tile, on a frame of the animation `explosion`, or on `player-shot` and `enemy-shot`. `background` leaves `NO_BODY`.

### D8: The set gates and their members

`setChecks` builds a list of `{ check, on?, members, run }`. `members` are the slots that the gate reads; advisory and `skipped` come from `members`, not from an index. The list, in order:

1. `setPalette`: members the run slots, no `on`.
2. `frames`: one for each animation, `on` the first frame, members the frames.
3. `growth`: one for each animation that does not loop, `on` the first frame.
4. `series`: `on` `shield-block`, members `SERIES`.
5. `seams`: no `on`, members the 12 floor tiles.
6. `contrast`: one for each run slot that is not a floor tile, `on` the slot, members the slot and the four grounds.

`gateOnlySlots(runSlots, manifest)` gives the members of entries 2 to 6 that the manifest has and the run has not, in the order of the manifest. Its three callers pass the manifest. `result.json` keeps `on` in each set gate. `formatResult` puts a failed set gate on the line of `on`, else on the line `set`; `ATTACHED` goes.

### D9: The gate set

`KNOWN_CHECKS`: `size`, `alpha`, `palette`, `body`, `setPalette`, `frames`, `growth`, `series`, `seams`, `contrast`. `REQUIRED_CHECKS`: each of them but `size` and `alpha`. `pair` is removed from `Checks`, from `image-checks.ts`, and from both lists: the `frames` gate of `enemy-a` covers `enemy-a` and `enemy-a-2`. A run configuration of trial 1 gets `init: ... the gate set of the run has an unknown check: pair`; a trial 1 run uses the commit of its pin. See owner decision 2.

The defaults of the new checks (used when a gate set gives no value): `differMin` 8, `differMax` 60, `grow` 10, `ratio` 3, `lightness` 15. They are starting values, not the numbers of trial 2. `run-config.example.json` gets the same values.

### D10: The calibration proposes the gate settings

`calibrate` runs `finalCheckGates` (the gates of D7 and D8 with no judge and no made check) on the pictures of each label, after the judge calls. It reads `animations` and `floor` from the manifest of the copy of the run. For each setting of the table below, it takes the measure from each verdict, and keeps the lowest and the highest value of each label. A gate that is `skipped` (a member is not in the label) gives no value.

| Setting                        | Measure (from each verdict)               | Limit         |
| ------------------------------ | ----------------------------------------- | ------------- |
| `palette.colours`              | `colours`                                 | upper         |
| `body.share`                   | `share`                                   | lower         |
| `setPalette.colours`           | `colours`                                 | upper         |
| `frames.differMin`             | each `differ.*`                           | lower         |
| `frames.differMax`             | each `differ.*`                           | upper         |
| `growth.grow`                  | each step `(area_i / area_i-1 - 1) * 100` | lower         |
| `series.keep2Min` / `keep2Max` | `keep2`                                   | lower / upper |
| `series.keep3Min` / `keep3Max` | `keep3`                                   | lower / upper |
| `seams.ratio`                  | `ratio`                                   | upper         |
| `contrast.lightness`           | `lightness`                               | lower         |

The proposal comes from `good` only: a lower limit is the lowest `good` value rounded down to one decimal, and an upper limit is the highest `good` value rounded up to one decimal. So each `good` picture passes the proposed gates. The `middle` and `bad` values show the owner how many weak pictures each number stops. `calibration.json` gets `gates: { "<check>.<setting>": { good, middle, bad, proposed } }`, with `{ low, high }` or `null` for each label and `proposed` a number or `null`.

## Interfaces

Owner: `@thrashplay/wishem-image-pipeline`, `stages/image-checks.ts` and `src/node.ts` (`Checks`). Caller: `finalCheck` and `finalCheckGates` of `image-trial`.

```ts
export interface SeamPair {
  readonly first: string
  readonly second: string
  readonly side: 'right' | 'below'
}

export interface Checks {
  size(p: Rgba, s: { width: number; height: number }): Verdict
  alpha(p: Rgba, s?: { opaque?: boolean }): Verdict
  palette(p: Rgba, s?: { colours?: number }): Verdict
  body(p: Rgba, s?: { share?: number }): Verdict
  setPalette(set: readonly NamedPicture[], s?: { colours?: number }): Verdict
  /** The frames of one animation, in order. */
  frames(set: readonly NamedPicture[], s: { loop: boolean; differMin?: number; differMax?: number }): Verdict
  /** The frames of one animation that does not loop, in order. */
  growth(set: readonly NamedPicture[], s?: { grow?: number }): Verdict
  series(
    set: readonly NamedPicture[],
    s?: { keep2Min?: number; keep2Max?: number; keep3Min?: number; keep3Max?: number },
  ): Verdict
  /** The floor tiles, named by slot, and the pairs of the layout. */
  seams(set: readonly NamedPicture[], s: { tile: number; pairs: readonly SeamPair[]; ratio?: number }): Verdict
  /** One picture against each ground picture. */
  contrast(p: Rgba, grounds: readonly NamedPicture[], s?: { lightness?: number }): Verdict
  coloursOf(p: Rgba): readonly string[]
}
```

Owner: `@thrashplay/wishem-image-trial`, `src/final-check.ts`. Callers: `submit.ts`, `baseline.ts`, `evaluate.ts`, `calibrate.ts`.

```ts
export interface SetGate {
  check: string
  /** The slot whose line shows a fail. No `on`: the line `set`. */
  on?: string
  verdict: Verdict | 'skipped'
  advisory?: true
}

export interface SubmitResult {
  // as now, with:
  setGates: readonly SetGate[]
}

/** The member slots of the set gates (but `setPalette`) that the manifest has and the run has not. */
export const gateOnlySlots = (runSlots: readonly string[], manifest: AssetSlots): string[]

/** Each different pair of neighbouring cells of the layout, to the right and below. */
export const seamPairs = (floor: SlotFloor): SeamPair[]

/** The gates of a slot and the set gates on named pictures, with no judge and no made check. */
export const finalCheckGates = (o: {
  manifest: AssetSlots
  slots: readonly string[]
  gates: RunFacts['gates']
  pictures: readonly NamedPicture[]
  gatePictures: readonly NamedPicture[]
}): Promise<{ slots: { slot: string; gates: { check: string; verdict: Verdict }[] }[]; setGates: SetGate[] }>
```

Owner: `@thrashplay/wishem-image-trial`, `src/calibrate.ts`. Caller: the CLI `calibrate`.

```ts
export interface GateRange {
  low: number
  high: number
}

export interface GateProposal {
  good: GateRange | null
  middle: GateRange | null
  bad: GateRange | null
  proposed: number | null
}

export interface Calibration {
  picture: number
  set: number | null
  labels: Readonly<Record<Label, LabelScores>>
  /** Keyed `<check>.<setting>`, in the order of the table of D10. */
  gates: Readonly<Record<string, GateProposal>>
}
```

## Data Model

Modified: `Checks` (four new checks, no `pair`), the set gate record of `SubmitResult` (`on`), and `Calibration` (`gates`). New: `SeamPair`, `SetGate`, `GateProposal`.

```mermaid
classDiagram
  class Checks {
    frames()
    growth()
    seams()
    contrast()
  }
  class SeamPair {
    first
    second
    side
  }
  class SubmitResult
  class SetGate {
    check
    on
    verdict
    advisory
  }
  class Calibration {
    gates
  }
  class GateProposal {
    good
    middle
    bad
    proposed
  }
  Checks ..> SeamPair : seams reads
  SubmitResult "1" --> "*" SetGate
  Calibration "1" --> "*" GateProposal
```

## Examples

A submit of all slots (part of the output):

```text
enemy-a          fail  frames: enemy-a-3 differs from enemy-a-2 in 2.4 percent of the pixels, not 8 to 60 percent. (measured: differ.enemy-a-2 14.2, differ.enemy-a-3 2.4, differ.enemy-a-4 13.9, differ.enemy-a 15.1)  judge 71.2
explosion        fail  growth: explosion-3 covers 1600 pixels, less than 10 percent more than the 1521 pixels of explosion-2. (measured: area.explosion 400, area.explosion-2 1521, area.explosion-3 1600, area.explosion-4 2304)  judge 66.0
enemy-b          fail  contrast: The lightness of the picture differs from floor-patch by 4.2, less than 15. (measured: lightness 4.2, lightness.floor-base 21.3, lightness.floor-base-2 19.8, lightness.floor-patch 4.2, lightness.floor-patch-2 5.1)  judge 74.5
floor-patch      fail  alpha: 1 pixel is not fully opaque. (measured: partial 0, notOpaque 1)  judge 70.0
set                    seams: The seam of floor-base and floor-edge-w (right) is 4.12 times the steps inside the tiles, more than 3. (measured: ratio 4.12, pairs 31)  judge 72.0
submit 4: fail
```

A gate set of trial 1:

```text
$ wishem-image-trial submit /t/run-1
submit: the gate set of the run has an unknown check: pair
$ echo $?
1
```

`calibrate` (the last lines):

```text
gate frames.differMin: good 9.62 to 31.4, middle 3.1 to 40.2, bad 0 to 88, proposed 9.6
gate growth.grow: good no value, middle no value, bad no value, proposed none
gate seams.ratio: good 0.84 to 1.62, middle 1.1 to 3.9, bad 2.2 to 9.4, proposed 1.7
gate contrast.lightness: good 18.46 to 41.3, middle 9.2 to 30.1, bad 1.05 to 12, proposed 18.4
picture threshold 75.0, set threshold 72.5: the owner approves the thresholds
```

## Failure Modes

No new network call, scheduled job, or multi-step write. The checks are pure functions. `calibrate` makes no new model call; it writes `calibration.json` one time, as now.

## Package Impact

| Package                             | Published | Bump  | Why                                                                                                              |
| ----------------------------------- | --------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-image-pipeline` | private   | major | Four new checks in `Checks`; `pair` is removed.                                                                  |
| `@thrashplay/wishem-image-trial`    | private   | major | The trial 2 gates in the final check; a gate set with `pair` is refused; `calibrate` proposes the gate settings. |

The major bumps of private packages change no published consumer. No other package imports `Checks` or `finalCheck`.

## The architecture document

No task adds a command, a store, a read or a write of a store, a package, a process, or a dependency. `calibrate` writes `private/calibration.json` as now, with one more key. No task changes `docs/architecture/README.md` or `render.mjs`.

## Rules of the tests

- Run the type check, lint, and the tests of each package through `heavy.mjs`, one package for each command.
- Each check test uses synthetic pictures that the test makes (filled rectangles, one-pixel steps). No test reads a picture of a trial or of the calibration.
- Each new check gets a test of each branch of its verdict: pass, each fail reason, and the size fault. A test that a limit is inclusive uses a value equal to the limit.
- The final check tests use a manifest object with the keys of #2664, so that they do not depend on the placeholder colours of the fixture.
- No new test starts a process or uses a port.

## The test guide

The results are the results after the change. Steps 1 to 5 are automated tests (named in each step).

1. `pnpm --filter @thrashplay/wishem-image-pipeline test`. Result: each test passes; `image-checks.test.ts` has the tests of `frames`, `growth`, `seams`, and `contrast`.
2. A final check of all 35 slots with a copy of `enemy-a-2` as `enemy-a-3`. Result: the `frames` gate of `enemy-a` fails with `differ.enemy-a-3` 0, and the line of `enemy-a` has `frames` (`final-check.test.ts`).
3. A final check of a floor with a black right column in `floor-base`. Result: the line `set` has `seams` and names `floor-base` (`final-check.test.ts`).
4. A submit of the run slots `player-ship` and `enemy-a`. Result: the folder of the submit has `enemy-a-2.png` to `enemy-a-4.png` and the four ground tiles; `frames` of `enemy-a` and `contrast` of both slots are advisory (`submit.test.ts`).
5. `calibrate` with three labels of synthetic pictures and a fake model command. Result: one `gate` line for each setting of D10, and `calibration.json` has `gates` (`calibrate.test.ts`).
6. After #2671 makes the calibration pictures: `wishem-image-trial calibrate <run> --pictures <folder>`. Result: a proposed number for each gate setting. The owner approves the numbers. (Done in #2671, not in this change.)

## Owner decisions (recommendations)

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
