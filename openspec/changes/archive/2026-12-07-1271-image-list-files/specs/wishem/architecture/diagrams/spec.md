## MODIFIED Requirements

### Requirement: The entity diagram of the model folder

The architecture document SHALL hold an entity diagram of the model folder, in `nodejs/wishem/docs/architecture/entities-model-folder-light.svg` and `entities-model-folder-dark.svg`. The diagram SHALL show each entity of the model folder, its keys, and each relationship with its cardinality. The diagram SHALL apply to each model folder: the model folder of the workbench and the product folder have the same entities.

#### Scenario: A change adds an entity to the model folder

- **WHEN** a change adds a kind of record to the model folder, such as a relation between entities
- **THEN** the entity diagram shows the new entity, its keys, and its relationships

#### Scenario: A second model folder with the same schema

- **WHEN** a change adds a store of persisted data that has the layout of a model folder, such as the product folder
- **THEN** the architecture document says that the entity diagram applies to that store, and no second entity diagram exists

#### Scenario: A field value refers to an entity

- **WHEN** a field of the type `reference` holds the ID of an entity, or a field of the type `reference-list` holds a list of entity IDs
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Entity` with the label "Refers to", with the mark "zero or more" at `Entity`, and the mark "zero or more" at `FieldValue`

#### Scenario: A component has an ID of its own

- **WHEN** a component of an entity has an ID with the prefix `c_`, a component type, the flag `enabled`, and a position in the list of its entity, and an entity can have more than one component of one type
- **THEN** the entity diagram shows `Component` with the primary key `id`, the foreign keys `Entity.id` and `ComponentTypeDefinition.id`, and `FieldValue` with the keys `Component.id` and `FieldDefinition.id`, and the text of the document gives the order and the flag `enabled` of an entity and of a component

#### Scenario: An asset has components

- **WHEN** the model folder holds assets, and each component is in the list of one entity or of one asset
- **THEN** the entity diagram shows `Asset` with the primary key `id`, a relationship from `Asset` to `Component` with the mark "zero or one" at `Asset` and "zero or more" at `Component`, the same marks for the relationship from `Entity` to `Component`, and the foreign key `Asset.id` of `Component`

#### Scenario: A field value refers to an asset

- **WHEN** a field of the type `asset` holds the ID of an asset, a field of the type `asset-list` holds a list of asset IDs, or a field of the type `image-list` holds items with a `candidate`
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Asset` with the label "Uses", with the mark "zero or more" at `Asset`, and the mark "zero or more" at `FieldValue`, and the text of the document says that the `candidate` of an item is a use, that a `bytes` value and the image of an item are each a content hash, that the image of an item has no asset file, that a `bytes` value of an asset has an asset file, that the bytes of each hash are in the hidden byte store, that the bytes of an item image and of a `bytes` value of an entity are also in a byte file, and that the model folder of the workbench and the product folder each hold their own assets

#### Scenario: An asset file holds the current bytes of a value

- **WHEN** the storage subsystem keeps the current bytes of each `bytes` value of an asset as a file in `assets/`, and values with the same hash share one file
- **THEN** the entity diagram shows `AssetFile` with the primary key `path` and the key `hash`, and a relationship from `AssetFile` to `FieldValue` with the label "Holds the bytes of", with the mark "one or more" at `FieldValue` and the mark "zero or one" at `AssetFile`, and the text of the document says that the map `asset-files.json` ties a file to each value, and that the start compares the hash of its bytes with the value in `state.json`

#### Scenario: A field value names a component

- **WHEN** a field of the type `component` holds the ID of a component
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Component` with the label "Names", with the mark "zero or one" at `Component`, and the mark "zero or more" at `FieldValue`, and the text of the document says that the component can be in the product folder for a value of the workbench folder, and that a value that names no component stays in the folder with a warning

#### Scenario: A byte file holds the bytes of a value with no asset file

- **WHEN** the storage subsystem keeps the bytes of each item image and of each `bytes` value of an entity as a file in `bytes/`, named by the hash, and values with the same hash share one file
- **THEN** the entity diagram shows `ByteFile` with the primary key `hash`, and a relationship from `ByteFile` to `FieldValue` with the label "Holds the bytes of", with the mark "one or more" at `FieldValue` and the mark "zero or one" at `ByteFile`, and the text of the document says that git keeps `bytes/`, that the file holds only the hashes that the current model needs, and that no person edits it

### Requirement: The entity diagram of the hidden byte store

The architecture document SHALL hold an entity diagram of the hidden byte store, in `nodejs/wishem/docs/architecture/entities-byte-store-light.svg` and `entities-byte-store-dark.svg`. The diagram SHALL show each entity of the hidden byte store, its keys, and each relationship with its cardinality. It SHALL apply to the hidden byte store of each model folder.

#### Scenario: The bytes

- **WHEN** the hidden byte store holds the files `blobs/<hash>`
- **THEN** the entity diagram shows `Bytes` with the primary key `hash`, and the text of the document says that a `bytes` value and the image of an item of an `image-list` value each name one `Bytes` record by its hash, that the hidden byte store is a local cache that the `.gitignore` of a project of `wishem new` ignores, and that a start needs no file of it for a hash that an asset file or a byte file holds

#### Scenario: A change adds an entity to the hidden byte store

- **WHEN** a change adds a kind of record to the hidden byte store
- **THEN** the entity diagram of the hidden byte store shows the new entity, its keys, and its relationships

#### Scenario: The byte index is not in the diagram

- **WHEN** the byte index is a part of the joined state, and no file holds it
- **THEN** the entity diagram of the hidden byte store shows no entity for the byte index
