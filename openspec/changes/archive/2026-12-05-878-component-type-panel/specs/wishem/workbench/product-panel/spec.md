# Spec Delta

## ADDED Requirements

### Requirement: The label of a component type opens its panel

In the legend of each group of the inspector, the label of the component type SHALL be a button with the name `<label>` and the description `Opens the component type panel`, so the name of the group stays `<label> <short ID>`. A press SHALL open the component type panel of that type, for the model of the product panel (see `wishem/workbench/component-type-panel`). With no part `agent`, the button SHALL still open the panel.

#### Scenario: Open the panel of Color

- **WHEN** the designer selects the sample entity and presses `Color` in the legend of the group `Color`
- **THEN** the component type panel of `Color` of the product shows in place of the product panel

#### Scenario: The name of the group

- **WHEN** the inspector has a button on the label of the component type `Color`
- **THEN** the group has the accessible name `Color <short ID>`, and the button has the name `Color` and the description `Opens the component type panel`

#### Scenario: The workbench model

- **WHEN** the select `Model` is `Workbench`, and the designer presses the label of a component type of the workbench in the inspector
- **THEN** the component type panel shows that type of the workbench
