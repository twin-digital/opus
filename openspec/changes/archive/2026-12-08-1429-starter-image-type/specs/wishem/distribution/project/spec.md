## REMOVED Requirements

### Requirement: A new project has an empty product

**Reason**: The owner decision of 2026-12-07 on #1429: a new project has the component type `Image`, so that the import of a PNG file works with no wish.

**Migration**: The requirement "A new project has the component type Image and no entity" replaces it. A project that exists keeps its definitions. The import tells the designer which wish adds an image type.

## ADDED Requirements

### Requirement: A new project has the component type Image and no entity

The product of a new project SHALL have one component type and no entity. `product/model/definitions/` SHALL hold one file, `ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`, equal to the file of the type `Image` of the sample product. `product/model/state.json` SHALL hold `{ "entities": [] }`. `product/views/react/` and `product/scripts/` SHALL be empty.

#### Scenario: The type Image of a new project

- **WHEN** the designer reads the definition file of a new project
- **THEN** it is the type `Image` with the ID `ct_2835dcbe-2648-4881-90d5-75a8893d41c2` and one field `bytes` (ID `fld_88820135-b958-4773-8066-73a2691fafa5`, type `bytes`, accept `["image/*"]`)

#### Scenario: The product of a new project in the workbench

- **WHEN** the designer starts the workbench for a new project
- **THEN** the workbench prints `wishem: product: 1 component type, 0 entities`, the part `product` of the link has the definition `Image` and no entity, and the list `/@wishem/product-views.json` is empty

#### Scenario: A build of a new project

- **WHEN** the designer runs `wishem build` with `--product-views product/views/react` in a new project
- **THEN** the command prints `wishem: the folder <absolute path>/product/views/react holds no React view`, writes no file, and ends with exit code 1

#### Scenario: The type Image is an ordinary definition

- **WHEN** the designer or the agent changes or removes the type `Image` of a new project
- **THEN** the change is an ordinary change of a definition file, and `wishem workbench` does not write the type again at the next start
