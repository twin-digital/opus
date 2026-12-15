# Spec Delta

## Purpose

Defines the judge of Wishem: how a stage calls a model, the stage types `Judge` and `Set judge`, the samples and the score, the notes, and the leak check of the notes.

## ADDED Requirements

### Requirement: A stage calls a model through the task fetch

The judge SHALL call the model service with `POST <service>/v1/messages`, the header `x-api-key` with the value of the secret `anthropic`, the header `anthropic-version` `2023-06-01`, and a JSON body. With no `service`, the service SHALL be `model` of the first enabled `Services` component of the workbench model (`wishem/image-pipeline/generate-stage`), and with no such value `https://api.anthropic.com`. Each picture SHALL go in the body as a base64 PNG, scaled up with nearest-neighbour by the largest whole factor from 1 to 16 at which its longest side is at most 512 pixels. The judge SHALL count the tokens of each call as `usage.input_tokens` plus `usage.output_tokens` of the answer. A call SHALL have a limit of 120 seconds. No error text and no record SHALL hold the key or the criteria.

#### Scenario: One call

- **WHEN** a `Judge` stage judges one picture with `samples` 1, and the fake model service answers with `usage` 1200 and 80
- **THEN** the fake logs one request with the key in `x-api-key` and one image, and the picture has the note `tokens` 1280 plus the tokens of the leak check

#### Scenario: A refused key

- **WHEN** the model service answers 401
- **THEN** the run fails with `The model service refused the key.`, and the error holds no part of the key

### Requirement: The criteria come from a secret

The judge stage types SHALL declare the secrets `anthropic` and `judge-criteria`, so each run of them costs money and starts only from an action of a person. The judge SHALL put the value of `judge-criteria` in the system text of each judge call and of each leak check call, and in no other place. The system text SHALL be `judgeSystemText`, `setJudgeSystemText`, or `checkSystemText` of that value, with no other text. In a trial run the value is the marker `{{criteria}}`, and the gateway of the run puts in the criteria (`wishem/asset-trial/trial-gateway`). The repository SHALL hold no criteria other than fake criteria of the tests.

#### Scenario: No criteria

- **WHEN** the secret store has `anthropic` and no `judge-criteria`
- **THEN** the task fails with `The secret "judge-criteria" is not in the secret store.`, and no call goes to the model service

#### Scenario: No automatic run

- **WHEN** the input of a `Judge` stage changes
- **THEN** the stage is out of date, and no run starts until a person presses `Judge` or the agent runs it after the person approved

### Requirement: A judge score is the mean of its samples

A sample SHALL be one call that sees the criteria, the picture or pictures, and the fixed answer form `{"score": <0 to 100>, "notes": [<text>]}`. An answer that is not of this form SHALL be tried one more time, and then SHALL be an invalid sample. The score SHALL be the mean of the scores of the valid samples, with one decimal, and the spread SHALL be their population standard deviation. With fewer than `samples` valid samples, the picture SHALL have no score and SHALL hold the problem `<valid> of <samples> samples are valid.` The notes SHALL be the notes of the valid sample whose score is nearest to the mean (the first one of equal samples). `samples` SHALL be a whole number from 1 to 5, default 3.

#### Scenario: Three samples

- **WHEN** the three samples of a picture score 60, 70, and 80
- **THEN** the picture has `score` 70, `spread` 8.2, and the notes of the second sample

#### Scenario: A bad answer

- **WHEN** one sample answers `not json` two times, and the two other samples are valid
- **THEN** the picture has no score and the note `problem` `2 of 3 samples are valid.`

### Requirement: The stage type Judge

Wishem SHALL give the stage type `Judge` with a fixed ID in `builtInDefinitions`, with the settings `samples`, `model`, `checkModel`, and `service`, `each: true`, and the label of its action `Judge`. A run SHALL give each input picture as an output picture (by its hash) with the notes `score`, `spread`, `notes` (the notes joined with `|`), `tokens`, `refused`, and `judge`. A note SHALL talk about the picture only. A picture SHALL have at most 3 notes. The judge SHALL see one picture in each call, and no other picture of the project. `Judge` and `Set judge` SHALL have a time limit of 3600 seconds. A stop or the end of the time limit SHALL keep the pictures that are judged so far (`partial`).

#### Scenario: Four pictures

- **WHEN** the input of a `Judge` stage holds four pictures, and a person presses `Judge`
- **THEN** the output holds the four pictures, each with its own score, and the fake model service got 12 judge calls with one image each

