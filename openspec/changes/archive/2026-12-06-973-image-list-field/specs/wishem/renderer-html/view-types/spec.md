# Spec Delta

## ADDED Requirements

### Requirement: The member of an image-list field is a list of items

The member of an `image-list` field in `Props` SHALL be a read-only list of items with the item type of a script (`image`, optional `candidate`, and `notes`), or no value. The member in `Values` SHALL be the same list type with no `undefined`. The prop of the field SHALL be the value as it is. The file SHALL NOT import `ReactNode` or a new module for it.

#### Scenario: A view with a list of images

- **WHEN** the definition has the fields `Title` (`string`) and `Images` (`image-list`)
- **THEN** `Props` has `images` with the list type of the items or `undefined`, `Values` has `images` with the list type, and the file does not import `ReactNode`

#### Scenario: A hash for a list of images

- **WHEN** a view calls `wishem.setField('images', 'sha256-…')`, and `images` is an `image-list` field
- **THEN** the type check of the package fails
