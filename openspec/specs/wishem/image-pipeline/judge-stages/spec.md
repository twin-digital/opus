# wishem/image-pipeline/judge-stages Specification

## Purpose

Defines the judge of Wishem: the stage types `Judge` and `Set judge`, the call of a judge through the model service of the task, the samples and the score, and the notes.

## Requirements

### Requirement: A judge calls the model service of the task

The judge stage types SHALL declare `model: true` and no secret. The judge SHALL ask through `context.model.ask` (`wishem/update/task-model`). The `system` text of a judge ask SHALL be `judgeSystemText(CRITERIA_MARKER)` or `setJudgeSystemText(CRITERIA_MARKER)` with no other text. The judge SHALL NOT get the criteria: the host of the model service puts them in place of the marker. The model host SHALL replace each run of 5 words of the criteria in a model answer with `[removed]`, one JSON string at a time, so that the answer stays valid JSON. Each picture SHALL go in the ask as the PNG bytes of the picture, scaled up with nearest-neighbour by the largest whole factor from 1 to 16 at which its longest side is at most 512 pixels. The text of the ask of one picture SHALL give the slot name of the picture (the note `name` of the input picture, else `Picture <n>`) and its size in pixels before the scale (`Slot: <name>. Size: <width> x <height> pixels.`). The text of the ask of a set SHALL give the file name and the slot name of each picture. The final check at submit SHALL use the same asks. The judge SHALL count the tokens of each ask as the `tokens` of the answer. The repository SHALL hold no criteria other than fake criteria of the tests.

#### Scenario: One ask

- **WHEN** a `Judge` stage judges one picture with `samples` 1, and the fake model command answers with `usage` 1200 input tokens and 80 output tokens
- **THEN** the fake logs one ask with one image and the system text with the fake criteria in place of the marker, and the picture has the note `tokens` 1280 plus the tokens of the leak check

#### Scenario: No automatic run

- **WHEN** the input of a `Judge` stage changes
- **THEN** the stage is out of date, and no run starts until a person presses `Judge` or the agent runs it after the person approved

### Requirement: A judge score is the mean of its samples

A sample SHALL be one ask that sees the criteria, the picture or pictures, and the fixed answer form `{"score": <0 to 100>, "notes": [<text>]}`. An answer that is not of this form SHALL be tried one more time, and then SHALL be an invalid sample. The score SHALL be the mean of the scores of the valid samples, with one decimal, and the spread SHALL be their population standard deviation. With fewer than `samples` valid samples, the picture SHALL have no score and SHALL hold the problem `<valid> of <samples> samples are valid.` The notes SHALL be the notes of the valid sample whose score is nearest to the mean (the first one of equal samples). `samples` SHALL be a whole number from 1 to 5, default 3.

#### Scenario: Three samples

- **WHEN** the three samples of a picture score 60, 70, and 80
- **THEN** the picture has `score` 70, `spread` 8.2, and the notes of the second sample

#### Scenario: A bad answer

- **WHEN** one sample answers `not json` two times, and the two other samples are valid
- **THEN** the picture has no score and the note `problem` `2 of 3 samples are valid.`

### Requirement: The stage type Judge

Wishem SHALL give the stage type `Judge` with a fixed ID in `builtInDefinitions`, with the settings `samples`, `model` (default `claude-opus-5-5`), and `checkModel` (default `claude-haiku-5-5`), `each: true`, `model: true`, and the label of its action `Judge`. A run SHALL give each input picture as an output picture (by its hash) with the notes `score`, `spread`, `notes` (the notes joined with `|`), `tokens`, `refused`, and `judge`. A note SHALL talk about the picture only. A picture SHALL have at most 3 notes. The judge SHALL see one picture in each ask, and no other picture of the project. `Judge` and `Set judge` SHALL have a time limit of 3600 seconds, and each ask a limit of 120 seconds. A stop or the end of the time limit SHALL keep the pictures that are judged so far (`partial`).

#### Scenario: Four pictures

- **WHEN** the input of a `Judge` stage holds four pictures, and a person presses `Judge`
- **THEN** the output holds the four pictures, each with its own score, and the fake model command got 12 judge asks with one image each

