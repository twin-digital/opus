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
- **THEN** the component diagram shows a relationship from the views to the renderer with the label "Send inputs, read assets [wishem]", and the relationship from the renderer to the client of the hub says that the renderer reads and sends through the ports

#### Scenario: A tool of the page reads a different part

- **WHEN** the product panel reads the part `product` through the output port and sends `product/set-field`, `product/clear-field`, `product/set-entity-enabled`, and `product/set-component-enabled` through the input port
- **THEN** the component diagram shows the product panel as a component with its relationship to the client of the hub, which names the field inputs and the inputs of the flag `enabled`, and its relationship to the catalog

#### Scenario: The product panel reads the model of its select

- **WHEN** the product panel reads the part `product` or the part `store`, as the select `Model` gives, and sends the field inputs and the inputs of the flag `enabled` to the store of that part (`product/<operation>` or `store/<operation>`)
- **THEN** the relationship from the product panel to the client of the hub names the parts `product` and `store`, and the text and the alt text of the document say that the select `Model` gives the part and the store

#### Scenario: A view draws an image

- **WHEN** a view gets the component of an asset and the URL of its bytes through the prop `wishem`, and the renderer gets the URL from the port
- **THEN** the label of the relationship from the views to the renderer names the read of assets, the text of the renderer says that it gives a view the components of assets and the URLs of bytes, and the document says that the browser gets the bytes of an image from the address of the page

#### Scenario: The product panel imports files

- **WHEN** the product panel gets thumbnails with `bytesUrl`, posts files to `/import`, and sends `product/add-asset` through the input port
- **THEN** the component diagram shows a relationship from the product panel to the workbench process with the label "Gets thumbnails, sends imported files [HTTP]", the relationship from the product panel to the client of the hub names `add-asset`, and the row of the product panel names the assets section

#### Scenario: The Packages panel reads the part packages

- **WHEN** the Packages tool reads the parts `packages`, `code`, and `product-code` through the output port, and sends `packages/add`, `packages/remove`, and `packages/install` through the input port
- **THEN** the component diagram shows the Packages panel as a component with its relationship to the client of the hub, which names the three inputs, and its relationship to the catalog, and the text of the page says that the page has eleven components

#### Scenario: The Settings panel reads the secret routes

- **WHEN** the Settings tool gets `GET /@wishem/secrets`, and sends `PUT` and `DELETE` for a secret
- **THEN** the component diagram shows the Settings panel as a component with the relationship to the workbench process "Gets the names, sets and removes secrets [HTTP]" and the relationship to the catalog, the row of the Settings panel says that it never shows a value, the text of the page says that the page has twelve components, and the alt text names the Settings panel

## ADDED Requirements

### Requirement: The diagrams show the secret store

The container diagram SHALL show the container "Secret store [file]" outside each project, with a relationship from the workbench process "Reads and writes the secrets [file system]" and a relationship from the designer "Edits [text editor]". The component diagram of the workbench process SHALL show the secret store outside the boundary and a relationship from the Vite development server to it with the same label.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Secret store", the two relationships, and a row that says that the store is one file of the user outside each project, with the mode 0600, and that no process gives a value to the page, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The component diagram of the workbench process

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** the row of the Vite development server names the routes `/@wishem/secrets`, and the diagram shows the relationship to the secret store

### Requirement: The entity diagram of the secret store

The architecture document SHALL hold an entity diagram of the secret store, in `nodejs/wishem/docs/architecture/entities-secret-store-light.svg` and `entities-secret-store-dark.svg`. It SHALL show the entity `Secret` with the primary key `name`. The text next to the diagram SHALL say that the field `value` holds the secret.

#### Scenario: The secrets

- **WHEN** the secret store holds the secrets of a user
- **THEN** the entity diagram shows `Secret`, and the text says that one file holds each secret, that the file is outside each project, and that no model, record, or joined state holds a value

#### Scenario: A change adds an entity to the secret store

- **WHEN** a change adds a kind of record to the secret store
- **THEN** the entity diagram of the secret store shows the new entity, its keys, and its relationships
