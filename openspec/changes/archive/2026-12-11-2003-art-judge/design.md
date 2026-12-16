# Design

## Context

See proposal.md, "Why". The design notes of the product owner (`/workspace/.agent/wishem/reports/product-owner/art-judge-design.md`, section 3) propose the judge. This change takes the parts that the issue names. It has no tiles, no animation frames, and no blind naming. The issue makes the judge a development tool of the repository, so it is a package in `nodejs/wishem/`, not a tool of the state folder.

- `fast-png` is in the catalog (`pnpm-workspace.yaml`). `agent` and `workbench-app` use it.
- `nodejs/wishem/agent/src/adapters/claude.ts` runs the Claude command as `claude -p` with a temporary folder as its working folder. The judge uses the same command path.
- The manifest `asset-slots.json` and the placeholder art come from #2002, which is open. This change defines the manifest shape (D2), and its fixture copies the slots of #2002.
- The tools of Wishem (`bench`, `docs-check`, `lint-rules`) are not dependencies of the launcher `@thrashplay/wishem`. The test `docs-check/src/wishem-dependencies.test.ts` holds that list.

## Goals / Non-Goals

**Goals:**

- Part H gives the same bytes for the same input.
- Part S reports its spread, and the health check measures it.
- Each test runs with no model: a fake Claude command (D13) stands in.

**Non-Goals:**

- Tiles, tile seams, animation frames, ramp structure, blind naming (design notes H4, H12, H13, S1).
- A link run between two judge versions (design notes 3.6). `compare` refuses two versions.
- A Wishem feature. The workbench does not run the judge.
- A choice of the brief values for the trial. The brief is an input.

## Decisions

### D1. The package

A new private package `@thrashplay/wishem-art-judge` in `nodejs/wishem/art-judge`, made as `fake-image-service` is made: `package.json` with `exports`, `bin/wishem-art-judge.js` (imports `../dist/cli.js`), `src/`, then `pnpm install && pnpm sync`. Dependency: `fast-png` (`catalog:`).

- `docs-check` gets it as a development dependency (`render.mjs` needs each package there).
- `TOOLS` of `wishem-dependencies.test.ts` names it. The launcher does not depend on it. Line 328 of `docs/architecture/README.md` names it with `docs-check`, `lint-rules`, and `bench`.
- `render.mjs` puts `art-judge` in the layer "Checks and releases". The package table of `docs/architecture/README.md` gets a row (layer 6). Run `node nodejs/wishem/docs/architecture/render.mjs` and then `--check`.

### D2. The inputs

- **Set folder:** PNG files `<slot name>.png`. Another file goes to `ignored`. A slot with no file is `missing`.
- **Manifest** (`asset-slots.json`): `{ "slots": [{ "name": "player-ship", "width": 16, "height": 16, "description": "The ship of the player." }] }`. A name is kebab-case and unique. Width and height are whole numbers from 1 to 4096.
- **Brief** (`brief.json`): see "Interfaces". `palette` is a list of `#rrggbb` (1 to 256, unique). `pixelScale` is 1 to 8. `outline.rule` is `required` or `none`. `light` is one of `top-left`, `top`, `top-right`, `left`, `right`, `bottom-left`, `bottom`, `bottom-right`. `background` names the slot of the background. `permit.halfAlpha` and `permit.blend` name slots. `slots` maps a slot name to its words; each manifest slot has an entry.
- A fault gives `InputError` with the text `<file>: <fault>`, for example `brief.json: palette has no colour`, `asset-slots.json: slot 3 has no width`, `brief.json: slot enemy-b has no words`.
- The fixture `fixtures/asset-slots.json` holds the 10 slots of #2002 (player-ship, enemy-a, enemy-b, enemy-c 16x16; player-shot 2x8; enemy-shot 4x8; explosion 16x16; shield-block 8x8; lives-icon 8x8; background 224x256). `fixtures/brief.json` holds a palette of 16 colours, scale 1, outline `required`, light `top-left`.

### D3. Pixels and colour

