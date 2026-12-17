# Spec Delta

## ADDED Requirements

### Requirement: The panel shows the message of a product model that is not correct

While the part `product-load` is `{ "loaded": false }` and the select `Model` is at `Game`, the product panel SHALL show, in place of the entity list, the section `Component types`, the assets section, and the inspector, a callout of the variant `danger` with the title `The model on the disk is not correct` and the text `The product is empty until its files are correct. The problems panel names each fault.`, and a button `Show problems`. The select `Model` SHALL stay.

#### Scenario: A start with a state.json that is not valid JSON

- **WHEN** the workbench started with a product whose `state.json` is not valid JSON, and a person opens the page
- **THEN** the product panel shows the select `Model` at `Game`, the callout, and the button `Show problems`, and no entity list and no assets section

#### Scenario: Show problems

- **WHEN** the product panel shows the callout, the dock is folded, and the person presses `Show problems`
- **THEN** the dock opens, the tab `Problems` is selected and has the focus, and its panel shows the row of `state.json`

#### Scenario: The repair

- **WHEN** the product panel shows the callout, and the person saves a correct `state.json`
- **THEN** in 5 seconds, with no reload, the panel shows the entity list with the entities of the file, and no callout

#### Scenario: The workbench model

- **WHEN** the product panel shows the callout, and the person selects `Workbench (tools)`
- **THEN** the panel shows the callout of the workbench model and the entities of the workbench, and not the callout of the product
