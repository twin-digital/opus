# Spec Delta

## ADDED Requirements

### Requirement: The fixture has an image type

The type `Image` of the product model of the fixture game SHALL have a `bytes` field that accepts `image/*` and the `number` fields `width` and `height`, with the IDs of the type `Image` of a project that `wishem new` writes. A new image asset in a fresh copy SHALL need no change of a component type.

#### Scenario: A new image asset needs no type change

- **WHEN** a consumer reads the product model of a fresh copy and asks the image pipeline for a new image asset
- **THEN** the image pipeline finds the type `Image` as the image type, and it does not refuse with `The product has no image type`

### Requirement: Each slot asset is a named image asset

Each slot asset SHALL have one `Image` component that holds the placeholder of its slot, and one component of the type `Name` whose field `Name` holds the name of its slot. No other asset SHALL have the name of a slot.

#### Scenario: A reader finds a slot asset by its name

- **WHEN** a consumer reads the names of the assets of the product model
- **THEN** each slot of the manifest has exactly one asset with its name, and that asset holds the file `assets/<slot>.png` of the slot

### Requirement: The workbench gives each slot asset its pipeline

The fixture SHALL hold no pipeline. The image pipeline SHALL give each slot asset a pipeline at the start of the workbench, with no change of a component type of the product.

#### Scenario: The start of the workbench

- **WHEN** the image pipeline adopts each slot asset of a fresh copy
- **THEN** each slot asset gets a pipeline with one `File` stage that holds its placeholder, and the component types of the product do not change
