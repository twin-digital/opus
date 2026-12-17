# wishem/image-pipeline/judge-stages Specification

## Purpose

Defines the judge of Wishem: the stage types `Judge` and `Set judge`, the call of a judge through the model service of the task, the samples and the score, the notes, and the leak check of the notes.

## Requirements

### Requirement: A judge calls the model service of the task

The judge stage types SHALL declare `model: true` and no secret. The judge SHALL ask through `context.model.ask` (`wishem/update/task-model`). The `system` text of a judge ask SHALL be `judgeSystemText(CRITERIA_MARKER)` or `setJudgeSystemText(CRITERIA_MARKER)`, and of a leak check ask `checkSystemText(CRITERIA_MARKER)`, with no other text. The judge SHALL NOT get the criteria: the host of the model service puts them in place of the marker. Each picture SHALL go in the ask as the PNG bytes of the picture, scaled up with nearest-neighbour by the largest whole factor from 1 to 16 at which its longest side is at most 512 pixels. The text of the ask of one picture SHALL give the slot name of the picture (the note `name` of the input picture, else `Picture <n>`) and its size in pixels before the scale (`Slot: <name>. Size: <width> x <height> pixels.`). The text of the ask of a set SHALL give the file name and the slot name of each picture. The final check at submit SHALL use the same asks. The judge SHALL count the tokens of each ask as the `tokens` of the answer. The repository SHALL hold no criteria other than fake criteria of the tests.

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

### Requirement: The leak check of a bundle

Before a bundle of notes goes into the output, the judge SHALL check it. The fixed rules SHALL refuse a bundle with more notes than the limit, a note of more than 500 characters, or a note that holds a word of the feature list as a whole word, in any case: `stage`, `stages`, `pipeline`, `pipelines`, `reference`, `references`, `refine`, `wish`, `wishes`, `Wishem`, `workbench`, `prompt`, `generate`, `asset`, `assets`. Then one ask of `checkModel` SHALL get the criteria (through the marker) and the notes, and SHALL answer `{"leak": <true or false>, "reason": <text>}`. It SHALL refuse a bundle that quotes or restates the criteria, or names a part of the criteria that the notes do not need to describe the picture. The check SHALL NOT change a note. On a refusal, the judge SHALL make one new sample and use its notes, at most 2 times. After the third refused bundle, the bundle SHALL have the score, no notes, and the note `notes` `The notes were held back.` `refused` SHALL count the refused bundles. An answer of the check that is not of the form SHALL count as a refusal.

#### Scenario: A feature word

- **WHEN** the notes of the nearest sample hold `Use a reference with more contrast.`
- **THEN** the fixed rules refuse the bundle, no check ask is made for it, the judge makes one new sample, and `refused` is 1

#### Scenario: A restated criterion

- **WHEN** the fake check model answers `{"leak": true, "reason": "restates the criteria"}` three times
- **THEN** the picture has its score, `notes` `The notes were held back.`, and `refused` 3

### Requirement: The judge version

The note `judge` SHALL be `j2/<model>/<checkModel>/<samples>/<criteria mark>`. The criteria mark SHALL be `criteriaMark` of the model service: the first 12 hexadecimal digits of the FNV-1a hash of 64 bits of the criteria. A change of the code of the judge that changes its scores SHALL raise `j2`.

#### Scenario: Other criteria

- **WHEN** the criteria file of the host changes, and the workbench starts again
- **THEN** the next run gives a different `judge` note, and the note holds no part of the criteria
- **AND** a press of Judge with the same settings judges each input picture again, and each held picture in `output` gets the new `judge` note and the new `criteria` note (`wishem/image-pipeline/stage-contract`)

### Requirement: The judge in a Node.js process

`loadJudge()` of `@thrashplay/wishem-image-pipeline/node` SHALL give `judgePictures` and `judgeSet` of the same file that the stage scripts use. The caller SHALL give a model call (the `ask` of `createModelHost`, `wishem/update/task-model`), the criteria mark, the settings, and a PNG encoder (`encode`). `image-pipeline/node` SHALL also export `CRITERIA_MARKER`, the three system texts, and `judgeFixedTexts()` (the three texts in the marker form). The result SHALL be the same as the notes of the stages, and SHALL also give each raw bundle that the leak check refused.

#### Scenario: The same result

- **WHEN** a test judges one picture with the fake model command through `loadJudge()` and through a `Judge` stage, with the same answers
- **THEN** both give the same score, notes, and judge version
