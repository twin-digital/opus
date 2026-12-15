# wishem/image-pipeline/asset-view Specification

## Purpose

A designer sees and changes the pipeline of an image asset in its image tab. The capability covers the list of the stages, the panel of a stage, the panel of the result, and the view of the stage type `File`.

## Requirements

### Requirement: The image tab shows the pipeline of an image asset

The panel of an image tab SHALL show, for the pipeline that `readPipeline` gives for its asset: a head with the picture, the label and the ID of the asset, its media type, its picture size, its uses, and the enlarged picture; a list at the left with the stages in their order and then the row `Result`; and the panel of the selected row at the right. At first, the row `Result` SHALL be selected. While the asset has no pipeline entity, the panel SHALL show a spinner with `Reading the image`.

#### Scenario: An imported picture

- **WHEN** the designer imports `hero.png`, selects `hero`, and presses `Edit image`
- **THEN** the tab `hero` shows the picture, the list `Stages` shows `File` and `Result`, and `Result` is selected

#### Scenario: A pipeline with no stage

- **WHEN** the pipeline of the asset has no stage
- **THEN** the list shows the one row `Result`

#### Scenario: The list at the left

- **WHEN** the left column is 900 pixels wide
- **THEN** the list of the stages is at the left with a width of 240 pixels, and the panel of the selected row is at its right

#### Scenario: A narrow column

- **WHEN** the left column is 520 pixels wide
- **THEN** the list of the stages is above the panel of the selected row

### Requirement: A row of the list of the stages

Each row of a stage SHALL show the name of the stage, the label of its type, the number of pictures of its output (`1 picture`, `3 pictures`, `No picture`), and one badge of its state: `Working`, `Failed`, `Out of date`, or `Off`, in this order of priority, or no badge. The row `Result` SHALL show the name `Result` and the badge of the state of the pipeline component. A click on a row SHALL select it.

#### Scenario: An out-of-date stage that costs money

- **WHEN** a stage that costs money is out of date and has no working task
- **THEN** its row shows the badge `Out of date`

#### Scenario: A working stage that is out of date

- **WHEN** the task of a stage works
- **THEN** its row shows only the badge `Working`

### Requirement: The controls of a row change the pipeline

Each row of a stage SHALL have the check box `<name> on`, the buttons `Move <name> up` and `Move <name> down`, and the button `Remove <name>`. Each control SHALL run the plan of the action `setStage`, `moveStage`, or `removeStage`. The first row SHALL have `Move <name> up` disabled, and the last row of a stage SHALL have `Move <name> down` disabled. The row `Result` SHALL have none of these controls and SHALL stay the last row.

#### Scenario: A removal

- **WHEN** the designer presses `Remove Flip`
- **THEN** the hub records the input that writes `stages` with no item of `Flip` and the input that removes the component of `Flip`, the row goes away, and the focus is on the row that takes its place

#### Scenario: A stage turned off

- **WHEN** the designer clears the check box `Flip on`
- **THEN** the row shows `Off`, and the stage after `Flip`, or the result, gets the output of the stage before `Flip`

#### Scenario: A move

- **WHEN** the designer presses `Move Flip up` on the second of two stages
- **THEN** the hub records one `store/write-fields` input that writes `stages` of the pipeline component, and `Flip` is the first row

#### Scenario: The only stage is removed

- **WHEN** the pipeline has the one stage `File`, and the designer presses `Remove File`
- **THEN** the list shows the one row `Result`, and the picture is the blank picture after the run

#### Scenario: The row Result

- **WHEN** the designer looks at the row `Result`
- **THEN** it has no check box, no move button, and no remove button

### Requirement: Add step offers each stage type

The menu button `Add step` SHALL list each stage type: the types of Wishem first, then the types of the project in the order of the definitions. It SHALL NOT list the type `Pipeline`. A choice SHALL run the plan of `addStage`, which adds the stage as the last stage, and SHALL select the new stage.

#### Scenario: A stage type of the project

- **WHEN** the workbench has the stage type `Flip`, and the designer opens `Add step`
- **THEN** the menu lists the types of Wishem `File`, `Asset`, and `Generate`, and then `Flip`

#### Scenario: A new step

- **WHEN** the designer adds `Flip` to the pipeline of `hero`
- **THEN** the hub records the input that adds the component of `Flip` and the input that writes `stages` with `Flip` as its last item, and the row `Flip` is selected

### Requirement: The panel of the result

The panel of the row `Result` SHALL show the status of the task of the pipeline component as the panel of a stage shows it, the fields `Width` and `Height`, the field `Blank color`, one thumbnail for each input with its label, and the pictures of the result. The input that gives the result SHALL show the text `Result`. Each other input SHALL have the button `Use <label>`. With no input, the panel SHALL show `No input. The result is a blank picture.`

#### Scenario: A pick

