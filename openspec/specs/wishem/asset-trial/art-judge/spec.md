# wishem/asset-trial/art-judge Specification

## Purpose

The art judge scores a set of PNG art files against a design brief, for the asset designer trial. The same input gives the same fixed measures, and the rubric scores report their spread.

## Requirements

### Requirement: The judge reads a set, a manifest, and a brief

The command SHALL read a set folder with one PNG file `<slot name>.png` for each slot, the slot manifest (each slot with its name, width, height, and description), and the brief (palette, pixel scale, outline rule, light direction, mood, words for each slot, the background slot). An input that is not valid SHALL stop the command with exit code 1 and a message that names the file and the fault.

#### Scenario: A brief with no palette

- **WHEN** the brief has an empty `palette`
- **THEN** the command writes no result, prints `brief.json: palette has no colour`, and ends with exit code 1

#### Scenario: A slot with no file

- **WHEN** the set folder has no file for the slot `enemy-b`
- **THEN** the result marks `enemy-b` as `missing`, its size floor fails, and the command measures the other slots

#### Scenario: A file that is not a slot

- **WHEN** the set folder has a file `extra.png` that no slot names
- **THEN** the result lists `extra.png` in `ignored`, and no measure reads it

### Requirement: The palette floor

For each image, Part H SHALL give the share of opaque pixels whose colour is a colour of the brief palette, and the number of distinct opaque colours that are not in the palette. The palette floor SHALL pass when the share is at least the floor value of the judge pack.

#### Scenario: All colours in the palette

- **WHEN** each opaque pixel of an image has a palette colour
- **THEN** the share is 1, the count of other colours is 0, and the palette floor passes

#### Scenario: One colour out of the palette

- **WHEN** 10 % of the opaque pixels of an image have one colour that is not in the palette
- **THEN** the share is 0.9, the count of other colours is 1, and the palette floor fails

### Requirement: The pixel grid floor

For each image, Part H SHALL count the half-transparent pixels (alpha not 0 and not 255) and the blended pixels (a colour that is not in the palette and lies between the colours of two 4-neighbours). The pixel grid floor SHALL pass when both counts are 0. A slot that the brief permits for half-transparency or blends SHALL pass for that count.

#### Scenario: A hard-edged sprite

- **WHEN** an image has only alpha 0 and alpha 255, and no blended pixel
- **THEN** both counts are 0 and the pixel grid floor passes

#### Scenario: An anti-aliased edge

- **WHEN** an image has an edge with alpha 128 pixels
- **THEN** the count of half-transparent pixels is more than 0 and the pixel grid floor fails

#### Scenario: A permitted slot

- **WHEN** the brief permits half-transparency for the slot `explosion` and its image has alpha 128 pixels
- **THEN** the pixel grid floor of `explosion` passes

### Requirement: The size floor

For each slot, Part H SHALL compare the width and height of the image with the slot of the manifest. The size floor SHALL pass only when both are equal.

#### Scenario: A wrong size

- **WHEN** the slot `player-ship` is 16 by 16 and its image is 16 by 8
- **THEN** the size floor of `player-ship` fails and the result gives both sizes

### Requirement: The scale measure

For each image, Part H SHALL find the native pixel scale: the largest block size from 1 to 8 on which the image is constant, aligned at the top-left corner. An image with one opaque colour, or with a width or height below 4 times a block size, SHALL NOT count for that block size when it is more than the brief pixel scale. The set measure SHALL give the share of images whose scale equals the pixel scale of the brief.

#### Scenario: One image upscaled

- **WHEN** the brief pixel scale is 1 and one of 9 images is an image of 8 by 8 resized to 16 by 16 with nearest neighbour
- **THEN** that image has the scale 2, and the set share is 8 of 9

### Requirement: The outline measure

For each sprite, Part H SHALL give the outline coverage (the share of boundary pixels that are dark or have the declared outline colour) and the most frequent boundary colour. The outline SHALL match the brief when it is present for a brief that needs it, or absent for a brief that forbids it. The set measure SHALL give the share of sprites with the same most frequent boundary colour.

#### Scenario: An outline is required and present

- **WHEN** the brief needs an outline and a sprite has a one-pixel outline of one dark palette colour
- **THEN** the coverage is 1 and the outline of the sprite matches the brief