- A pixel is **opaque** at alpha 255, **transparent** at alpha 0, **half** otherwise. fast-png output is converted to RGBA 8-bit (grey, grey-alpha, RGB, palette PNG). A 16-bit PNG is reduced with `v >> 8`.
- A colour is the RGB of an opaque pixel, written `#rrggbb`. Palette match is exact.
- Lightness and distances use OKLab from sRGB (the standard Björn Ottosson matrices). `L` is from 0 to 1.
- A **sprite** is each slot except the background slot. Outline, contrast, silhouette, light, and set spread read sprites only.
- Numbers in the result are rounded to 4 decimals with `Math.round(x * 1e4) / 1e4`. Keys are written in a fixed order.

### D4. The floors

- **Palette:** `share` = opaque pixels with a palette colour / opaque pixels (1 when no opaque pixel). `offPalette` = distinct opaque colours not in the palette. Pass when `share >= floors.paletteShare` (pack default 0.98).
- **Pixel grid:** `halfAlpha` = count of half pixels. `blend` = count of opaque pixels with a colour not in the palette, where for one pair of opposite 4-neighbours A and B (left and right, or up and down), both opaque, `d(A,C) + d(C,B) <= 1.05 * d(A,B)` and `d(A,C) > 0.02` and `d(C,B) > 0.02` (`d` is OKLab distance). Pass when each count is 0, or the slot is in `permit.halfAlpha` for `halfAlpha`, or in `permit.blend` for `blend`.
- **Size:** pass when width and height equal the slot. A `missing` slot fails it; its other measures are `null`.
- The set passes the floors when each slot passes each floor.

### D5. The other measures

- **Scale:** `scale` = the largest k from 1 to 8 where k divides width and height and each k by k block at (k·i, k·j) has one RGBA value. An image with one opaque colour, or with width or height below 4 × k, does not count for k > `brief.pixelScale`; for such an image, `scale` is at most `brief.pixelScale`. Set: `sameScale` = share of images with `scale == brief.pixelScale`.
- **Outline:** a boundary pixel is opaque with a 4-neighbour that is transparent or outside the canvas. `coverage` = share of boundary pixels with `L <= thresholds.outlineLightness` (default 0.35) or the colour `outline.colour`. `mode` = the most frequent boundary colour (ties: the lower `#rrggbb`). `match` = `coverage >= thresholds.outlineCoverage` (default 0.9) for `required`, `coverage < 0.5` for `none`. Set: `sameColour` = share of sprites whose `mode` is the most frequent `mode`.
- **Contrast:** `contrast` = |mean L of the opaque sprite pixels − mean L of the background pixels|. `pass` = `contrast >= thresholds.contrast` (default 0.2). With no background image: `null`.
- **Silhouette:** `fill` = opaque / bounding box area. `holes` = 4-connected transparent areas that do not reach the canvas edge. `isolated` = opaque pixels with no opaque 8-neighbour. `largestShare` = opaque pixels of the largest 8-connected part / opaque pixels. `oneShape` = `largestShare >= thresholds.largestShare` (default 0.95) and `isolated == 0`.
- **Light:** centre C = mean (x, y) of opaque pixels; centre W = the same weighted by L. Vector `W − C` (y down). Length < 0.25: `flat`. Else `angle` in degrees (0 = right, 90 = down) and `match` = the angle difference to the brief direction <= 60. `top-left` is 225 degrees.
- **Set spread:** for `colours` (distinct opaque colours), `meanL`, `coverage`, `fill`, `contrast`: the mean absolute deviation from the median, divided by the median, across sprites; with median 0, the mean absolute deviation. (A median absolute deviation ignores one odd sprite, so it is not used.) `spread.mean` = the mean of the five.

### D6. The judge pack and the version

`judge/judge.json` in the package holds `model`, `samples` (5), `pairRounds` (1), `floors`, `thresholds`, and `weights`. `judge/rubric.md` holds the rubric (D9). `PART_H_VERSION` is a constant in `src/version.ts`, raised by each change of Part H or of the anchor generator.

`judgeVersion = "h" + PART_H_VERSION + "-" + sha256(canonical JSON of { pack, rubric text })` first 12 hex characters. The model ID is in the pack, so a change of the model changes the version. `measure` writes the same version.

### D7. The result and the contact sheet

