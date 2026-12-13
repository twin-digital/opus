## ADDED Requirements

### Requirement: The asset view shows the pipeline of an image asset

The asset view SHALL show, for the pipeline that `readPipeline` gives for the selected asset: the size of the asset, the list of the stages in their order, and the panel of the selected stage. At first, the result stage SHALL be selected. A virtual pipeline SHALL show its two stages, and a read SHALL send no input.

#### Scenario: An imported picture

- **WHEN** the designer imports `hero.png` and selects `hero`
- **THEN** the list `Stages` shows `File` and `Result`, `Result` is selected, and the record holds no input after the import

#### Scenario: A pipeline with only the result stage

- **WHEN** the pipeline of the selected asset has only the result stage
- **THEN** the list shows the one row `Result`

### Requirement: A row of the list of the stages

Each row SHALL show the name of the stage, the label of its type, the number of pictures of its output (`1 picture`, `3 pictures`, `No picture`), and one badge of its state: `Working`, `Failed`, `Out of date`, or `Off`, in this order of priority, or no badge. A click on a row SHALL select the stage.

#### Scenario: An out-of-date manual stage

- **WHEN** a manual stage is out of date and has no working task
- **THEN** its row shows the badge `Out of date`

#### Scenario: A working stage that is out of date

- **WHEN** the task of a stage works
- **THEN** its row shows only the badge `Working`

### Requirement: The controls of a row change the pipeline

Each row but the row of the result stage SHALL have the check box `<name> on`, the buttons `Move <name> up` and `Move <name> down`, and the button `Remove <name>`. Each control SHALL run the plan of the action `setStage`, `moveStage`, or `removeStage`. The first row SHALL have `Move <name> up` disabled, and the row before the result stage SHALL have `Move <name> down` disabled. The row of the result stage SHALL have none of these controls.

#### Scenario: A removal

- **WHEN** the designer presses `Remove Flip`
- **THEN** the hub records the input that removes the component of `Flip`, the row goes away, and the focus is on the row that takes its place

#### Scenario: A stage turned off

- **WHEN** the designer clears the check box `Flip on`
- **THEN** the row shows `Off`, and the result stage gets the output of the stage before `Flip`

#### Scenario: The result stage

- **WHEN** the designer looks at the row `Result`
- **THEN** it has no check box, no move button, and no remove button

### Requirement: Add step offers each stage type

The menu button `Add step` SHALL list each stage type but `Result`: the types of Wishem first, then the types of the project in the order of the definitions. A choice SHALL run the plan of `addStage`, and SHALL select the new stage.

#### Scenario: A stage type of the project

- **WHEN** the workbench has the stage type `Flip`, and the designer opens `Add step`
- **THEN** the menu lists `File` and `Flip`

#### Scenario: A step for a virtual pipeline

- **WHEN** the designer adds `Flip` to the virtual pipeline of `hero`
- **THEN** the page copies the picture of `hero` with the copy route, the hub records the inputs of `materialize` and of the new stage, and the row `Flip` is selected

### Requirement: The size of the asset

The asset view SHALL show the fields `Width` and `Height` with the label `Size of the asset`, with the values of the result stage. A commit of the two fields SHALL run the plan of `setStage` for the result stage. Two empty fields SHALL clear the size. A value that is not an integer from 1 to 1024, and one empty field of two, SHALL show `From 1 to 1024` and SHALL send no input.

#### Scenario: A size

- **WHEN** the designer types `8` and `8` and presses Enter
- **THEN** the hub records one `store/write-fields` input with `width` 8 and `height` 8, and the header shows `8 × 8 px` after the run

#### Scenario: A value that is not valid

- **WHEN** the designer types `0` in `Width`
- **THEN** the field shows `From 1 to 1024`, and the record holds no new input

### Requirement: The panel of a stage shows its run

The panel SHALL show the name of the stage in a text field that renames it, and the text `runs by itself` or `runs by hand`. While the task works, it SHALL show the status of the task with its progress and `Stop`. It SHALL show the run button when the stage is manual, and when its last run failed. The label of the button SHALL be `action` of the stage type, else `Run again`. It SHALL show the field `problem` of the stage in a warning callout, and the error of a failed task in an error callout.

#### Scenario: A manual stage that is out of date

- **WHEN** the designer selects a manual stage that is out of date and has no `action`, and presses `Run again`
- **THEN** the hub records `update/send` with the event `run` for the component of the stage

#### Scenario: Stop

- **WHEN** the task of the stage works, and the designer presses `Stop`
- **THEN** the hub records `tasks/stop` for the component of the stage

#### Scenario: A failed automatic stage

- **WHEN** the run of an automatic stage failed with `The picture is not a PNG file.`
- **THEN** the panel shows the error and `Run again`

