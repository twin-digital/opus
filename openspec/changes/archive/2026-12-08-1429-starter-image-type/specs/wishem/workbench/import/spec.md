## MODIFIED Requirements

### Requirement: The type of an imported asset

The component of the new asset SHALL have the first type of the definitions of the product that has a `bytes` field that accepts `image/png`. The hash SHALL be in the first such field of that type. When no type has such a field, the result of each file SHALL be `The product has no component type for PNG images. Make the wish "Add an image type for PNG files", and then import the file again.`, and the page SHALL send no request.

#### Scenario: Two types

- **WHEN** the product has the types `Sound` (accepts `audio/*`), `Image` (accepts `image/*`), and `Icon` (accepts `image/png`), in this order
- **THEN** the component of the new asset has the type `Image`

#### Scenario: No type

- **WHEN** no definition of the product accepts `image/png`
- **THEN** the designer sees the message, and `.wishem/blobs/` has no new file

#### Scenario: A new project

- **WHEN** the designer drops two PNG files on the workbench of a new project
- **THEN** the result of each file is `Imported`, and the component of each new asset has the type `Image` of the new project

#### Scenario: A product with no definition

- **WHEN** the product has no definition, and the designer drops two PNG files
- **THEN** the result of each file is the message, and the page sends no request