`result.json` (shape in "Interfaces"): `judgeVersion`, `input` (file names, sha256 of each input file), `ignored`, `slots` (manifest order), `set`, `floors`, `totals`, and `s` (`null` for `measure`). No time and no absolute path, so equal input gives equal bytes.

- `totals.h` = 100 × the weighted mean of the sprite sub-scores (each 0 or 1: palette, grid, size, scale, outline match, contrast pass, one shape, light match; `flat` counts as 1) × `(1 − min(1, spread.mean))`, rounded to 2 decimals.
- `totals.s` = the mean of the sprite and set rubric totals (0 to 100); `totals.rating` = the ladder rating; both `null` with no Part S.

`sheet.png`: one cell for each sprite in manifest order, 4 cells in a row, a cell of 72 by 72 pixels. The cell is filled with the background image (tiled from its top-left), and the sprite is upscaled by the largest whole number n <= 4 that fits in 64, and centred. A missing slot gets an empty cell. Written with fast-png, RGBA, no text.

### D8. The model runner

`createClaudeRunner({ command, timeoutMs, stopMs })` runs `[...command, '-p', prompt, '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', 'Read', '--allowedTools', 'Read', '--permission-mode', 'dontAsk', '--strict-mcp-config', '--disable-slash-commands', '--safe-mode']` in a new `mkdtemp` folder that holds copies of the images, named `a.png`, `b.png`, … (blind). The prompt names those files. It reads stdout as JSON and takes `result`. It removes the folder at the end, also on a failure. `command` default `['claude']`; the environment variable `WISHEM_ART_JUDGE_CLAUDE` replaces it with one program path. `timeoutMs` default 180000; at the limit it sends `SIGTERM`, then `SIGKILL` after `stopMs` (default 5000; tests set a short value). A start error `ENOENT` gives `ClaudeMissingError`.

### D9. The rubric and the absolute scores

`judge/rubric.md` has five criteria, each scored 0 to 4, with one sentence for each level: **fit** (the image is the slot of its words), **style** (palette, pixel grid, outline, light of the brief), **set** (it looks from the same game as the other images), **form** (the shape reads at 1x), **mood** (the mood words). The prompt gives the rubric, the mood, the words of the slot, and asks for one JSON object `{"fit":n,"style":n,"set":n,"form":n,"mood":n}` with whole numbers.

- A sprite request has one image: the sprite upscaled by 8 on the background (nearest neighbour). The set request has `sheet.png`.
- Each sample is one run of the runner. An answer with no valid object gets one retry. Then the sample is invalid.
- For each criterion: mean and population standard deviation of the valid samples. Total = mean of the five means × 25. With fewer than 3 valid samples: `no-result`.
- The sprite order of the requests comes from a seeded shuffle (`seed` in the result; default 1).

### D10. The anchor ladder

`generateLadder(brief, manifest)` makes 5 sets, deterministic from the brief and the manifest:

- **Level 0:** for each sprite slot, a symmetric shape from a seeded random of its name (a filled ellipse plus 2 to 4 rectangles, mirrored), lit by the brief light with 3 shades of one palette hue (the 3 palette colours nearest in hue, by L), a one-pixel outline in the darkest palette colour when the rule is `required`. The background is the darkest palette colour with single-pixel stars of the lightest. All colours are palette colours.
- **Level 1:** level 0 with the palette broken: each colour moves 0.08 in OKLab a and b.
- **Level 2:** level 1 with noise: 5 % of opaque pixels get a random colour of the image.
- **Level 3:** level 2 with blur and resample: downscale by 2 with a box mean, upscale by 2 bilinear, alpha included.
- **Level 4:** level 3 with the outline removed (boundary pixels become transparent) and the light flipped (the image mirrored in both axes).

The ratings are 2000, 1750, 1500, 1250, 1000 for levels 0 to 4. `anchors` writes `level-0/` to `level-4/`. The ladder is part of the judge, so a change of the generator raises `PART_H_VERSION`.

### D11. The pairwise rating

For each anchor level and each round of `pairRounds`, the runner gets two contact sheets, the set as `a.png` and the anchor as `b.png`, and then the anchor as `a.png` and the set as `b.png`. The prompt asks which set fits the brief better, with the answer `{"better":"a"}` or `{"better":"b"}`. Two answers for the set: win (1). Two for the anchor: loss (0). Else: tie (0.5). An invalid answer counts as a tie.

