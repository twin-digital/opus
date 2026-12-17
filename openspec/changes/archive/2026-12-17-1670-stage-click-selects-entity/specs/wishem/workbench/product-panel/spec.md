## ADDED Requirements

### Requirement: A selection from the stage selects the entity in the product panel

A selection from the stage (`wishem/workbench/stage`, "Alt+click on the stage selects the entity of a view") SHALL set the select `Model` to `Game`, select the entity in the entity list, show it in the inspector, and select the tab `Game` of the left column. An open component type panel SHALL close first, through the check `Leave with text that is not saved?` when its code has such text. The focus SHALL NOT move. An ID that the product model does not hold SHALL change nothing.

#### Scenario: The select Model shows the workbench

- **WHEN** the select `Model` shows `Workbench (tools)`, and a person holds Alt and clicks the coin on the stage
- **THEN** the select `Model` shows `Game`, the entity list marks the coin, and the inspector shows the coin

#### Scenario: Another tab is selected

- **WHEN** the tab `Packages` is selected, and a person holds Alt and clicks the coin on the stage
- **THEN** the tab `Game` is selected, and the inspector shows the coin

#### Scenario: An open component type panel with a draft

- **WHEN** the tab `Code` of the component type panel of `Coin` has text that is not saved, and a person holds Alt and clicks the player on the stage
- **THEN** the check `Leave with text that is not saved?` shows; after `Leave` the inspector shows the player, and after `Cancel` the panel stays open with its text

#### Scenario: An entity that the product model does not hold

- **WHEN** the coin is selected, and the stage reports the selection of an ID that is not in the product model
- **THEN** the coin stays selected

#### Scenario: The row of the entity in a long list

- **WHEN** the entity list scrolls, the row of the coin is out of view, and a person holds Alt and clicks the coin on the stage
- **THEN** the row of the coin scrolls into view, and it has `aria-current`
