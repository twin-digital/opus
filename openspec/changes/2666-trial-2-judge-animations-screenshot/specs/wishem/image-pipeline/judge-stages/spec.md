## MODIFIED Requirements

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