The rating R solves `Σ (score_i − 1 / (1 + 10^((r_i − R) / 400))) = 0` over the comparisons, with bisection on [600, 2400] to 0.01, clamped to that range. The result gives each comparison and R.

### D12. The health check and the compare

`health --repeats n` (default 3) generates the ladder of the fixture brief and manifest. The option `--levels` (default `0,1,2,3,4`) selects the levels; the automated test uses `0,1,3` to stay short. It runs `judge` on each selected level `n` times, and `measure` two times. `health.json` gives, for each level, the mean and the standard deviation of `totals.s` and of `totals.rating`; `rankStability` = the mean Kendall tau-b between the order of the levels by `totals.s` in each repeat and the damage order (a tie of two levels counts 0); `hSpread` = 0 when the two Part H results are equal, else 1; `minDiff` = 2 × the pooled standard deviation of `totals.s` (the square root of the mean of the variances); `ratingMinDiff` = 2 × the pooled standard deviation of `totals.rating`, computed the same way; `judgeVersion`. A level with no valid pairwise answer stops the run with exit code 1 and the message `no valid answer from the model in the pairwise part (level <n>, repeat <r>): <last error>`. The run writes no `health.json`.

`compare <old> <new> --health <file>`: different `judgeVersion` in any of the three files gives exit code 1. For `totals.h`, a change of 0 is `no change`; for `totals.s`, `minDiff` is the noise; for `totals.rating`, `ratingMinDiff` is the noise. One line for each total: `S total: no change (+2.5, noise 4.0)` or `S total: up (+9.0, noise 4.0)`. The H change has 2 decimals. The S and Rating change and noise have 1 decimal.

### D13. The fake Claude command

`fake/fake-claude.mjs` (in the package, not in `dist`) is a program that takes the arguments of D8. It reads the images that the prompt names, from its working folder. It first reduces each image by its native block scale (the scale rule of D5), so that the upscale of the render does not hide single pixels. Then it computes a quality q from 0 to 1: `(1 − min(1, 5 × the mean OKLab distance of the opaque pixels to the nearest palette colour)) × (1 − the blend share by D4) × (1 − the share of orphan pixels) × (light match by D5 ? 1 : 0.5)`. q falls strictly for the level pairs 0>1, 1>3, and 2>3 of the fixture ladder, for the sprite renders and the sheets. It does not fall from level 1 to 2 (the noise colours come from the image) or from level 3 to 4 (the removed outline shows the background). An orphan pixel is opaque with no 4-neighbour of the same colour. The blend share is the blend count divided by the opaque pixels. For a rubric prompt it answers each criterion as `round(4q + noise)`, with noise from −0.3 to 0.3, clamped to 0 to 4. For a pair prompt it picks the image with the higher q. On equal q it picks `a` or `b` from the seeded random of `FAKE_CLAUDE_SEED` and the call count. With no `FAKE_CLAUDE_STATE` the call count stays 0, so both orders of a pair give the same letter (a tie) and ratingMinDiff is 0. The noise is from a seeded random of `FAKE_CLAUDE_SEED` (default 1) and the call count, which it keeps in the file `FAKE_CLAUDE_STATE` when that is set. `FAKE_CLAUDE_MODE=garbage` answers `not json`. It writes `{"result":"..."}` as the Claude command does.

### D14. The command

```
wishem-art-judge measure --set <dir> --manifest <file> --brief <file> --out <dir>
wishem-art-judge judge   --set <dir> --manifest <file> --brief <file> --out <dir> [--samples n] [--no-pairwise] [--seed n]
wishem-art-judge anchors --manifest <file> --brief <file> --out <dir>
wishem-art-judge health  --out <dir> [--repeats n] [--samples n] [--levels 0,2,4]
wishem-art-judge compare <old result.json> <new result.json> --health <health.json>
```

Exit code 0 when the run is complete, also when a floor fails. Exit code 1 for an input error, a missing Claude command, or different judge versions. Exit code 2 for a wrong use of the command. Each run prints one summary line, for example `floors fail (palette: 9 slots) · H 12.50 · judge h1-3f9c0a7d21be`.