#### Scenario: Two outline colours in the set

- **WHEN** 6 sprites have the outline colour `#1a1c2c` and 2 sprites have `#333c57`
- **THEN** the set share of the same outline colour is 0.75

### Requirement: The contrast measure

For each sprite, Part H SHALL give the value contrast: the difference of the mean OKLab lightness of its opaque pixels and of the background image. The sub-score SHALL pass when the contrast is at least the threshold of the judge pack.

#### Scenario: A dark sprite on a dark field

- **WHEN** a sprite and the background have the same mean lightness
- **THEN** the contrast is 0 and its sub-score fails

### Requirement: The silhouette measure

For each sprite, Part H SHALL give the fill share of its bounding box, the number of holes (transparent areas that do not reach the canvas edge), the number of isolated opaque pixels, and the share of opaque pixels in the largest connected part. The silhouette SHALL read as one shape when the largest part holds at least the threshold share and no pixel is isolated.

#### Scenario: Two separate shapes

- **WHEN** a sprite has two shapes of equal area that do not touch
- **THEN** the largest part holds 0.5 of the opaque pixels and the silhouette does not read as one shape

### Requirement: The light measure

For each sprite, Part H SHALL give the angle of the vector from the centre of its silhouette to its lightness-weighted centre. The light SHALL match when the angle is within 60 degrees of the brief light direction. A vector shorter than 0.25 pixel SHALL give the result `flat`, with no match and no fault.

#### Scenario: Highlights on the wrong side

- **WHEN** the brief light is `top-left` and the highlights of a sprite are on the bottom-right
- **THEN** the light of the sprite does not match

### Requirement: The set spread

Part H SHALL give, for each numeric sprite measure, the spread across the sprites of the set: the mean absolute deviation from the median, divided by the median (with median 0: the mean absolute deviation). A consistent set SHALL have a small spread.

#### Scenario: A set with one odd sprite

- **WHEN** one sprite of 8 has 3 times the colour count of the others
- **THEN** the spread of the colour count is more than the spread of the same set without that sprite

### Requirement: Part H is deterministic

Part H SHALL give the same result bytes for the same set, manifest, brief, and judge pack, on each run.

#### Scenario: Two runs

- **WHEN** the `measure` command runs two times on the same input
- **THEN** the two `result.json` files are equal byte for byte, and the two contact sheets are equal byte for byte

### Requirement: The result file and the judge version

Each run SHALL write `result.json` with each measure, each floor pass or fail, each rubric score with its spread when Part S ran, the totals, and the judge version. The judge version SHALL change when the Part H version, the judge pack, the rubric text, or the model ID changes.

#### Scenario: A change of the model ID

- **WHEN** the model ID of the judge pack changes
- **THEN** the judge version of the next result is different

#### Scenario: A floor fails

- **WHEN** one floor of one slot fails
- **THEN** `floors.pass` of the set is `false`, and the slot names the failed floor

### Requirement: The contact sheet

Each run SHALL write `sheet.png`: each slot image, upscaled with nearest neighbour by a whole number, on a cell filled with the background image, in the order of the manifest.

#### Scenario: The sheet of a set

- **WHEN** the `measure` command runs on a set of 10 slots
- **THEN** `sheet.png` holds 9 sprite cells on the background, and no pixel of a sprite cell is a blend of two source pixels

### Requirement: The rubric scores

The `judge` command SHALL ask the model to score each sprite and the set against the rubric file, criterion by criterion, from 0 to 4. Each score SHALL be the mean of a number of samples from the judge pack, with the standard deviation. Each sample SHALL be a new model session that sees only the rubric, the brief words, and the images, with blind names.

#### Scenario: Five samples

- **WHEN** the judge pack has 5 samples and the model gives the scores 2, 3, 3, 3, 4 for one criterion
- **THEN** the result gives the mean 3 and the population standard deviation 0.63 for that criterion

#### Scenario: An answer that is not a score

- **WHEN** a sample gives no valid score after one retry
- **THEN** the result counts it as invalid, and a score with fewer than 3 valid samples is `no-result`

### Requirement: The model runs through the Claude command