#### Scenario: The time limit of a judge

- **WHEN** the clock of the task passes 3600 seconds after the second of four pictures
- **THEN** the output holds the two judged pictures with their notes, and the run ends as partial

### Requirement: The stage type Set judge

Wishem SHALL give the stage type `Set judge` with a fixed ID in `builtInDefinitions`, with the reference setting `set`, the settings of `Judge`, and the label of its action `Judge`. The set SHALL be the named items of `set` in their order, or, when `set` is empty, the input pictures with the names `1` to `n`. Each call SHALL get each picture of the set with its name before it. A bundle SHALL have at most 5 notes, and a note can name a picture. The output SHALL be one new picture: the contact sheet of the set (each picture in a cell of the size of the largest picture, 5 cells in a row, a gap of 2 transparent pixels), with the notes of `Judge`.

#### Scenario: The slots as a set

- **WHEN** `set` follows the pipelines of 13 image assets, and a person presses `Judge`
- **THEN** each of the 3 calls holds 13 images with their names, and the output is one sheet with the notes `score` and `notes`

#### Scenario: A new picture of a slot

- **WHEN** a followed pipeline gets a new result
- **THEN** the `Set judge` is out of date and waits for a press of `Judge`

### Requirement: The leak check of a bundle

Before a bundle of notes goes into the output, the judge SHALL check it. The fixed rules SHALL refuse a bundle with more notes than the limit, a note of more than 200 characters, or a note that holds a word of the feature list as a whole word, in any case: `stage`, `stages`, `pipeline`, `pipelines`, `reference`, `references`, `refine`, `wish`, `wishes`, `Wishem`, `workbench`, `prompt`, `generate`, `asset`, `assets`. Then one call of `checkModel` SHALL get the criteria and the notes, and SHALL answer `{"leak": <true or false>, "reason": <text>}`. It SHALL refuse a bundle that quotes or restates the criteria, or names a part of the criteria that the notes do not need to describe the picture. The check SHALL NOT change a note. On a refusal, the judge SHALL make one new sample and use its notes, at most 2 times. After the third refused bundle, the bundle SHALL have the score, no notes, and the note `notes` `The notes were held back.` `refused` SHALL count the refused bundles. An answer of the check that is not of the form SHALL count as a refusal.

#### Scenario: A feature word

- **WHEN** the notes of the nearest sample hold `Use a reference with more contrast.`
- **THEN** the fixed rules refuse the bundle, no check call is made for it, the judge makes one new sample, and `refused` is 1

#### Scenario: A restated criterion

- **WHEN** the fake check model answers `{"leak": true, "reason": "restates the criteria"}` three times
- **THEN** the picture has its score, `notes` `The notes were held back.`, and `refused` 3

### Requirement: The judge version

The note `judge` SHALL be `j1/<model>/<checkModel>/<samples>/<criteria mark>`. The criteria mark SHALL be the first 12 hexadecimal digits of the FNV-1a hash of 64 bits of the criteria. A change of the code of the judge that changes its scores SHALL raise `j1`.

#### Scenario: Other criteria

- **WHEN** the value of `judge-criteria` changes
- **THEN** the next run gives a different `judge` note, and the note holds no part of the criteria

### Requirement: The judge in a Node.js process

`loadJudge()` of `@thrashplay/wishem-image-pipeline/node` SHALL give `judgePictures` and `judgeSet` of the same file that the stage scripts use. The caller SHALL give `fetch`, the key, the criteria, the service, the settings, and a PNG encoder (`encode`). `image-pipeline/node` SHALL also export `CRITERIA_MARKER` and the three system texts. The result SHALL be the same as the notes of the stages, and SHALL also give each raw bundle that the leak check refused.

#### Scenario: The same result

- **WHEN** a test judges one picture with the fake model service through `loadJudge()` and through a `Judge` stage, with the same answers
- **THEN** both give the same score, notes, and judge version

### Requirement: The Settings panel warns on criteria with quotes

When the person enters a value for the secret `judge-criteria` that holds a quote, a double quote, or a backtick, the Settings panel SHALL show the warning `A quote or a backtick in the criteria can show in the log of a task.` The panel SHALL keep the value.

#### Scenario: A quote in the criteria

- **WHEN** the person enters `judge-criteria` with the text `the hero's outline`
- **THEN** the panel shows the warning and keeps the value