## Interfaces

All in `@thrashplay/wishem-art-judge`.

```ts
export interface Slot {
  name: string
  width: number
  height: number
  description: string
}
export interface Brief {
  palette: string[]
  pixelScale: number
  outline: { rule: 'required' | 'none'; colour?: string }
  light: 'top-left' | 'top' | 'top-right' | 'left' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right'
  mood: string
  background: string
  slots: Record<string, string>
  permit?: { halfAlpha?: string[]; blend?: string[] }
}
export interface Image {
  width: number
  height: number
  data: Uint8Array
} // RGBA 8-bit
export class InputError extends Error {}
export class ClaudeMissingError extends Error {}

export const readManifest: (file: string) => Promise<Slot[]>
export const readBrief: (file: string, slots: readonly Slot[]) => Promise<Brief>
export const readSet: (
  folder: string,
  slots: readonly Slot[],
) => Promise<{ images: Map<string, Image>; missing: string[]; ignored: string[] }>
export const readPng: (bytes: Uint8Array) => Image
export const writePng: (image: Image) => Uint8Array

export interface SlotResult {
  name: string
  missing: boolean
  floors: { palette: boolean; grid: boolean; size: boolean }
  palette: { share: number; offPalette: number } | null
  grid: { halfAlpha: number; blend: number } | null
  size: { width: number; height: number; expected: { width: number; height: number } }
  scale: number | null
  outline: { coverage: number; mode: string; match: boolean } | null
  contrast: { contrast: number; pass: boolean } | null
  silhouette: { fill: number; holes: number; isolated: number; largestShare: number; oneShape: boolean } | null
  light: { angle: number; match: boolean } | 'flat' | null
}
export interface HResult {
  slots: SlotResult[]
  set: {
    sameScale: number
    sameColour: number
    spread: Record<'colours' | 'meanL' | 'coverage' | 'fill' | 'contrast' | 'mean', number>
  }
  floors: { pass: boolean; failed: Record<string, string[]> }
  h: number
}
export const measure: (input: {
  images: Map<string, Image>
  missing: string[]
  slots: readonly Slot[]
  brief: Brief
  pack: JudgePack
}) => HResult
export const renderSheet: (input: { images: Map<string, Image>; slots: readonly Slot[]; brief: Brief }) => Image

export interface JudgePack {
  model: string
  samples: number
  pairRounds: number
  floors: { paletteShare: number }
  thresholds: { outlineLightness: number; outlineCoverage: number; contrast: number; largestShare: number }
  weights: Record<'palette' | 'grid' | 'size' | 'scale' | 'outline' | 'contrast' | 'silhouette' | 'light', number>
}
export const loadPack: () => Promise<{ pack: JudgePack; rubric: string; judgeVersion: string }>

export type ModelRunner = (request: { prompt: string; images: readonly Uint8Array[]; model: string }) => Promise<string>
export const createClaudeRunner: (options?: {
  command?: readonly string[]
  timeoutMs?: number
  stopMs?: number
}) => ModelRunner

export interface Criterion {
  mean: number
  sd: number
}
export type RubricScore =
  { criteria: Record<'fit' | 'style' | 'set' | 'form' | 'mood', Criterion>; total: number; valid: number } | 'no-result'
export const scoreAbsolute: (input: {
  runner: ModelRunner
  pack: JudgePack
  rubric: string
  brief: Brief
  slots: readonly Slot[]
  images: Map<string, Image>
  sheet: Image
  seed: number
}) => Promise<{ sprites: Record<string, RubricScore>; set: RubricScore; seed: number }>

export interface Ladder {
  levels: { level: number; rating: number; images: Map<string, Image> }[]
}
export const generateLadder: (brief: Brief, slots: readonly Slot[]) => Ladder
export interface Comparison {
  level: number
  round: number
  answers: ['a' | 'b' | 'invalid', 'a' | 'b' | 'invalid']
  score: 0 | 0.5 | 1
}
export const rateAgainstLadder: (input: {
  runner: ModelRunner
  pack: JudgePack
  brief: Brief
  sheet: Image
  ladder: Ladder
  slots: readonly Slot[]
}) => Promise<{ rating: number; comparisons: Comparison[] }>
export const fitRating: (comparisons: readonly { anchor: number; score: number }[]) => number

export interface Health {
  judgeVersion: string
  levels: { level: number; mean: number; sd: number; ratingMean: number; ratingSd: number }[]
  rankStability: number
  hSpread: 0 | 1
  minDiff: number
  ratingMinDiff: number
}
export const runHealth: (input: {
  runner: ModelRunner
  repeats: number
  samples?: number
  levels?: readonly number[]
}) => Promise<Health>
export const compareResults: (oldResult: JudgeResult, newResult: JudgeResult, health: Health) => string[]
export const kendallTau: (a: readonly number[], b: readonly number[]) => number

export interface JudgeResult {
  judgeVersion: string
  input: { set: string[]; manifest: string; brief: string; sha256: Record<string, string> }
  ignored: string[]
  slots: SlotResult[]
  set: HResult['set']
  floors: HResult['floors']
  totals: { h: number; s: number | null; rating: number | null }
  s: {
    sprites: Record<string, RubricScore>
    set: RubricScore
    seed: number
    comparisons: Comparison[]
    errors: string[]
  } | null
}
```

