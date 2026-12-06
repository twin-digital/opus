# Spec Delta

## ADDED Requirements

### Requirement: The image of each item of a list is a hash of the model

For the byte storage, the image of each item of an `image-list` value SHALL be a hash of the model, by the rules of a `bytes` value of an entity: the first part of the byte index holds its entry, a start reads its bytes from the hidden store, a start with no bytes for it fails, and a read of `state.json` adds its entry before the `replace-model` input.

#### Scenario: A restart with a list of images

- **WHEN** the workbench model holds an entity whose `images` names `H2`, only `.wishem/blobs/H2` holds its bytes, and the workbench starts
- **THEN** the part `bytes` holds the entry of `H2`, and `GET /bytes/H2` at the address of the page gives its bytes

#### Scenario: No bytes for an item

- **WHEN** an item of `state.json` names `H4`, and neither `.wishem/blobs/` nor `assets/` holds bytes with the hash `H4`
- **THEN** the construct does not start, and the problem names the entity, the component, the field, and `H4`, with the source `state.json`

#### Scenario: A hand edit of an item

- **WHEN** a construct runs, `.wishem/blobs/` holds `H3`, the byte index has no entry for `H3`, and a person changes the image of an item in `state.json` to `H3`
- **THEN** the record holds `bytes/add` for `H3` and then `store/replace-model`

### Requirement: An item image has no asset file

The storage subsystem SHALL keep no asset file and no entry of `asset-files.json` for the image of an item of an `image-list` value, of an entity or of an asset. Its bytes SHALL be in the hidden store.

#### Scenario: A list of images of an asset

- **WHEN** an input sets an `image-list` field of a component of an asset to a list with the image `H2`, and no `bytes` value names `H2`
- **THEN** no file in `assets/` holds the bytes of `H2`, `asset-files.json` names no value for `H2`, and `.wishem/blobs/H2` holds them
