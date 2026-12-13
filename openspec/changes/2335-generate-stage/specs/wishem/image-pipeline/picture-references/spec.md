## ADDED Requirements

### Requirement: A reference setting holds named pictures

A reference setting SHALL be an `image-list` setting that the key `stage.references` of the sidecar names. Each item SHALL have the note `name`, 1 to 32 characters, unique in the setting, and SHALL have the note `asset` (the ID of an image asset of the product) or the note `source` (the label of a picture of this pipeline at the time of the choice). A stage script SHALL get each item as a picture with `image` and `notes.name`.

#### Scenario: The two kinds in one form

- **WHEN** a reference setting holds the asset `hero` with the name `hero` and the picture `Generate 1.2` with the name `first try`
- **THEN** `make` gets two pictures in `settings.references`, each with `image` and `notes.name`, and reads the bytes of each with `bytes.get`

### Requirement: setReferences writes a reference setting

The action `setReferences` SHALL write the items of a reference setting in one `store/write-fields` input. For an item of an asset, the plan SHALL name the hash of the picture of the asset as a copy into the workbench byte storage. For an item of a picture, the argument SHALL be a label or a hash of a picture of the `runs` of a stage of this pipeline. With no `setting`, the action SHALL use the first reference setting of the stage type.

#### Scenario: A reference to an asset

- **WHEN** a caller runs the plan of `setReferences` with the name `hero` and the asset `hero`
- **THEN** the bytes of the picture of `hero` are in the workbench byte storage, and the setting holds one item with that hash and the notes `name` and `asset`

#### Scenario: A picture of an earlier run

- **WHEN** a caller gives the picture `Generate 1.2` while the last run of the stage is run 3
- **THEN** the setting holds the hash of `Generate 1.2` with the note `source` `Generate 1.2`

### Requirement: The refusals of setReferences

`setReferences` SHALL refuse, with no input: a stage type with no reference setting; a name that is empty, longer than 32 characters, or used two times; an item with both or neither of `asset` and `picture`; an asset that is not an image asset; the asset of the pipeline itself; and a picture that no stage of the pipeline holds.

#### Scenario: Two references with one name

- **WHEN** a caller gives two references with the name `hero`
- **THEN** the plan is the problem `The name "hero" is used two times.`

#### Scenario: The own asset

- **WHEN** a caller gives the asset of the pipeline as a reference
- **THEN** the plan is the problem `An asset cannot refer to itself. Use a picture of this asset.`

### Requirement: A reference to an asset follows the picture of that asset

After each applied input, the reconciler SHALL make the `image` of each item with the note `asset` equal to the picture of that asset. It SHALL copy the bytes into the workbench byte storage first, and SHALL send one `store/write-fields` input for each pipeline with a wrong item. An item with the note `source` SHALL never change.

#### Scenario: The referenced asset gets a new picture

- **WHEN** the pipeline of `ship` refers to `hero`, and the picture of `hero` changes
- **THEN** the item of `hero` has the new hash, and the `Generate` stage of `ship` is out of date and does not run

#### Scenario: An automatic stage with a reference

- **WHEN** a stage type of the project is automatic and has a reference to `hero`, and the picture of `hero` changes
- **THEN** the stage runs again

#### Scenario: A fixed picture

- **WHEN** run 4 of a stage changes its output, and a reference holds `Generate 1.2`
- **THEN** the reference keeps its hash

### Requirement: An asset that is gone

For an item whose `asset` names no image asset of the product, the reconciler SHALL keep the item, and `readPipeline` SHALL give the problem `The reference <name> names an asset that is gone.`

#### Scenario: A removed asset

- **WHEN** a person removes the asset `hero`, which the pipeline of `ship` refers to
- **THEN** the item keeps its picture, and the pipeline of `ship` gives the problem

### Requirement: A loop of references is refused

`setReferences` SHALL refuse an item whose asset refers to the asset of the pipeline, directly or through other assets, with `The reference to <file> makes a loop: <files with arrows>.` For a loop that exists in the model, the reconciler SHALL NOT apply the follow rule to the items of the loop, and `readPipeline` of each asset of the loop SHALL give the problem of the loop.

#### Scenario: A loop of two assets

- **WHEN** the pipeline of `ship` refers to `hero`, and a caller adds a reference to `ship` in the pipeline of `hero`
- **THEN** the plan is the problem `The reference to assets/ship.png makes a loop: assets/hero.png → assets/ship.png → assets/hero.png.`

#### Scenario: A loop from a hand edit

- **WHEN** a person writes a loop of two assets into `state.json` and starts the workbench
- **THEN** the reconciler sends no input for the two items, and each of the two pipelines gives the problem of the loop

### Requirement: The stage type Asset gives the picture of a different asset

The package SHALL hold the stage type `Asset` with a fixed ID, `run` `automatic`, no cost, and the one reference setting `asset`, which holds at most one item of the kind of a different asset. Its output SHALL be the picture of that item, or no picture with no item. It SHALL NOT use its input. `setReferences` SHALL refuse a second item and an item of the kind of a picture for this stage type.

#### Scenario: The picture of hero

- **WHEN** the pipeline of `banner` has an `Asset` stage whose setting names `hero`, and the result stage
- **THEN** the picture of `banner` is the picture of `hero`

#### Scenario: The other asset changes

- **WHEN** the picture of `hero` changes
- **THEN** the `Asset` stage of `banner` is out of date and runs again, and the picture of `banner` is the new picture of `hero`

#### Scenario: A loop

- **WHEN** a caller sets the asset `banner` in an `Asset` stage of the pipeline of `hero`
- **THEN** the plan is the problem of the loop

### Requirement: The reference control of the panel

For each reference setting of the selected stage, the panel SHALL show the control `References`: each item with its thumbnail, its name in a text field, its kind (the file of the asset, or the label and `fixed`), and `Remove <name>`, and the menu `Add a reference` with `An image asset...` and `A picture of this asset...`. Each change SHALL run the plan of `setReferences`. An asset that would make a loop SHALL be disabled in the picker, with the reason.

#### Scenario: A reference from the picker

- **WHEN** the designer selects `Add a reference`, `An image asset...`, and `hero`
- **THEN** the setting has a new item with the name `hero`, and the focus is on its name field

#### Scenario: A stage type of a wish

- **WHEN** a stage type of the project names the setting `overlay` in `stage.references`
- **THEN** the panel of a stage of that type shows the control for `overlay`

### Requirement: The route that copies bytes for the page

The workbench process SHALL answer `POST /@wishem/pipeline-bytes?hash=<hash>`. It SHALL put the bytes of the hash of the product byte storage into the workbench byte storage, and SHALL answer `200` with the hash. It SHALL answer `404` when the product has no bytes of the hash, `400` for a hash that is not valid, `403` for a foreign origin, and `405` for a different method, each with `Cache-Control: no-store`.

#### Scenario: A copy for a reference

- **WHEN** the page adds the asset `hero` as a reference, and sends the request for the hash of the picture of `hero`
- **THEN** the answer is `200`, and the `store/write-fields` input of the reference is applied

#### Scenario: A foreign origin

- **WHEN** a request has an `Origin` that is not the origin of the page
- **THEN** the answer is `403`, and no bytes are written