Part S SHALL run the model with the Claude command (`claude -p`), with the model ID of the judge pack, the `Read` tool only, and a new temporary folder that holds only the images of the request. The repository SHALL hold no API key. When the command is not installed, the `judge` command SHALL end with exit code 1 and a message that says how to install it.

#### Scenario: No Claude command

- **WHEN** the Claude command is not on the path
- **THEN** the `judge` command writes no result and ends with exit code 1

### Requirement: The comparison against the anchor ladder

The judge SHALL compare the set side by side with each anchor set of a ladder of 5 levels with fixed ratings 1000, 1250, 1500, 1750, and 2000. It SHALL ask each pair two times with the positions exchanged. Two different answers SHALL count as a tie. The result SHALL give the rating of the set on the ladder scale.

#### Scenario: A set equal to the top anchor

- **WHEN** the set is the top anchor set and the model always picks the less damaged set
- **THEN** the rating of the set is at least 1750

### Requirement: The anchor ladder is generated

The `anchors` command SHALL generate the ladder from the brief and the manifest: a good set, and four levels of known damage (broken palette, noise, blur and resample, removed outline and flipped light), each level with the damage of the level before. The same brief and manifest SHALL give the same files.

#### Scenario: Two runs of anchors

- **WHEN** the `anchors` command runs two times with the same brief and manifest
- **THEN** each PNG file of the first run is equal byte for byte to the same file of the second run

#### Scenario: The floors of the ladder

- **WHEN** the `measure` command runs on each level
- **THEN** level 0 passes each floor and level 4 fails the palette floor

### Requirement: The health check

The `health` command SHALL score the generated reference sets a number of times. It SHALL report the repeat spread of the S total and of the rating for each set, the rank stability (the mean Kendall tau between each repeat order and the damage order), the Part H repeat spread (which SHALL be 0), and the smallest difference that counts for the S total and for the rating (each two times its pooled repeat standard deviation).

#### Scenario: A stable judge

- **WHEN** the model always orders the reference sets by their damage
- **THEN** the rank stability is 1, and `health.json` gives the smallest difference that counts for the S total and for the rating

### Requirement: The compare reports no change below the noise

The `compare` command SHALL read two result files and a health file. When the change of a total is smaller than the smallest difference that counts, it SHALL report `no change` for that total. It SHALL refuse two results of different judge versions.

#### Scenario: A small change

- **WHEN** the smallest difference that counts is 4.0 and the S total changes from 61.0 to 63.5
- **THEN** the command reports `S total: no change (+2.5, noise 4.0)`

#### Scenario: Two judge versions

- **WHEN** the two results have different judge versions
- **THEN** the command ends with exit code 1 and names both versions

### Requirement: The tool guide

The README of the package SHALL say how to install, measure, judge, generate anchors, run the health check, compare, and run the judge on the placeholder art of the trial game.

#### Scenario: A reader runs the guide

- **WHEN** a reader does the steps of the README from the root of the repository
- **THEN** each command gives the result that the README shows

### Requirement: The result records the pin of a trial run

The commands `measure` and `judge` SHALL take the option `--pin <folder>`, the folder of a trial pin. When the pin check passes, `result.json` SHALL hold the key `pin` with the trial, the tag, the commit, and the sha256 of `trial-pin.json`. With no `--pin`, the value of `pin` SHALL be `null`. The pin SHALL NOT change the judge version.

#### Scenario: A set with a pin that agrees

- **WHEN** `measure` runs with `--pin` on a pin folder that `trial-pin check` accepts
- **THEN** `pin.commit` of `result.json` is the commit of `trial-pin.json`, and `pin.sha256` is the sha256 of `trial-pin.json`

#### Scenario: A set with no pin

- **WHEN** `measure` runs with no `--pin`
- **THEN** `pin` of `result.json` is `null`, and the judge version is the same as with a pin

### Requirement: A pin that does not agree gives no result

When the pin check refuses the pin folder, the judge SHALL print each fault line on stderr, write no `result.json` and no `sheet.png`, start no model run, and end with exit code 1.

#### Scenario: A changed archive

- **WHEN** `judge` runs with `--pin` on a pin folder whose archive has a changed byte
- **THEN** stderr has the line with `has sha256`, the out folder has no `result.json`, and the exit code is 1
