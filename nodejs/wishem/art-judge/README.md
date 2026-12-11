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
floors pass · H 89.99 · judge h1-85a7984bfbdc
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

`--samples` replaces the number of samples of the judge pack. `--seed` (default 1) sets the order of the sprite requests. Use `--no-pairwise`: the rating against the anchor ladder is not available yet, and a run without this option ends with exit code 2.

The model runs through the Claude command (`claude -p`) with the model ID of `judge/judge.json` and the `Read` tool only. The repository holds no API key. Install Claude Code and log in with `claude` before the first run. When the command is not on the path, the `judge` command writes no result and ends with exit code 1.

The environment variable `WISHEM_ART_JUDGE_CLAUDE` replaces the command `claude` with one program path. A sample that has no valid answer after one retry is invalid, and a score with fewer than 3 valid samples is `no-result`. A model run that fails (a timeout, a non-zero exit) is an invalid sample, and its message is in `s.errors`.

### The fake

`fake/fake-claude.mjs` is a program with the arguments of `claude -p`. It scores an image by its palette distance, blends, lone pixels, and light, so a damaged image scores lower. It needs a built package. The tests use it as `WISHEM_ART_JUDGE_CLAUDE`. These variables set it:

- `FAKE_CLAUDE_SEED` (default 1) seeds the noise of the scores.
- `FAKE_CLAUDE_STATE` is a file where it keeps the call count, and the arguments, folder, and files of each call.
- `FAKE_CLAUDE_MODE` is `garbage` (the answer is `not json`), `fail` (exit code 3), or `echo`.

```
$ WISHEM_ART_JUDGE_CLAUDE=nodejs/wishem/art-judge/fake/fake-claude.mjs node nodejs/wishem/art-judge/bin/wishem-art-judge.js judge --set /tmp/aj/set --manifest nodejs/wishem/art-judge/fixtures/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --samples 3 --no-pairwise --out /tmp/aj/out
floors pass · H 87.50 · S 95.00 · judge h1-85a7984bfbdc
wrote /tmp/aj/out/result.json and /tmp/aj/out/sheet.png
```

`result.json` holds `s.sprites` and `s.set` (for each criterion a `mean` and an `sd`, and a `total` from 0 to 100 and the count `valid`), `s.seed`, and `s.errors`. `totals.s` is the mean of the totals that have a result.