#### Scenario: The time limit of a judge

- **WHEN** the clock of the task passes 3600 seconds after the second of four pictures
- **THEN** the output holds the two judged pictures with their notes, and the run ends as partial

### Requirement: The stage type Set judge

Wishem SHALL give the stage type `Set judge` with a fixed ID in `builtInDefinitions`, with the reference setting `set`, the settings of `Judge`, `model: true`, and the label of its action `Judge`. The set SHALL be the named items of `set` in their order, or, when `set` is empty, the input pictures with the names `1` to `n`. Each ask SHALL get each picture of the set, and its text SHALL give the name of each picture file (`a.png: <name>`). A bundle SHALL have at most 5 notes, and a note can name a picture. The output SHALL be one new picture: the contact sheet of the set (each picture in a cell of the size of the largest picture, 5 cells in a row, a gap of 2 transparent pixels), with the notes of `Judge`.

#### Scenario: The slots as a set

- **WHEN** `set` follows the pipelines of 13 image assets, and a person presses `Judge`
- **THEN** each of the 3 asks holds 13 images and their names, and the output is one sheet with the notes `score` and `notes`

#### Scenario: A new picture of a slot

- **WHEN** a followed pipeline gets a new result
- **THEN** the `Set judge` is out of date and waits for a press of `Judge`

### Requirement: The notes of a judge

The notes of a judge result SHALL be the notes of the sample that has the score nearest to the mean. The judge SHALL cut a note to 500 characters and SHALL leave out an empty note. The judge SHALL NOT hold back a note, SHALL NOT drop another note, SHALL NOT limit the count of notes, SHALL NOT change a word of a note, and SHALL NOT make a check ask. `refused` SHALL be 0 and `rawRefused` SHALL be empty. The image trial scrubs the notes of its judges (`wishem/asset-trial/image-trial-submit`).

#### Scenario: A note with ordinary words

- **WHEN** the notes of the nearest sample hold `Use a reference with more asset contrast.`
- **THEN** the picture has the same note after one ask, and `refused` is 0

#### Scenario: Many notes

- **WHEN** the nearest sample has 6 notes
- **THEN** the picture has the 6 notes

### Requirement: The judge version

The note `judge` SHALL be `j3/<model>/<checkModel>/<samples>/<criteria mark>`. The setting `checkModel` is part of the note and has no other use. The criteria mark SHALL be `criteriaMark` of the model service: the first 12 hexadecimal digits of the FNV-1a hash of 64 bits of the criteria. A change of the code of the judge that changes its scores SHALL raise `j3`.

#### Scenario: Other criteria

- **WHEN** the criteria file of the host changes, and the workbench starts again
- **THEN** the next run gives a different `judge` note, and the note holds no part of the criteria
- **AND** a press of Judge with the same settings judges each input picture again, and each held picture in `output` gets the new `judge` note and the new `criteria` note (`wishem/image-pipeline/stage-contract`)

### Requirement: The judge in a Node.js process

`loadJudge()` of `@thrashplay/wishem-image-pipeline/node` SHALL give `judgePictures`, `judgeSet`, `judgeAnimation`, and `judgeScreenshot` of the same file that the stage scripts use. The caller SHALL give a model call (the `ask` of `createModelHost`, `wishem/update/task-model`), the criteria mark, the settings, and a PNG encoder (`encode`). `image-pipeline/node` SHALL also export `CRITERIA_MARKER`, the four system texts (the picture judge, the set judge, the animation judge, and the screenshot judge), and `judgeFixedTexts()` (the four texts in the marker form, in that order). The result SHALL be the same as the notes of the stages.

#### Scenario: The same result

- **WHEN** a test judges one picture with the fake model command through `loadJudge()` and through a `Judge` stage, with the same answers
- **THEN** both give the same score, notes, and judge version

#### Scenario: Four fixed texts

- **WHEN** a test calls `judgeFixedTexts()`
- **THEN** it gives four texts in the order picture, set, animation, screenshot, each with the place of the criteria

#### Scenario: A fixed text that is not of the judge

- **WHEN** a call to the model host has a system text with the place of the criteria, and the text is not one of the four fixed texts
- **THEN** the model host refuses the call
