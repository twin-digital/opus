# @thrashplay/wishem-art-judge

The art judge scores a set of PNG art files against a design brief, for the asset designer trial. The same input gives the same fixed measures (Part H). The package is private.

This section covers the inputs. The commands come in later sections.

## Inputs

The judge reads three inputs. An input with a fault stops the command with exit code 1 and a message `<file>: <fault>`, for example `brief.json: palette has no colour`.

### The set folder

One PNG file `<slot name>.png` for each slot. A slot with no file is `missing`. A file that no slot names goes to `ignored` and no measure reads it. Each PNG kind (grey, grey-alpha, RGB, palette, 8-bit, 16-bit) is read as RGBA 8-bit.

### The manifest

`asset-slots.json` lists the slots. A name is kebab-case and unique. Width and height are whole numbers from 1 to 4096.

```json
{ "slots": [{ "name": "player-ship", "width": 16, "height": 16, "description": "The ship of the player." }] }
```

The example [`fixtures/asset-slots.json`](./fixtures/asset-slots.json) holds 10 slots.

### The brief

`brief.json` holds the palette (1 to 256 colours as `#rrggbb`), `pixelScale` (1 to 8), `outline.rule` (`required` or `none`, with an optional `outline.colour`), `light` (`top-left`, `top`, `top-right`, `left`, `right`, `bottom-left`, `bottom`, or `bottom-right`), `mood`, `background` (the name of the background slot), `slots` (the words of each slot, one entry for each manifest slot), and the optional `permit.halfAlpha` and `permit.blend` (lists of slot names).

The example [`fixtures/brief.json`](./fixtures/brief.json) has a palette of 16 colours, the scale 1, the outline `required`, and the light `top-left`.

## Measure a set

The `measure` command runs Part H: the floors and the fixed measures. It needs no model. The same input gives the same files, byte for byte.

```
wishem-art-judge measure --set <dir> --manifest <file> --brief <file> --out <dir>
```

Run it from the root of the repository after `pnpm --filter @thrashplay/wishem-art-judge build`:

```
$ node nodejs/wishem/art-judge/bin/wishem-art-judge.js measure --set /tmp/aj/set --manifest nodejs/wishem/art-judge/fixtures/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --out /tmp/aj/out
floors pass · H 89.99 · judge h2-85a7984bfbdc
wrote /tmp/aj/out/result.json and /tmp/aj/out/sheet.png
```

The summary line starts with `floors pass`, or with `floors fail` and the failed floors, for example `floors fail (palette: 9 slots, grid: 9 slots)`. Then it gives the Part H total `H` (0 to 100) and the judge version.

Exit codes: 0 when the run is complete (also when a floor fails), 1 for a fault in an input, 2 for a wrong use of the command.

### The files

- `result.json` holds the judge version, the names and sha256 of the input files, the ignored files, the measures of each slot in manifest order, the set measures, the floors, and the totals. `totals.s` and `totals.rating` are `null`. It holds no time and no absolute path.
- `sheet.png` is the contact sheet: one cell of 72 by 72 pixels for each sprite in manifest order, 4 cells in a row. Each cell shows the background image, tiled from its top-left. The sprite has the largest whole factor up to 4 that fits in 64 pixels, and is centred. A pixel with alpha 0 shows the background. A missing slot gives a cell of background only.

### The judge version

The judge version is `h<Part H version>-<12 hex characters>`. The characters are the start of the sha256 of `judge/judge.json` and `judge/rubric.md`. A change of the model ID, a threshold, the rubric text, or the Part H version gives a new judge version. Compare only results with the same judge version.

## Judge a set

The `judge` command runs Part H and Part S. Part S asks a model to score each sprite and the set against `judge/rubric.md`, with 5 criteria (`fit`, `style`, `set`, `form`, `mood`) from 0 to 4. Each score is the mean of the samples of the judge pack, with the population standard deviation. A sample is a new model session that sees only the rubric, the brief, and one image with the blind name `a.png`.

```
wishem-art-judge judge --set <dir> --manifest <file> --brief <file> --out <dir> [--samples n] [--no-pairwise] [--seed n]
```

`--samples` replaces the number of samples of the judge pack. `--seed` (default 1) sets the order of the sprite requests. A run without `--no-pairwise` also rates the set against the anchor ladder (see "The anchor ladder"). `--no-pairwise` skips that part: `totals.rating` is `null` and `s.comparisons` is empty.

The model runs through the Claude command (`claude -p`) with the model ID of `judge/judge.json` and the `Read` tool only. The repository holds no API key. Install Claude Code and log in with `claude` before the first run. When the command is not on the path, the `judge` command writes no result and ends with exit code 1.

