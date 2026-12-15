# Spec Delta

## Purpose

Defines the image checks of Wishem: the pure check functions and the stage types that check a picture, or a set of named pictures, against an objective rule.

## ADDED Requirements

### Requirement: A check gives a verdict with its measures

Each check function SHALL take decoded RGBA pictures (8 bits for each channel) and its settings, and SHALL give `{ pass, reason, measures }`. `measures` SHALL hold each number that the check measured. `reason` SHALL be one sentence that names the failed rule and the measured value, and SHALL be empty on a pass. A check function SHALL use no Node.js API and no random value. A Node.js process SHALL get the check functions from `loadChecks()` of `@thrashplay/wishem-image-pipeline/node`, from the same file that the stage scripts import.

#### Scenario: The same functions in a stage and in Node.js

- **WHEN** a test runs `palette` through `loadChecks()` and through a run of the stage `Palette check` on the same picture
- **THEN** both give the same `pass` and the same `measures`

#### Scenario: A failed size

- **WHEN** `size` checks a picture of 48 by 48 pixels with the width 64 and the height 64
- **THEN** the verdict has `pass` `false`, the reason `The picture is 48 x 48 pixels, not 64 x 64.`, and the measures `width` 48 and `height` 48

### Requirement: The picture checks

The checks SHALL be:

- `size`: the picture has exactly the width and the height.
- `alpha`: each pixel has the alpha 0 or 255. With `opaque` `true`, each pixel has the alpha 255. With `opaque` `false`, each of the four corner pixels has the alpha 0.
- `palette`: the opaque pixels have at most `colours` different RGB colours (default 24).
- `margin`: each pixel in the frame of `margin` pixels at each edge (default 1) has the alpha 0, and the opaque pixels are `min` to `max` percent of all pixels (defaults 25 and 90).
- `body`: the largest group of opaque pixels that touch at an edge or a corner holds at least `share` percent of the opaque pixels (default 80). A picture with no opaque pixel fails.

#### Scenario: A half-transparent pixel

- **WHEN** `alpha` checks a picture with one pixel of the alpha 128
- **THEN** the verdict fails with the reason `1 pixel is not fully transparent or fully opaque.`

#### Scenario: Too many colours

- **WHEN** `palette` checks a picture with 30 opaque colours and `colours` 24
- **THEN** the verdict fails, and `measures.colours` is 30

#### Scenario: A pixel in the margin

- **WHEN** `margin` checks a picture of 20 by 20 pixels with one opaque pixel at the top edge and a fill of 50 percent
- **THEN** the verdict fails with a reason that names the margin

#### Scenario: Two bodies

- **WHEN** `body` checks a picture with two groups of 60 and 40 opaque pixels that do not touch
- **THEN** the verdict fails, and `measures.share` is 60

#### Scenario: A diagonal touch

- **WHEN** two groups of opaque pixels touch only at a corner
- **THEN** `body` counts them as one group

### Requirement: The set checks

The set checks SHALL take named pictures in order:

- `setPalette`: the opaque pixels of all pictures together have at most `colours` different RGB colours (default 24). `measures` SHALL give the count for the set and for each name.
- `pair`: exactly two pictures; they have the same size, their sets of opaque RGB colours are equal, and at least `differ` percent of their pixels differ in RGBA (default 8).
- `series`: exactly three pictures of the same size, in order. Each opaque pixel of the second picture is an opaque pixel of the first with the same RGBA, and each opaque pixel of the third is the same of the second. The second keeps `keep2Min` to `keep2Max` percent of the opaque pixels of the first (defaults 65 and 85). The third keeps `keep3Min` to `keep3Max` percent of them (defaults 30 and 50).

#### Scenario: A pair with too few changes

- **WHEN** `pair` checks two pictures of 64 by 64 pixels that differ in 200 pixels
- **THEN** the verdict fails, and `measures.differ` is 4.88

#### Scenario: A series with a new pixel

- **WHEN** the third picture of `series` has one opaque pixel that is transparent in the second
- **THEN** the verdict fails with a reason that names the third picture

#### Scenario: A good series

- **WHEN** the second picture keeps 75 percent and the third keeps 40 percent of the opaque pixels of the first, and each pixel is a pixel of the picture before it
- **THEN** the verdict passes

### Requirement: The picture check stage types

Wishem SHALL give the stage types `Size check` (`size`), `Alpha check` (`alpha`), `Palette check` (`palette`), `Margin check` (`margin`), and `Body check` (`body`), with fixed IDs, in `builtInDefinitions`. Each type SHALL have one setting for each setting of its check, SHALL work on each picture alone (`each`), SHALL declare no secret, and SHALL have the label of its action `Check`. A run SHALL give each picture that passes as an output picture with the note `check` `pass`, and SHALL drop each other picture with the reason of its verdict. It SHALL write the state field `result` with `<passed> of <count> pictures pass.` A picture that is not a PNG file SHALL be dropped with `The picture is not a PNG file.`

#### Scenario: A filter

- **WHEN** a `Generate` stage gives four pictures, and the next stage is a `Size check` of 64 by 64 pixels, and one picture has that size
- **THEN** the output of the check holds that one picture, the three others are dropped with their reasons, and `result` is `1 of 4 pictures pass.`

#### Scenario: An automatic run

- **WHEN** the designer changes `colours` of a `Palette check` from 24 to 16
- **THEN** the reconciler runs the stage with no action of a person

#### Scenario: No size

- **WHEN** a `Size check` has no width
- **THEN** the run fails with `The size check needs a width and a height.`

### Requirement: The set check stage types

Wishem SHALL give the stage types `Set palette check` (`setPalette`), `Pair check` (`pair`), and `Series check` (`series`), with fixed IDs, in `builtInDefinitions`. Each type SHALL have the reference setting `set` and one setting for each setting of its check, and SHALL declare no secret. A run SHALL read the pictures of `set` in its order, with the name of each item. It SHALL give its input as its output, with no change. It SHALL write `result`: `pass` or `fail: <reason>`. On a fail it SHALL write the reason in `problem`. A `set` with a wrong number of items SHALL fail the run with `The <type> needs <n> pictures in set.`

#### Scenario: The set of the slots

- **WHEN** the reference setting `set` of a `Set palette check` follows the pipelines of 13 image assets, and the set has 30 colours with `colours` 24
- **THEN** `result` is `fail: The set has 30 colours, more than 24.`, and the output is the input of the stage

#### Scenario: A follow

- **WHEN** a pipeline that `set` follows gets a new result
- **THEN** the set check is out of date and runs again with no action of a person

#### Scenario: A pair with one picture

- **WHEN** `set` of a `Pair check` holds one item
- **THEN** the run fails with `The Pair check needs 2 pictures in set.`