## Data Model

All types are new.

```mermaid
classDiagram
  JudgeResult "1" *-- "many" SlotResult
  JudgeResult "1" *-- "0..1" PartS
  PartS "1" *-- "many" RubricScore
  PartS "1" *-- "many" Comparison
  Ladder "1" *-- "5" Level
  Comparison --> Level : anchor
  Health --> Ladder : reference sets
  JudgeResult --> JudgePack : judgeVersion
  class SlotResult { name; floors; palette; grid; size; scale; outline; contrast; silhouette; light }
  class RubricScore { criteria; total; valid }
  class Comparison { level; round; answers; score }
  class Health { levels; rankStability; hSpread; minDiff; ratingMinDiff }
```

## Sequence

```mermaid
sequenceDiagram
  participant U as Person
  participant J as wishem-art-judge
  participant C as claude -p
  U->>J: judge --set --manifest --brief --out
  J->>J: read inputs, measure (Part H), render sheet
  loop each sample of each sprite and of the set
    J->>J: mkdtemp, copy images as a.png
    J->>C: prompt (rubric, brief words), --model, --tools Read
    C-->>J: {"result": "{\"fit\":3,...}"}
    alt no valid object
      J->>C: one retry
    end
    J->>J: rm temp folder
  end
  loop each anchor level, both orders
    J->>C: a.png, b.png, which fits better
    C-->>J: {"better":"a"}
  end
  J->>J: fit rating, write result.json and sheet.png
  alt claude not installed
    J-->>U: exit 1, install message, no result
  end
```

## Examples

```
$ node nodejs/wishem/art-judge/bin/wishem-art-judge.js measure --set /tmp/aj/ladder/level-0 --manifest nodejs/wishem/art-judge/fixtures/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --out /tmp/aj/m0
floors pass · H 91.40 · judge h1-3f9c0a7d21be
wrote /tmp/aj/m0/result.json and /tmp/aj/m0/sheet.png

$ node nodejs/wishem/art-judge/bin/wishem-art-judge.js measure --set /tmp/aj/ladder/level-4 ... --out /tmp/aj/m4
floors fail (palette: 9 slots, grid: 9 slots) · H 0.00 · judge h1-3f9c0a7d21be

$ FAKE_CLAUDE_STATE=/tmp/aj/state.json WISHEM_ART_JUDGE_CLAUDE=$FAKE node nodejs/wishem/art-judge/bin/wishem-art-judge.js health --out /tmp/aj/health

$ node nodejs/wishem/art-judge/bin/wishem-art-judge.js compare /tmp/aj/j1/result.json /tmp/aj/j2/result.json --health /tmp/aj/health/health.json
H total: no change (+0.00)
S total: no change (+2.5, noise 4.0)
Rating: up (+120.0, noise 40.0)

$ node nodejs/wishem/art-judge/bin/wishem-art-judge.js measure --set /tmp/aj/none --manifest bad.json --brief nodejs/wishem/art-judge/fixtures/brief.json --out /tmp/aj/x
bad.json: slot 3 has no width
(exit code 1)
```

