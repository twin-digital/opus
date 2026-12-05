## ADDED Requirements

### Requirement: The member of an asset-list field is a list of strings

The member of an `asset-list` field in `Props` SHALL be a read-only list of strings, the IDs of the assets, or no value. The member of an `asset-list` field in `Values` SHALL be a read-only list of strings. The prop of the field SHALL be the value as it is, and the file SHALL NOT import `ReactNode` for it.

#### Scenario: A view with a list of assets

- **WHEN** the definition has the fields `Title` (`string`) and `Frames` (`asset-list`)
- **THEN** `Props` has `frames: readonly string[] | undefined`, `Values` has `frames: readonly string[]`, and the file does not import `ReactNode`

#### Scenario: One ID for a list of assets

- **WHEN** a view calls `wishem.setField('frames', 'a_00000000-0000-4000-8000-000000000000')`, and `frames` is an `asset-list` field
- **THEN** the type check of the package fails
