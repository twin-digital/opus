## RENAMED Requirements

- FROM: `### Requirement: A new project has the component types Image and Position and no entity`
- TO: `### Requirement: A new project has the component types Image, Sound, and Position and no entity`

## MODIFIED Requirements

### Requirement: A new project has the component types Image, Sound, and Position and no entity

The product of a new project SHALL have three component types and no entity. `product/model/definitions/` SHALL hold three files: `ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`, equal to the file of the type `Image` of the sample product, `ct_3f09edcf-81a0-4b72-b545-db40349ef241.json`, the type `Sound`, and `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159.json`, the type `Position`. `product/model/state.json` SHALL hold `{ "entities": [] }`. `product/views/react/` and `product/scripts/` SHALL be empty.

#### Scenario: The type Image of a new project

- **WHEN** the designer reads the definition file of the type `Image` of a new project
- **THEN** it is the type `Image` with the ID `ct_2835dcbe-2648-4881-90d5-75a8893d41c2` and one field `bytes` (ID `fld_88820135-b958-4773-8066-73a2691fafa5`, type `bytes`, accept `["image/*"]`)

#### Scenario: The type Sound of a new project

- **WHEN** the designer reads the definition file of the type `Sound` of a new project
- **THEN** it is the type `Sound` with the ID `ct_3f09edcf-81a0-4b72-b545-db40349ef241` and one field `bytes` (ID `fld_9c718d76-616e-439c-bb2a-199e9b2bfef6`, type `bytes`, accept `["audio/*"]`)

#### Scenario: The type Position of a new project

- **WHEN** the designer reads the definition file of the type `Position` of a new project
- **THEN** it is the type `Position` with the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159` and two fields: `x` (ID `fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88`, type `number`) and `y` (ID `fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5`, type `number`)

#### Scenario: The product of a new project in the workbench

- **WHEN** the designer starts the workbench for a new project
- **THEN** the workbench prints `wishem: product: 3 component types, 0 entities`, the part `product` of the link has the definitions `Image`, `Sound`, and `Position` and no entity, and the list `/@wishem/product-views.json` is empty

#### Scenario: A build of a new project

- **WHEN** the designer runs `wishem build` with `--product-views product/views/react` in a new project
- **THEN** the command prints `wishem: the folder <absolute path>/product/views/react holds no React view`, writes no file, and ends with exit code 1

#### Scenario: The type Image is an ordinary definition

- **WHEN** the designer or the agent changes or removes the type `Image` of a new project
- **THEN** the change is an ordinary change of a definition file, and `wishem workbench` does not write the type again at the next start

#### Scenario: The type Sound is an ordinary definition

- **WHEN** the designer or the agent changes or removes the type `Sound` of a new project
- **THEN** the change is an ordinary change of a definition file, and `wishem workbench` does not write the type again at the next start

#### Scenario: The type Position is an ordinary definition

- **WHEN** the designer or the agent changes or removes the type `Position` of a new project
- **THEN** the change is an ordinary change of a definition file, and `wishem workbench` does not write the type again at the next start
