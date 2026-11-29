## MODIFIED Requirements

### Requirement: The stage draws the product construct through its own link

While `play` has the status `running` and an address of a link, the page SHALL open one link at `/constructs/play/link` of the origin of the page, with one output subsystem and no input subsystem. The stage SHALL draw the part `store` of that link with the React renderer and the React views of the product. The page SHALL close the link when `play` stops, and SHALL open a new link when the address of `play` changes.

#### Scenario: The sample product on the stage

- **WHEN** the workbench runs with the sample product, its scripts, and `--product-views nodejs/wishem/sample-product/views/react`, and the designer presses `Run`
- **THEN** the stage shows a box in the color of the `Color` component and the text of the count, and the count increases while `play` runs

#### Scenario: A stop and a run

- **WHEN** `play` runs, the designer presses `Stop`, and then `Run`
- **THEN** the stage connects to the new address, and the count starts again from the count of the product model

#### Scenario: The workbench link

- **WHEN** the stage draws `play`
- **THEN** the link of the page to the workbench construct does not change, and the record of `play` holds no input from the page
