# Spec Delta

## ADDED Requirements

### Requirement: The topic assets says that a workbench image of putImage can go into the product

The section "The tool putImage" of the topic `assets` SHALL say that, with the target `workbench`, `putImage` also keeps the bytes in the byte storage of the product, so a script of the workbench can write the hash into a product asset.

#### Scenario: The workbench image and the product

- **WHEN** an agent reads the section "The tool putImage" of the topic `assets`
- **THEN** the section says that a `putImage` for the workbench also keeps the bytes in the product, and that a workbench script can write that hash into a product asset

### Requirement: The topic script-api gives the fault in a tool result

The topic `script-api` SHALL say that a tool result with `fault` means that a script is stopped, that a reload of the script does not clear the fault, that only the designer clears it with Resume, and that the agent names the fault and Resume in its reply.

#### Scenario: The fault in a tool result

- **WHEN** an agent reads the topic `script-api`
- **THEN** the topic names the key `fault` of a tool result, says that a reload does not clear a fault, says that the designer presses Resume, and tells the agent to name the fault and Resume in its reply
