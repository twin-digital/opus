## ADDED Requirements

### Requirement: The package inputs of a wish are changes of their side

For the check of the tool `reply`, `packages/add` and `packages/remove` of the wish SHALL be changes of the target of their `side`: `product` or `workbench`.

#### Scenario: A package of the product

- **WHEN** a wish added `noise` to the product and changed nothing else, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is not an error

#### Scenario: A package with no tag

- **WHEN** a wish added `png` to the workbench, and the agent calls `reply` with no change
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`
