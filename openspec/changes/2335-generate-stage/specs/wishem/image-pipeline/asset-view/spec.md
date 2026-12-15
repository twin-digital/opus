## MODIFIED Requirements

### Requirement: Add step offers each stage type

The menu button `Add step` SHALL list each stage type: the types of Wishem first, then the types of the project in the order of the definitions. It SHALL NOT list the type `Pipeline`. A choice SHALL run the plan of `addStage`, which adds the stage as the last stage, and SHALL select the new stage.

#### Scenario: A stage type of the project

- **WHEN** the workbench has the stage type `Flip`, and the designer opens `Add step`
- **THEN** the menu lists the types of Wishem `File`, `Asset`, and `Generate`, and then `Flip`

#### Scenario: A new step

- **WHEN** the designer adds `Flip` to the pipeline of `hero`
- **THEN** the hub records the input that adds the component of `Flip` and the input that writes `stages` with `Flip` as its last item, and the row `Flip` is selected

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
