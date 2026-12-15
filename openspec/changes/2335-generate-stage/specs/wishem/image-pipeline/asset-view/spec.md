## MODIFIED Requirements

### Requirement: Add step offers each stage type

The menu button `Add step` SHALL list each stage type: the types of Wishem first, then the types of the project in the order of the definitions. It SHALL NOT list the type `Pipeline`. A choice SHALL run the plan of `addStage`, which adds the stage as the last stage, and SHALL select the new stage.

#### Scenario: A stage type of the project

- **WHEN** the workbench has the stage type `Flip`, and the designer opens `Add step`
- **THEN** the menu lists the types of Wishem `File`, `Asset`, and `Generate`, and then `Flip`

#### Scenario: A new step

- **WHEN** the designer adds `Flip` to the pipeline of `hero`
- **THEN** the hub records the input that adds the component of `Flip` and the input that writes `stages` with `Flip` as its last item, and the row `Flip` is selected
