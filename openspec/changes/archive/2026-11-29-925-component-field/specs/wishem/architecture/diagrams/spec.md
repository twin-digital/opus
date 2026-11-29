# Spec Delta

## MODIFIED Requirements

### Requirement: The component diagram of the page

The architecture document SHALL hold a C4 component diagram of the page of the workbench, in `nodejs/wishem/docs/architecture/components-page-light.svg` and `components-page-dark.svg`. The diagram SHALL show the parts of the HTML renderer and how a view gets to the renderer.

#### Scenario: A change alters how a view gets to the renderer

- **WHEN** a change adds a part between the view files and the renderer, or removes one
- **THEN** the component diagram shows the parts and their relationships after the change

#### Scenario: A change replaces the client of the page

- **WHEN** a change replaces the part of the page that gets the model from the workbench process
- **THEN** the component diagram shows the new part, its technology, and its relationship to the process

#### Scenario: The renderer reads through a port

- **WHEN** the client of the hub gives the port of each link, and the renderer and the table of views come from `@thrashplay/wishem-renderer-react`
- **THEN** the component diagram shows that the renderer reads the part `store` through the port, and its technology lines name `renderer-react` for the renderer and the table of views

#### Scenario: A view sends an input

- **WHEN** a view sends an input through the prop `wishem`, and the renderer sends it through the input port that the client of the hub gives
- **THEN** the component diagram shows a relationship from the views to the renderer with the label "Send inputs [wishem]", and the relationship from the renderer to the client of the hub says that the renderer reads and sends through the ports

#### Scenario: A tool of the page reads a different part

- **WHEN** the product panel reads the part `product` through the output port and sends `product/set-field`, `product/clear-field`, `product/set-entity-enabled`, and `product/set-component-enabled` through the input port
- **THEN** the component diagram shows the product panel as a component with its relationship to the client of the hub, which names the field inputs and the inputs of the flag `enabled`, and its relationship to the catalog

#### Scenario: The product panel reads the model of its select

- **WHEN** the product panel reads the part `product` or the part `store`, as the select `Model` gives, and sends the field inputs and the inputs of the flag `enabled` to the store of that part (`product/<operation>` or `store/<operation>`)
- **THEN** the relationship from the product panel to the client of the hub names the parts `product` and `store`, and the text and the alt text of the document say that the select `Model` gives the part and the store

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

- **WHEN** a field of the type `asset` holds the ID of an asset
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Asset` with the label "Uses", with the mark "zero or one" at `Asset`, and the mark "zero or more" at `FieldValue`, and the text of the document says that a `bytes` value is a content hash, that a `bytes` value of an asset has an asset file, and that the bytes of each hash are in the hidden byte store

#### Scenario: An asset file holds the current bytes of a value

- **WHEN** the storage subsystem keeps the current bytes of each `bytes` value of an asset as a file in `assets/`, and values with the same hash share one file
- **THEN** the entity diagram shows `AssetFile` with the primary key `path` and the key `hash`, and a relationship from `AssetFile` to `FieldValue` with the label "Holds the bytes of", with the mark "one or more" at `FieldValue` and the mark "zero or one" at `AssetFile`, and the text of the document says that the map `asset-files.json` ties a file to each value, and that the start compares the hash of its bytes with the value in `state.json`

#### Scenario: A field value names a component

- **WHEN** a field of the type `component` holds the ID of a component
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Component` with the label "Names", with the mark "zero or one" at `Component`, and the mark "zero or more" at `FieldValue`, and the text of the document says that the component can be in the product folder for a value of the workbench folder, and that a value that names no component stays in the folder with a warning
