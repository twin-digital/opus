## MODIFIED Requirements

### Requirement: The entity diagram of the hidden byte store

The architecture document SHALL hold an entity diagram of the hidden byte store, in `nodejs/wishem/docs/architecture/entities-byte-store-light.svg` and `entities-byte-store-dark.svg`. The diagram SHALL show each entity of the hidden byte store, its keys, and each relationship with its cardinality. It SHALL apply to the hidden byte store of each model folder.

#### Scenario: The bytes

- **WHEN** the hidden byte store holds the files `blobs/<hash>`
- **THEN** the entity diagram shows `Bytes` with the primary key `hash`, and the text of the document says that a `bytes` value and the image of an item of an `image-list` value each name one `Bytes` record by its hash, that the hidden byte store is a local cache that the `.gitignore` of a project of `wishem new` ignores, and that a start needs no file of it for a hash that an asset file or a byte file holds

#### Scenario: The states of the pipelines

- **WHEN** the pipeline history keeps the states in `.wishem/pipeline-history.json` of the workbench model folder
- **THEN** the entity diagram shows `PipelineState` with the keys `asset` and `key`, and the relationship that a `PipelineState` record names zero or more `Bytes` records by their hashes, and the text of the document says that the file is local, that it holds at most 50 states of each asset, that only the workbench model folder has it, and that a state can name a hash whose file the store no longer has

#### Scenario: A change adds an entity to the hidden byte store

- **WHEN** a change adds a kind of record to the hidden byte store
- **THEN** the entity diagram of the hidden byte store shows the new entity, its keys, and its relationships

#### Scenario: The byte index is not in the diagram

- **WHEN** the byte index is a part of the joined state, and no file holds it
- **THEN** the entity diagram of the hidden byte store shows no entity for the byte index