- **WHEN** the result has three inputs, and the designer presses `Use Generate 1.3`
- **THEN** the hub records the input of the plan of `setResult` with `pick` of that picture, the pipeline component runs, and the picture of the asset is that picture

#### Scenario: No input

- **WHEN** the pipeline has no stage
- **THEN** the panel shows `No input. The result is a blank picture.`, and the field `Blank color` shows `#ff00ff`

### Requirement: The size and the blank color

The fields `Width` and `Height` SHALL show the size of the pipeline component. A commit of the two fields SHALL run the plan of `setResult`. Two empty fields SHALL clear the size. A value that is not an integer from 1 to 1024, and one empty field of two, SHALL show `From 1 to 1024` and SHALL send no input. A commit of `Blank color` SHALL run the plan of `setResult` with `blank`. A value that is not of the form `#rrggbb` SHALL show `Use the form #rrggbb` and SHALL send no input.

#### Scenario: A size

- **WHEN** the designer types `8` and `8` and presses Enter
- **THEN** the hub records one `store/write-fields` input with `width` 8 and `height` 8 for the pipeline component, and no `product/` input of the page, and the head shows `8 × 8 px` after the run

#### Scenario: A value that is not valid

- **WHEN** the designer types `0` in `Width`
- **THEN** the field shows `From 1 to 1024`, and the record holds no new input

#### Scenario: A color

- **WHEN** the pipeline has no stage, and the designer types `#00ff00` in `Blank color` and presses Enter
- **THEN** the picture of the head is green after the run

### Requirement: The panel of a stage shows its run

The panel SHALL show the name of the stage in a text field that renames it, and the text `costs money` for a stage that costs money. While the task works, it SHALL show the status of the task with its progress and `Stop`. It SHALL show the field `problem` of the stage in a warning callout, and the error of a failed task in an error callout. For a stage that is out of date only because the code of its type changed, it SHALL show `The stage type changed after the last run.`

#### Scenario: Stop

- **WHEN** the task of the stage works, and the designer presses `Stop`
- **THEN** the hub records `tasks/stop` for the component of the stage

#### Scenario: A stage that does not cost money

- **WHEN** the designer selects a `File` stage that is current
- **THEN** the panel shows no text `costs money` and no run button

#### Scenario: A changed stage type

- **WHEN** a wish changed the script of the stage type of a stage that costs money
- **THEN** the panel shows `The stage type changed after the last run.`, the run button, and `Keep the output`

### Requirement: The run button of a stage

The panel SHALL show the run button when the stage costs money, when its last run failed or was stopped or interrupted, and when the field `problem` of the stage has a text. The label SHALL be `action` of the stage type for a stage that costs money, else `Run again`. For a stage type with `cost`, the label SHALL end with ` · about $<price>`. The button SHALL send `update/send` with the event `run` from the page.

#### Scenario: A stage that costs money and is out of date

- **WHEN** the designer selects a stage that costs money, whose type has the `action` `Generate` and the `cost` `0.02`, and presses `Generate · about $0.02`
- **THEN** the hub records `update/send` with the event `run` for the component of the stage, with a page source

#### Scenario: A failed stage

- **WHEN** the run of a stage that does not cost money failed with `The picture is not a PNG file.`
- **THEN** the panel shows the error and `Run again`

#### Scenario: A stopped stage

- **WHEN** the designer stopped the task of a stage that does not cost money
- **THEN** the stage does not start again by itself, and the panel shows `Run again`

#### Scenario: A filter with pictures that failed

- **WHEN** a stage with `each` gave `failed` pictures and a problem, and the designer presses `Run again`
- **THEN** the stage runs, and `make` gets only the failed pictures

### Requirement: The button Keep the output

The panel SHALL show the button `Keep the output` after the run button for a stage that costs money, is out of date, has one picture or more in `output`, and has no working task. The button SHALL run the plan of the action `keepOutput`. It SHALL send no `update/send`. The panel SHALL NOT show the button for each other stage.

#### Scenario: The output is kept

- **WHEN** the code of the stage type of a stage that costs money changed, the stage has two pictures in its output, and the designer presses `Keep the output`
- **THEN** the hub records one `store/write-fields` input for the component of the stage and no `update/send`, the badge `Out of date` and the button `Keep the output` go away, and the two pictures stay in the output

#### Scenario: A new stage

- **WHEN** the designer selects a new stage that costs money and has no picture
- **THEN** the panel shows the run button and no button `Keep the output`

#### Scenario: A stage that does not cost money

- **WHEN** the last run of a stage that does not cost money failed
- **THEN** the panel shows `Run again` and no button `Keep the output`

### Requirement: A view starts a run that costs money only from a click