The environment variable `WISHEM_ART_JUDGE_CLAUDE` replaces the command `claude` with one program path. A sample that has no valid answer after one retry is invalid, and a score with fewer than 3 valid samples is `no-result`. A model run that fails (a timeout, a non-zero exit) is an invalid sample, and its message is in `s.errors`.

### The fake

`fake/fake-claude.mjs` is a program with the arguments of `claude -p`. It scores an image by its palette distance, blends, lone pixels, and light, so a damaged image scores lower. It needs a built package. The tests use it as `WISHEM_ART_JUDGE_CLAUDE`. These variables set it:

- `FAKE_CLAUDE_SEED` (default 1) seeds the noise of the scores.
- `FAKE_CLAUDE_STATE` is a file where it keeps the call count, and the arguments, folder, and files of each call.
- `FAKE_CLAUDE_MODE` is `garbage` (the answer is `not json`), `fail` (exit code 3), or `echo`.

```
$ WISHEM_ART_JUDGE_CLAUDE=nodejs/wishem/art-judge/fake/fake-claude.mjs node nodejs/wishem/art-judge/bin/wishem-art-judge.js judge --set /tmp/aj/set --manifest nodejs/wishem/art-judge/fixtures/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --samples 3 --no-pairwise --out /tmp/aj/out
floors pass · H 87.50 · S 95.00 · judge h2-85a7984bfbdc
wrote /tmp/aj/out/result.json and /tmp/aj/out/sheet.png
```

`result.json` holds `s.sprites` and `s.set` (for each criterion a `mean` and an `sd`, and a `total` from 0 to 100 and the count `valid`), `s.seed`, and `s.errors`. `totals.s` is the mean of the totals that have a result.

## The anchor ladder

The anchor ladder is 5 generated sets of known damage. The `anchors` command writes them from the brief and the manifest. The same brief and manifest give the same files, byte for byte.

```
wishem-art-judge anchors --manifest <file> --brief <file> --out <dir>
```

```
$ node nodejs/wishem/art-judge/bin/wishem-art-judge.js anchors --manifest nodejs/wishem/art-judge/fixtures/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --out /tmp/aj/ladder
wrote level-0 to level-4 with 10 files each in /tmp/aj/ladder
```

The command writes `level-0/` to `level-4/`, each with one PNG file for each slot. The ratings are 2000, 1750, 1500, 1250, and 1000 for the levels 0 to 4.

- Level 0 is a good set. Each sprite is a symmetric shape (a filled ellipse and 2 to 4 mirrored rectangles) in 3 shades of one palette hue, lit from the light of the brief, with a one-pixel outline in the darkest palette colour when the outline rule is `required`. The background is the darkest palette colour with single-pixel stars of the lightest. Each colour is a palette colour, so level 0 passes each floor.
- Level 1 is level 0 with the palette broken: each colour moves 0.08 in OKLab `a` and `b`.
- Level 2 is level 1 with noise: 5 % of the opaque pixels get a random colour of the image.
- Level 3 is level 2 with blur and resample: a downscale by 2 with a box mean, then an upscale by 2 bilinear, alpha included.
- Level 4 is level 3 with the outline removed (the boundary pixels become transparent) and the light flipped (the image mirrored in both axes).

The ladder is part of the judge. A change of the generator raises the Part H version, and so the judge version.

### The rating

A run of `judge` without `--no-pairwise` compares the contact sheet of the set with the contact sheet of each anchor level. For each level and each round of `pairRounds` in the judge pack, the model sees the set as `a.png` and the anchor as `b.png`, and then the anchor as `a.png` and the set as `b.png`. It answers `{"better":"a"}` or `{"better":"b"}`. Two answers for the set are a win (1). Two answers for the anchor are a loss (0). Two different answers, and an answer that is not valid, are a tie (0.5).

The rating is the value R in [600, 2400] where the sum of `score - 1 / (1 + 10^((anchor - R) / 400))` over the comparisons is 0, found by bisection to 0.01. `totals.rating` is R. `s.comparisons` has the level, the round, the two answers, and the score of each comparison. A run of the model that fails is an invalid answer, and its message is in `s.errors`.

```
$ WISHEM_ART_JUDGE_CLAUDE=nodejs/wishem/art-judge/fake/fake-claude.mjs node nodejs/wishem/art-judge/bin/wishem-art-judge.js judge --set /tmp/aj/ladder/level-0 --manifest nodejs/wishem/art-judge/fixtures/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --samples 3 --out /tmp/aj/out
floors pass · H 73.33 · S 98.00 · rating 2108 · judge h2-85a7984bfbdc
wrote /tmp/aj/out/result.json and /tmp/aj/out/sheet.png
```
