# Spec Delta

## ADDED Requirements

### Requirement: The type Values gives a string for a bytes field and for an asset field

The member of `Values` for a `bytes` field SHALL be a string, the content hash. The member for an `asset` field SHALL be a string, the ID of an asset. The member `wishem` of `Props` SHALL take these strings in `setField`.

#### Scenario: A hash for a bytes field

- **WHEN** a view calls `wishem.setField('bytes', 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')`, and `bytes` is a `bytes` field
- **THEN** the type check of the package passes

#### Scenario: A number for an asset field

- **WHEN** a view calls `wishem.setField('image', 7)`, and `image` is an `asset` field
- **THEN** the type check of the package fails

## MODIFIED Requirements

### Requirement: The type of a member follows the type of its field

The member of a `string`, `number`, or `boolean` field SHALL be a value of that TypeScript type or no value. The member of a `bytes` field and of an `asset` field SHALL be a string or no value. The member of a `reference` field SHALL be a React node. The member of a `reference-list` field SHALL be a read-only list of React nodes or no value. The file SHALL import a type only when a member uses it.

#### Scenario: A component type with each field type

- **WHEN** the definition has the fields `Title` (`string`), `Points` (`number`), `Done` (`boolean`), `Next` (`reference`), and `Steps` (`reference-list`)
- **THEN** `Props` has `title: string | undefined`, `points: number | undefined`, `done: boolean | undefined`, `next: ReactNode`, and `steps: readonly ReactNode[] | undefined`

#### Scenario: A view that uses a number as text

- **WHEN** a view gives the prop `points` of a number field to a function that takes only a string
- **THEN** the type check of the package fails

#### Scenario: A list of references with no other reference

- **WHEN** the only field of the definition that is not a `string` has the type `reference-list`
- **THEN** the file imports the type `ReactNode` from `react`

#### Scenario: A bytes field and an asset field

- **WHEN** the definition has the fields `Bytes` (`bytes`) and `Image` (`asset`)
- **THEN** `Props` has `bytes: string | undefined` and `image: string | undefined`, and the file does not import `ReactNode`
