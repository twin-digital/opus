## RENAMED Requirements

- FROM: `### Requirement: A new project has the component types Image and Sound and no entity`
- TO: `### Requirement: A new project has the starter types and no entity`

## MODIFIED Requirements

### Requirement: A new project has the starter types and no entity

The product of a new project SHALL have four component types and no entity. `product/model/definitions/` SHALL hold four files: `ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`, equal to the file of the type `Image` of the sample product, `ct_3f09edcf-81a0-4b72-b545-db40349ef241.json`, the type `Sound`, `ct_492f929a-9168-483c-9c3c-f175743e87d1.json`, the type `Music`, and `ct_de6207c6-43e0-4cfa-90ec-991d59b3c297.json`, the type `Sound effect`. `product/model/state.json` SHALL hold `{ "entities": [] }`. `product/views/react/` and `product/scripts/` SHALL be empty.

#### Scenario: The type Image of a new project

- **WHEN** the designer reads the first definition file of a new project
- **THEN** it is the type `Image` with the ID `ct_2835dcbe-2648-4881-90d5-75a8893d41c2` and one field `bytes` (ID `fld_88820135-b958-4773-8066-73a2691fafa5`, type `bytes`, accept `["image/*"]`)

#### Scenario: The type Sound of a new project

- **WHEN** the designer reads the second definition file of a new project
- **THEN** it is the type `Sound` with the ID `ct_3f09edcf-81a0-4b72-b545-db40349ef241` and one field `bytes` (ID `fld_9c718d76-616e-439c-bb2a-199e9b2bfef6`, type `bytes`, accept `["audio/*"]`)

#### Scenario: The type Music of a new project

- **WHEN** the designer reads the definition file `ct_492f929a-9168-483c-9c3c-f175743e87d1.json` of a new project
- **THEN** it is the type `Music` with `sound` `music` and one field `track` (ID `fld_cd139417-43ff-484b-afb1-f5b564612eb9`, type `asset`, requires `ct_3f09edcf-81a0-4b72-b545-db40349ef241`)

#### Scenario: The type Sound effect of a new project

- **WHEN** the designer reads the definition file `ct_de6207c6-43e0-4cfa-90ec-991d59b3c297.json` of a new project
- **THEN** it is the type `Sound effect` with `sound` `effect` and two fields: `sound` (ID `fld_115d3a20-31b4-488e-906e-748a7d003912`, type `asset`, requires `ct_3f09edcf-81a0-4b72-b545-db40349ef241`) and `plays` (ID `fld_c75ad164-8514-44e0-ab16-b92c31f8e061`, type `number`)

#### Scenario: The product of a new project in the workbench

- **WHEN** the designer starts the workbench for a new project
- **THEN** the workbench prints `wishem: product: 4 component types, 0 entities`, the part `product` of the link has the definitions `Image`, `Sound`, `Music`, and `Sound effect` and no entity, and the list `/@wishem/product-views.json` is empty

#### Scenario: A build of a new project

- **WHEN** the designer runs `wishem build` with `--product-views product/views/react` in a new project
- **THEN** the command prints `wishem: the folder <absolute path>/product/views/react holds no React view`, writes no file, and ends with exit code 1

#### Scenario: The type Image is an ordinary definition

- **WHEN** the designer or the agent changes or removes the type `Image`, `Sound`, `Music`, or `Sound effect` of a new project
- **THEN** the change is an ordinary change of a definition file, and `wishem workbench` does not write the type again at the next start