The values are the form after the change. The implementer replaces them with the values of a real run.

## Failure Modes

| Failure                                  | Behavior                                                                                                 | Recovery                                               |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Claude command not installed             | `ClaudeMissingError`, exit 1, no result file                                                             | Install Claude Code and log in                         |
| Model call longer than `timeoutMs`       | `SIGTERM`, then `SIGKILL`; the sample is invalid                                                         | Next sample runs; fewer than 3 valid gives `no-result` |
| Answer with no valid JSON                | One retry, then invalid                                                                                  | As above                                               |
| Model not logged in (non-zero exit)      | The sample is invalid; the stderr tail is in the result `s.errors`                                       | Log in and run again                                   |
| PNG that fast-png cannot read            | `InputError` `<file>: not a PNG file`, exit 1                                                            | Replace the file                                       |
| Two runs at the same time on one `--out` | The second write replaces the first; each run writes `result.json` through a temporary file and a rename | Use one `--out` for each run                           |
| No valid pairwise answer in `health`     | `ModelError`, exit 1, no health.json                                                                     | Log in and run again                                   |

Each command is idempotent: it writes only its `--out` folder, and the same input gives the same Part H files. Part S results differ by the model noise, which the result reports.

## Package Impact

| Package                         | Published | Bump  | Why                                                                            |
| ------------------------------- | --------- | ----- | ------------------------------------------------------------------------------ |
| `@thrashplay/wishem-art-judge`  | private   | minor | New package with `measure`, `judge`, `anchors`, `health`, `compare`            |
| `@thrashplay/wishem-docs-check` | private   | patch | Development dependency on the new package; the tools list of the launcher test |

Changesets (`~/.claude/rules/changesets.md`): `2003-01` new package (Task 1); `2003-02` docs-check (Task 1); `2003-03` the `measure` command (Task 4); `2003-04` the `judge` command (Task 5); `2003-05` the anchor ladder and the rating (Task 6); `2003-06` the `health` and `compare` commands (Task 7).

## The test guide

The expected results are the results after the change. Run from the root of the worktree, in one shell:

```
AJ=$(mktemp -d); PKG=nodejs/wishem/art-judge; FAKE=$PWD/$PKG/fake/fake-claude.mjs
J="node $PKG/bin/wishem-art-judge.js"; IN="--manifest $PKG/fixtures/asset-slots.json --brief $PKG/fixtures/brief.json"
```

