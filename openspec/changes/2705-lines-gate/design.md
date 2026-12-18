# Design

## Context

See proposal.md, "Why". The final check of an image trial runs gates on the slots of the run. A gate is a check function of `stages/image-checks.ts`, loaded with `loadChecks()` of `@thrashplay/wishem-image-pipeline/node`. The settings of a gate come from `gates` of the run configuration.

## Goals / Non-Goals

Goals: one gate that fails a sprite picture or an animation frame with thin line artifacts.

Non-goals: a stage type for the gate (no stage type of Wishem is a gate); a gate for floor tiles, `player-shot`, or `enemy-shot`.

## Decisions

### D1: The run rule

A thin run is a horizontal or vertical run of 1 to `thick` pixels thickness and at least `minRun` pixels length, inside the opaque shape. A run pixel is transparent, or is opaque and differs from the pixel on each side by more than `step` (OKLab distance times 100). When the run pixels are opaque, the two side pixels differ from each other by less than `sides` OKLab lightness times 100.

A thin run is a line when its length is at least the larger of `minRun` and `share` percent of the opaque width (horizontal run) or height (vertical run). A shorter run is detail.

### D2: The animation rule

The gate of an animation fails when a frame differs from frame 1 and each differing pixel is on a line of that frame or of frame 1. The gate is a set gate on the first frame.

### D3: The slot scope

The gate runs on each slot of the run that is not a floor tile and not `player-shot` or `enemy-shot`, and on each animation of the manifest.

### D4: The settings

Defaults: `minRun` 8, `thick` 2, `step` 20, `sides` 8, `share` 20. The calibration is in `/workspace/.agent/wishem/reports/2705/calibration.txt`:

- Good set (trial 2, 4-frame animations): 3 of 4 fail (`enemy-a`, `enemy-b`, `enemy-c`). `explosion` holds no line and passes.
- Dry run 3 (`player-ship`, `enemy-a`): 2 of 2 pass.
- `share` 10: `player-ship` of dry run 3 fails.
- `share` 30 and 40: same result as 20.
- `share` 60: `enemy-a` passes.
- Chosen `share`: 20.

## Interfaces

Owner: `@thrashplay/wishem-image-pipeline`.

```ts
// stages/image-checks.ts and src/node.ts
export interface LinesSettings {
  minRun?: number
  thick?: number
  step?: number
  sides?: number
  share?: number
}
// in Checks
lines(p: Rgba, s?: LinesSettings): Verdict
linesFrames(set: readonly NamedPicture[], s?: LinesSettings): Verdict
```

## Package Impact

| Package                             | Published | Bump  | Why                                            |
| ----------------------------------- | --------- | ----- | ---------------------------------------------- |
| `@thrashplay/wishem-image-pipeline` | private   | minor | The checks `lines` and `linesFrames`.          |
| `@thrashplay/wishem-image-trial`    | private   | minor | The gate `artifacts.lines` in the final check. |

## Risks / Trade-offs

- The gate fails 3 of 4 good calibration animations. A good animation with drawn lines fails by design.
- A change of `share` moves the result (see D4). The default 20 is the value with the stable result on 20 to 40.