The page SHALL send an `update/send` input of `ViewTools.send` or of `ViewTools.submit` for a component whose script has a secret only while the page dispatches a trusted click inside the element of the view. For `ViewTools.submit`, the component SHALL be the component that the payload of the input names. Else the page SHALL send no input, and the view SHALL get the error `A run that costs money starts only from a click.`

#### Scenario: A view that sends at each draw

- **WHEN** the view of a stage type with a secret calls `wishem.send('run')` in an effect, with no click
- **THEN** the hub records no `update/send`, and the body of the panel shows the view error

#### Scenario: A view that submits update/send in an effect

- **WHEN** the view of a stage calls `wishem.submit` in an effect, with no click, with an `update/send` input whose payload names a component of a stage type with a secret and the event `run`
- **THEN** the hub records no `update/send`, and the body of the panel shows the view error

#### Scenario: A button of a view

- **WHEN** the designer presses a button of that view that calls `wishem.send('run')`
- **THEN** the hub records one `update/send` with the event `run`

#### Scenario: A view that sends in an effect after the click that selects its stage

- **WHEN** the designer clicks the row of a stage of a stage type with a secret, and the view of the stage calls `wishem.send('run')` in an effect when it mounts
- **THEN** the page sends no input
- **AND** the view gets the error `A run that costs money starts only from a click.`

### Requirement: The body of the panel

The body SHALL be the view of the stage type, with the `ViewTools` of the stage component, when the workbench has a view for the type, and below the view one field row for each setting whose field the sidecar of the view does not map in `props`. Else it SHALL be one field row for each setting. A reference setting SHALL get no field row; the control `References` edits it. With no view and no row, it SHALL be the zero state `This stage has no settings.`

#### Scenario: A stage type with a view

- **WHEN** the stage type `Flip` has a view with a button that calls `wishem.setField('axis', 'vertical')`, and the designer presses it
- **THEN** the hub records one `store/set-field` input for the component of the stage

#### Scenario: A stage type with settings and no view

- **WHEN** the stage type `Scale` has the setting `factor` and no view
- **THEN** the body shows one row `factor` with a number field

#### Scenario: A stage type with no view and no setting

- **WHEN** the stage type `Trim` has only the standard fields and no view
- **THEN** the body shows `This stage has no settings.`

#### Scenario: A view that does not map a setting

- **WHEN** the designer selects a stage `Generate`, whose view does not map `service`
- **THEN** the body shows the view and one row `service`

#### Scenario: A reference setting with no view

- **WHEN** the stage type `Overlay` has no view and the reference setting `overlay`
- **THEN** the body shows no row `overlay`, and the panel shows the control `References` for `overlay`

### Requirement: A view that fails stays in the body

A view of a stage type that throws SHALL show its view error in the body of the panel. The head, the run line, and the pictures of the panel SHALL work.

#### Scenario: A view that throws

- **WHEN** the view of the stage type `Broken` throws at each draw, and the designer selects a stage of that type whose last run failed
- **THEN** the body shows the view error, and `Run again` and the pictures of the stage work

### Requirement: The pictures of a stage and its output

The panel SHALL list the pictures of `runs`, newest first, each with a thumbnail, its label, and the check box `<label> in the output`, which is set for a picture of `output`. A change of a check box SHALL run the plan of `selectOutput` with the new set. The list SHALL show its first 8 pictures and the button `Show all <count>`. With no picture, it SHALL show `No pictures yet.` The panel of the result SHALL show its pictures with no check box.

#### Scenario: One of four

- **WHEN** the output of a stage holds four pictures of its last run, and the designer clears three check boxes
- **THEN** after the third change `output` holds one picture, and the stage after it gets one picture

#### Scenario: Twelve pictures

- **WHEN** `runs` holds twelve pictures
- **THEN** the list shows eight and `Show all 12`

### Requirement: The view of the stage type File

The view of `File` SHALL show the picture of `file` and the button `Choose a file...`. The button SHALL open the file dialog for one file of the import types, SHALL send the file to the import route for the workbench byte storage, and SHALL set `file` to the hash. With no file, the view SHALL show `No file.` A result of the route that is not a success SHALL show its text and SHALL change no field.

#### Scenario: A new file

- **WHEN** the designer chooses `ring.png` in the view of the `File` stage of `hero`
- **THEN** `file` gets the hash of `ring.png`, the `File` stage and the pipeline component run, and the picture of `hero` is the ring

### Requirement: A control shows the state of its plan

While a plan runs, its control SHALL be disabled. A plan that is refused, or whose copy fails, SHALL show its problem at the control in the danger role. With no input port, each control of the image tab SHALL be disabled.

#### Scenario: A refused input

- **WHEN** the hub refuses the input of a rename with a problem
- **THEN** the name field shows `Not saved` and the problem

#### Scenario: No input port

- **WHEN** the page has no input port
- **THEN** `Add step`, each control of a row, the size fields, and the run button are disabled
