## ADDED Requirements

### Requirement: The tool listPictureVersions gives the versions of a picture

The tool `listPictureVersions` SHALL take `target`, `asset`, and optional `component` and `field`. With no `component` and no `field`, it SHALL use the picture of the asset: the first `bytes` field that accepts an image, in the order of the components and of their fields. It SHALL give the versions of that value, newest first, each with `hash`, `at`, `current`, and the media type, width, and height of the hash or `missing: true`. It SHALL send no input of the wish. It is read only.

#### Scenario: The versions of the hero

- **WHEN** a client calls `listPictureVersions` with the target `product` and the asset `hero`, whose list holds `H2` (now) and `H1`
- **THEN** the result holds `H2` with `current` `true` and `H1` with `current` `false`, and the record holds no input of the wish

#### Scenario: An asset with no picture

- **WHEN** a client calls `listPictureVersions` for an asset with no `bytes` value in a field that accepts an image, and with no `component` and no `field`
- **THEN** the result is an error result that names the argument `asset` and says that the asset has no picture

#### Scenario: Only one of component and field

- **WHEN** a client calls `listPictureVersions` with `component` and no `field`
- **THEN** the result is an error result that names the argument `field`

### Requirement: The tool restorePictureVersion restores a version

The tool `restorePictureVersion` SHALL take `target`, `asset`, `hash`, and optional `component` and `field`, with the same choice of the value as `listPictureVersions`. It SHALL send one `<store>/set-field` input of the wish with the hash, and SHALL give the result of the store. It SHALL refuse, with no input, a hash that is not in the list of the value and a hash whose bytes are missing. The undo of the wish SHALL remove the restore.

#### Scenario: A restore

- **WHEN** a client calls `restorePictureVersion` with the asset `hero` and the hash `H1` of its list
- **THEN** the hub applies one `product/set-field` input with the hash `H1` and the source of the wish

#### Scenario: A hash that is not in the list

- **WHEN** a client calls `restorePictureVersion` with a hash that the list of the value does not hold
- **THEN** the result is an error result that names the argument `hash`, and the record holds no new input

#### Scenario: Missing bytes

- **WHEN** a client calls `restorePictureVersion` with a hash of the list whose bytes the hidden store does not hold
- **THEN** the result is an error result that says that the bytes of the version are missing, and the record holds no new input

#### Scenario: The undo of the wish

- **WHEN** a wish restored `H1` on `hero`, and the designer undoes the wish
- **THEN** the value of `hero` has the hash that it had before the wish