1. `pnpm --filter @thrashplay/wishem-art-judge build` → exit 0.
2. `$J anchors $IN --out $AJ/ladder` → `$AJ/ladder/level-0` to `level-4`, each with 10 PNG files.
3. `$J measure --set $AJ/ladder/level-0 $IN --out $AJ/m0` → `floors pass`. `$J measure --set $AJ/ladder/level-4 $IN --out $AJ/m4` → `floors fail`, with `palette` and `grid`.
4. `$J measure --set $AJ/ladder/level-0 $IN --out $AJ/m0b && cmp $AJ/m0/result.json $AJ/m0b/result.json && cmp $AJ/m0/sheet.png $AJ/m0b/sheet.png` → exit 0.
5. Hand edit: `cp -r $AJ/ladder/level-0 $AJ/edit && cp $AJ/edit/lives-icon.png $AJ/edit/player-ship.png && $J measure --set $AJ/edit $IN --out $AJ/m0c` → `floors fail (size: 1 slot)`. In `$AJ/m0c/result.json`, `player-ship` has the size 8 x 8 and the expected 16 x 16. Each other slot is equal to the slot of `$AJ/m0/result.json`.
6. Open `$AJ/m0/sheet.png` → 9 sprite cells on the star field, with sharp pixels.
7. `WISHEM_ART_JUDGE_CLAUDE=$FAKE $J judge --set $AJ/ladder/level-0 $IN --samples 3 --out $AJ/j1` → exit 0. `result.json` has `s.sprites` with a `mean` and an `sd` for each criterion, a `totals.s`, and a `totals.rating` of at least 1750.
8. `FAKE_CLAUDE_STATE=$AJ/state.json WISHEM_ART_JUDGE_CLAUDE=$FAKE $J health --repeats 3 --samples 3 --levels 0,1,3 --out $AJ/health` → `health.json` with `rankStability` of at least 0.8, `hSpread` 0, a `minDiff` more than 0, and a `ratingMinDiff` more than 0.
9. `FAKE_CLAUDE_SEED=2 WISHEM_ART_JUDGE_CLAUDE=$FAKE $J judge --set $AJ/ladder/level-0 $IN --samples 3 --out $AJ/j2 && $J compare $AJ/j1/result.json $AJ/j2/result.json --health $AJ/health/health.json` → the line `H total: no change (+0.00)`, and a line `S total:` with `no change` when the change is below `minDiff` (the fake with seed 2 gives `up (+1.5, noise 1.0)`).
10. `PATH=$(dirname $(command -v node)):/usr/bin:/bin $J judge --set $AJ/ladder/level-0 $IN --out $AJ/none` (no `claude` on the path) → exit 1, the install message, and no `$AJ/none/result.json`.
11. Real model: `$J judge --set $AJ/ladder/level-0 $IN --samples 3 --no-pairwise --out $AJ/real` → exit 0. Each criterion has a `mean` and an `sd`, and `s.errors` is empty. A score needs 3 valid samples, so `--samples 2` gives `no-result`. Record the time and the `judgeVersion`. Result of Task 8 (2026-12-11, `claude-sonnet-5-5`): 1 min 46 s, `floors pass · H 73.33 · S 38.00 · judge h2-85a7984bfbdc`, each criterion with a `mean` and an `sd`, `s.errors` empty.
12. Placeholder art of #2002 (Task 8): `$J measure --set <assets folder of the fresh copy> --manifest <asset-slots.json of the fresh copy> --brief $PKG/fixtures/brief.json --out $AJ/placeholder` → `floors fail`, with the palette floor failed for each slot whose flat colour is not in the brief palette. Task 8 ran it with the fresh copy `AJ/copy` (made with `pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy $AJ/copy`): `$J measure --set $AJ/copy/product/model/assets --manifest $AJ/copy/asset-slots.json --brief $PKG/fixtures/brief.json --out $AJ/placeholder` → `floors fail (palette: 10 slots) · H 69.04 · judge h2-85a7984bfbdc`, exit 0. Each slot has `palette.share` 0 and `offPalette` 1.

Steps 2 to 5, 7, 9, and 10 are also automated tests in `src/cli.test.ts`, and step 8 is an automated test in `src/cli.health.test.ts` with `--repeats 2 --samples 3 --levels 0,1,3`. Each uses real processes of the built command and of the fake. The expected times (one fake process takes about 100 ms): steps 2 to 5 about 3 s, test timeout 15 s; step 7 about 6 s, timeout 30 s; step 9 about 12 s, timeout 45 s; step 10 about 1 s, timeout 10 s; step 8 (the short form) about 57 s, timeout 360 s. Each wait for a child process has a limit of 80 % of its test timeout, and the test kills the process group of each child at the end. Steps 11 and 12 need a logged-in Claude command and #2002, so they are not in CI.

## Other work and open bugs

- No open `Bug` issue touches these files.
- #2002 makes the manifest and the placeholder art. Task 8 is blocked by #2002. When #2002 writes a manifest shape that differs from D2, Task 8 stops with a question to the lead agent.
- #2004 records the designer actions; it does not use the judge.

## Risks / Trade-offs

- [The model ID of the pack is not available to the login] → Task 5 checks it with one real call; `health` finds a bad model at once.
- [The fake Claude makes the tests pass for a judge that the real model makes noisy] → the health check measures the real noise (step 11, and the trial runs `health` before it scores).
- [The blend rule flags a palette-free gradient that is on purpose] → `permit.blend` for such slots.
- [The generated anchors are not good art] → the anchors fix a scale of known damage, not taste. The owner can replace level 0 later; that is a new judge version.
- [A two-colour sprite (for example `player-shot`) gives a weak light and outline measure] → `flat` counts as a match, and the set spread uses five measures only.
