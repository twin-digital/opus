# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the writes through a reference

The description of the component diagram of the workbench process and its table SHALL say that each call to the workbench script process holds the parts `store` and `product`, and that a workbench script writes into the store `product` through a reference. The container diagram and the component diagram SHALL keep their elements and the labels of their relationships.

#### Scenario: The description of the call

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** its description says that the workbench construct calls the script bridge once for each input with the parts `store` and `bytes`, and with a product also `product` and `product-bytes`, and the table row of the workbench script process says that a workbench script reads and writes a component of the product through a reference

#### Scenario: No new relationship

- **WHEN** a person compares the labels of the relationships of the container diagram and of the component diagram of the workbench process with `origin/main`
- **THEN** each label is the same