### Requirement: The body of the panel

The body SHALL be the view of the stage type, with the `ViewTools` of the stage component, when the workbench has a view for the type. Else it SHALL be one field row for each setting, as the inspector of an entity of the workbench shows it. With no view and no setting, it SHALL be the zero state `This stage has no settings.`

#### Scenario: A stage type with a view

- **WHEN** the stage type `Flip` has a view with a button that calls `wishem.setField('axis', 'vertical')`, and the designer presses it
- **THEN** the hub records one `store/set-field` input for the component of the stage

#### Scenario: A stage type with settings and no view

- **WHEN** the stage type `Scale` has the setting `factor` and no view
- **THEN** the body shows one row `factor` with a number field

#### Scenario: A stage type with no view and no setting

- **WHEN** the stage type `Trim` has only the standard fields and no view
- **THEN** the body shows `This stage has no settings.`

### Requirement: The body of a stage of a virtual pipeline

For a stage of a virtual pipeline, the body SHALL show the text `This picture comes from its asset file.` and the button `Edit this pipeline`. The button SHALL run the plan of `materialize`. After it, the panel SHALL show the view of the stage.

#### Scenario: Edit this pipeline

- **WHEN** the designer selects the row `File` of the virtual pipeline of `hero`, and presses `Edit this pipeline`
- **THEN** the workbench has one new pipeline entity for `hero`, the picture of `hero` does not change, and the body shows `Choose a file...`

### Requirement: A view that fails stays in the body

A view of a stage type that throws SHALL show its view error in the body of the panel. The head, the run line, and the pictures of the panel SHALL work.

#### Scenario: A view that throws

- **WHEN** the view of the stage type `Broken` throws at each draw, and the designer selects a stage of that type
- **THEN** the body shows the view error, and `Run again` and the pictures of the stage work

### Requirement: The pictures of a stage and its output

The panel SHALL list the pictures of `runs`, newest first, each with a thumbnail, its label, and the check box `<label> in the output`, which is set for a picture of `output`. A change of a check box SHALL run the plan of `selectOutput` with the new set. The list SHALL show its first 8 pictures and the button `Show all <count>`. With no picture, it SHALL show `No pictures yet.` The panel of the result stage SHALL show no check box.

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
- **THEN** `file` gets the hash of `ring.png`, the `File` stage and the result stage run, and the picture of `hero` is the ring

### Requirement: The view of the stage type Result

The view of `Result` SHALL show one thumbnail for each input with its label. The input that gives the result SHALL show the text `Result`. Each other input SHALL have the button `Use <label>`, which sets `pick` to the hash of that input. With no input, the view SHALL show `No input. The result is a blank picture.`

#### Scenario: A pick

- **WHEN** the result stage has three inputs, and the designer presses `Use Generate 1.3`
- **THEN** `pick` gets the hash of that picture, the result stage runs, and the picture of the asset is that picture

### Requirement: The asset view says when the picture changed outside the pipeline

When the pipeline has `mismatch` `true`, the asset view SHALL show a warning callout with the text `The picture of this asset is not the result of its pipeline.` and the buttons `Use the result of the pipeline` and `Use this picture as the file`, which run the plans of `useResult` and `useAssetPicture`.

#### Scenario: A hand edit

- **WHEN** a person saves a different picture in the asset file of an asset with a pipeline entity, and presses `Use this picture as the file`
- **THEN** the `file` of the file stage is the new picture, the pipeline runs, and the callout goes away

### Requirement: A control shows the state of its plan

While a plan runs, its control SHALL be disabled. A plan that is refused, or whose copy fails, SHALL show its problem at the control in the danger role. With no input port, each control of the asset view SHALL be disabled.

#### Scenario: A refused input

- **WHEN** the hub refuses the input of a rename with a problem
- **THEN** the name field shows `Not saved` and the problem

#### Scenario: No input port

- **WHEN** the page has no input port
- **THEN** `Add step`, each control of a row, the size fields, and `Run again` are disabled

### Requirement: The route that copies bytes for the page

The workbench process SHALL answer `POST /@wishem/pipeline-bytes?hash=<hash>`. It SHALL put the bytes of the hash of the product byte storage into the workbench byte storage, and SHALL answer `200` with the hash. It SHALL answer `404` when the product has no bytes of the hash, `400` for a hash that is not valid, `403` for a foreign origin, and `405` for a different method, each with `Cache-Control: no-store`.

#### Scenario: A copy

- **WHEN** the page sends the request for the hash of the picture of `hero`
- **THEN** the answer is `200`, and a `store/set-field` input with that hash in a `bytes` field of the workbench is applied

#### Scenario: A foreign origin

- **WHEN** a request has an `Origin` that is not the origin of the page
- **THEN** the answer is `403`, and no bytes are written
