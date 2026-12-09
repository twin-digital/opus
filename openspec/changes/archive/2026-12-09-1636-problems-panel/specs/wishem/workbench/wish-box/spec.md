# Spec Delta

## MODIFIED Requirements

### Requirement: The page shows the wish dock

When the port of the page reads the part `agent`, the page SHALL show the region `Wishes` in the tab `Wishes` of the dock, below the main area, across the full width. The region SHALL hold the conversation, the button `Undo last wish`, and a prompt box with the name `Wish` and the placeholder `Describe a change to your game or to the workbench.` With no input port, the prompt box SHALL be disabled with the reason `Not connected`.

#### Scenario: A workbench with a product

- **WHEN** a person opens the workbench page of a workbench with a product, and no wish was sent in the run
- **THEN** the region `Wishes` shows the line `No wishes yet. Type a wish below.`, the empty prompt box, and the disabled button `Undo last wish`

#### Scenario: A workbench with no product

- **WHEN** a person opens the workbench page of a workbench with no product
- **THEN** the page shows the region `Wishes`

#### Scenario: The tab Problems is selected

- **WHEN** a wish runs, and the person selects the tab `Problems`, and then the tab `Wishes`
- **THEN** the region `Wishes` shows the working state and the same turns, and the prompt box keeps its text
