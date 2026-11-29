# Spec Delta

## ADDED Requirements

### Requirement: A change of the definitions is written to the definitions folder

When the hub applies an input after which the definitions of the store differ from the definitions that were last read from or written to the `definitions` folder, the storage subsystem SHALL write the changed and the added definitions, SHALL remove the file of each removed definition, and SHALL write `state.json` when the entities differ. A rewind SHALL be such an input. The storage subsystem SHALL make the `definitions` folder when it does not exist.

#### Scenario: A new component type and an entity that uses it

- **WHEN** an input subsystem sends `store/add-component-type` with the component type `Flicker`, and then `store/add-entity` with an entity that has a `Flicker` component
- **THEN** `definitions` holds a file for `Flicker`, `state.json` holds the new entity, and a new start of the construct from the model folder gives the same definitions and entities as the part `store`, with no regard to the order of the definitions

#### Scenario: A new field

- **WHEN** an input subsystem sends `store/add-field` that adds the field `alpha` to the component type of the file `definitions/color.json`
- **THEN** `definitions/color.json` holds the component type with the fields `color` and `alpha`, and no other file in `definitions` changes

#### Scenario: A removed component type

- **WHEN** an input subsystem sends `store/remove-component-type` for a component type with no component
- **THEN** the file of that component type is no longer in `definitions`

#### Scenario: A rewind removes the file of an added component type

- **WHEN** an input added the component type `Flicker` and its file was written, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** the file of `Flicker` is no longer in `definitions`

#### Scenario: A rewind restores a definition file

- **WHEN** an input changed the label of the component type in `definitions/color.json` from `Color` to `Tint` and the file was written, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** `definitions/color.json` holds the label `Color` again

### Requirement: The storage subsystem writes in an order that keeps the model folder correct

The storage subsystem SHALL write the files of a job in this order: the files of the added definitions and of the changed definitions that remove no field; then `state.json` when the entities differ; then the files of the changed definitions that remove a field, and the removal of the file of each removed definition. The model folder SHALL give a correct model after each write. A read of the model folder between two writes of the same job SHALL send no input and SHALL cause no problem line.

#### Scenario: A field that is removed with its values

- **WHEN** an input subsystem sends `store/remove-field` for a field that has a value, and a read of the model folder happens after the first write of the job
- **THEN** `state.json` is written before `definitions/color.json`, the read gives a correct model, the record holds no `replace-model` input with the source `files`, and the terminal shows no problem line

#### Scenario: A component type that is removed with its components

- **WHEN** an input subsystem sends `store/replace-model` that removes a component type and the components of that type, and a read of the model folder happens after the first write of the job
- **THEN** `state.json` is written before the file of the component type is removed, the read gives a correct model, the record holds no `replace-model` input with the source `files`, and the terminal shows no problem line

#### Scenario: A change that adds and removes

- **WHEN** an input subsystem sends `store/replace-model` that adds the component type `Flicker` with an entity, and removes the field `color` of `Color` with its values
- **THEN** the file of `Flicker` is written first, `state.json` second, and `definitions/color.json` last, and each folder between two writes gives a correct model

#### Scenario: A stop between two writes

- **WHEN** the storage subsystem has written the first file of a job of a removal, and the process stops before the next write
- **THEN** a new start of the construct from the model folder does not fail

### Requirement: The names and the form of the definition files that the storage subsystem writes

A definition that has a file SHALL keep that file. A new definition SHALL be written to `definitions/<ID>.json`. Each file SHALL hold one JSON object with the keys `id`, `label`, and `fields`, with an indent of two spaces and a final newline. Each write SHALL replace the file in one step, so that a reader never gets part of the file.

#### Scenario: A definition with a file name that is not its ID

- **WHEN** the component type `ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34` is in `definitions/app-bar.json`, and an input changes its label
- **THEN** `definitions/app-bar.json` holds the new label, and no file `definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json` exists

#### Scenario: A new definition

- **WHEN** an input adds the component type `ct_0c6a3d41-5b2e-4f7a-9d18-3e4b5a6c7d80`
- **THEN** `definitions/ct_0c6a3d41-5b2e-4f7a-9d18-3e4b5a6c7d80.json` holds it

### Requirement: The storage subsystem compares the definitions with no order

The storage subsystem SHALL compare two lists of definitions by the IDs: the lists are equal when each ID of one list has an equal definition in the other list. The order of the definitions in a model folder SHALL be the order of the names of their files. When a read of the model folder gives the definitions of the store in a different order, the storage subsystem SHALL keep the order of the store and SHALL send no input for the definitions.

#### Scenario: A read after a new definition file

- **WHEN** an input added a component type at the end of the definitions, and the read that the watch starts gives it at a different position
- **THEN** the record of the hub holds no `replace-model` input after the input that added the component type, and the part `store` keeps its order

## MODIFIED Requirements

### Requirement: A change of the entities is written to state.json

When the hub applies an input after which the entities of the store differ from the entities that were last read from or written to `state.json`, and the store has the definitions of the disk, the storage subsystem SHALL write the entities to `state.json`. A rewind SHALL be such an input. The file SHALL hold one JSON object with the key `entities`, with an indent of two spaces and a final newline. The write SHALL replace the file in one step, so that a reader never gets part of the file.

#### Scenario: An input sets a title

- **WHEN** the construct runs for the base workbench, and an input subsystem sends `store/set-field` that sets the title of the app bar to `Hello`
- **THEN** `state.json` holds the title `Hello`, and a new read of the model folder gives the same model as the part `store`

#### Scenario: Two inputs in a short time

- **WHEN** an input subsystem sends two `store/set-field` inputs, one directly after the other
- **THEN** `state.json` holds the value of the second input after the writes end

#### Scenario: A change of a definition only

- **WHEN** the store applies a `replace-model` input that changes only a label of a component type
- **THEN** the storage subsystem writes the file of that definition, and does not write `state.json`

#### Scenario: The construct stops directly after an input

- **WHEN** an input sets a title, and the construct stops before the write starts
- **THEN** `state.json` holds the new title when the stop is complete

#### Scenario: A rewind before a change of the title

- **WHEN** an input sets the title to `Hello`, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** `state.json` holds the title before `Hello` after the write ends

#### Scenario: A rewind makes the definitions of the store equal to the files

- **WHEN** the `definitions` folder is read-only, an input changed a label of a component type in the store, so that the write of `state.json` waits, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** the terminal shows the line that says that the definitions are equal again, and `state.json` holds the entities of the store

#### Scenario: A rewind makes the definitions of the store different from the files

- **WHEN** a person changed a definition file and the store followed it, and then an input subsystem sends `hub/rewind` with the sequence number before that change
- **THEN** the storage subsystem writes the definition of the store to that file, so that the file holds the definition before the hand edit, and the terminal shows no line that names `definitions` and `state.json`

#### Scenario: An input that does not change the store

- **WHEN** the hub applies an input after which the part `store` is the same object as before
- **THEN** the storage subsystem does not write `state.json`

### Requirement: A write of the model folder does not come back as a change

After the storage subsystem writes `state.json` or a definition file, the read that the watch starts SHALL NOT cause one more write. A read of the model folder whose content is equal to the content that was last read or written SHALL send no input. A part of the folder that did not change since the last read or write SHALL NOT replace the same part of the store.

#### Scenario: The watch sees the write

- **WHEN** an input sets a title, and the storage subsystem writes `state.json`
- **THEN** `state.json` is written one time, and the record of the hub holds no `replace-model` input after the input that set the title

#### Scenario: The watch sees the write of a definition file

- **WHEN** an input adds a field, and the storage subsystem writes the definition file
- **THEN** the file is written one time, and the record of the hub holds no `replace-model` input after the input that added the field

#### Scenario: A file is saved with no change

- **WHEN** a person saves `state.json` with the content that it holds
- **THEN** the record of the hub holds no new input

#### Scenario: A full model that is equal

- **WHEN** an input subsystem sends `store/replace-model` with a model that is equal to the part `store`
- **THEN** the storage subsystem does not write `state.json`

#### Scenario: A read that started before an input

- **WHEN** a read of the model folder starts, an input sets a title before the read ends, and `state.json` did not change on the disk
- **THEN** the part `store` keeps the new title, and `state.json` holds the new title after the write

### Requirement: The process reports a write that fails

When a write of `state.json` or of a definition file fails, or a removal of a definition file fails, the process SHALL print a line that names the file and the reason, SHALL continue to run, and SHALL keep the state of the store. The next change of the entities or of the definitions SHALL start a new write.

#### Scenario: The folder cannot be written

- **WHEN** the model folder is read-only, and an input sets a title
- **THEN** the terminal shows a line that names `state.json`, and the part `store` holds the new title

#### Scenario: The definitions folder cannot be written

- **WHEN** the `definitions` folder is read-only, and an input adds a field to the component type of `definitions/color.json`
- **THEN** the terminal shows a line that names `definitions/color.json`, and the part `store` holds the new field

### Requirement: The model folder that the process writes always starts

While the definitions of the store differ from the definitions that were last read from or written to the `definitions` folder, the storage subsystem SHALL NOT write `state.json`. Thus each model folder that the process writes gives a correct model, and a new start from it does not fail. This difference occurs only when a write of a definition file fails.

#### Scenario: A new component type and an entity that uses it

- **WHEN** a client of the link sends `store/replace-model` with a new component type and an entity that has a component of that type
- **THEN** the part `store` holds the new model, `definitions` holds a file for the new component type, `state.json` holds the new entity, and a new start of the construct from the model folder does not fail

#### Scenario: A new component type, then an entity that uses it

- **WHEN** an input subsystem sends `store/replace-model` that adds only a component type, and then sends `store/add-entity` with an entity that has a component of that type
- **THEN** `definitions` holds a file for the new component type before `state.json` holds the new entity

#### Scenario: A new field, then a value for it

- **WHEN** an input subsystem sends `store/add-field` that adds a field to an existing component type, and then sends `store/set-field` for that field
- **THEN** the definition file holds the field, and `state.json` holds the value

#### Scenario: A failed write of a definition file

- **WHEN** the `definitions` folder is read-only, an input subsystem sends `store/add-component-type`, and then sends `store/add-entity` with an entity that has a component of that type
- **THEN** `state.json` does not change, and a new start of the construct from the model folder does not fail

#### Scenario: A removed component type

- **WHEN** an input subsystem sends `store/replace-model` that removes a component type and its components from each entity
- **THEN** the file of that component type is no longer in `definitions`, and `state.json` holds the entities with no component of that type

### Requirement: The process reports definitions that the model folder does not hold

When the definitions of the store become different from the definitions that were last read from or written to the `definitions` folder, because a write of a definition file failed, the process SHALL print one line that names `definitions` and `state.json`. While the difference continues, the process SHALL NOT print that line again. When the definitions become equal again, the process SHALL print one line that names `definitions`.

#### Scenario: Two inputs while the definitions differ

- **WHEN** the `definitions` folder is read-only, an input subsystem sends `store/replace-model` that changes a label of a component type, and then sends `store/set-field` that sets a title
- **THEN** the terminal shows the line that names `definitions` and `state.json` one time

#### Scenario: A second difference

- **WHEN** the `definitions` folder is read-only, and the definitions of the store differ, become equal again, and then differ again
- **THEN** the terminal shows the line that names `definitions` and `state.json` two times, and the line for equal definitions one time

#### Scenario: A change of a definition that is written

- **WHEN** the `definitions` folder can be written, and an input changes a label of a component type
- **THEN** the terminal shows no line that names `definitions` and `state.json`

### Requirement: The entities are written when the definitions are equal again

When the definitions of the store become equal to the definitions that were last read from or written to the `definitions` folder, and the entities of the store differ from the entities that were last read from or written to `state.json`, the storage subsystem SHALL write the entities to `state.json`. This SHALL occur when an input makes the definitions equal, when a read of the model folder makes them equal, and when a write of the definition files succeeds again.

#### Scenario: An input puts back the definitions of the disk

- **WHEN** the `definitions` folder is read-only, the definitions of the store differ and an input set a title, and then an input subsystem sends `store/replace-model` with the definitions of the disk and the entities of the store
- **THEN** `state.json` holds the new title

#### Scenario: A person adds the definition file

- **WHEN** the `definitions` folder was read-only, a client of the link added a component type and an entity that uses it, and then a person adds a definition file for that component type, so that the definitions on the disk are equal to the definitions of the store
- **THEN** the record of the hub holds no new input, `state.json` holds the new entity, and a new start of the construct from the model folder does not fail

#### Scenario: The folder can be written again

- **WHEN** the `definitions` folder was read-only, an input added a component type, and then the folder can be written and an input sets a title
- **THEN** `definitions` holds the file of the component type, and `state.json` holds the new title

### Requirement: The process reports a stop that loses changes

When the construct stops while the definitions of the store differ from the definitions that were last read from or written to the `definitions` folder, the process SHALL print one line that says that the model folder does not hold the last changes of the store.

#### Scenario: A stop after a change of a definition

- **WHEN** the `definitions` folder is read-only, an input subsystem sends `store/replace-model` that changes a label of a component type, and the construct stops
- **THEN** the terminal shows the line for the stop one time, and `state.json` and the files in `definitions` do not change

#### Scenario: A stop with equal definitions

- **WHEN** an input sets a title, and the construct stops
- **THEN** the terminal does not show the line for the stop

### Requirement: A storage subsystem keeps one store

A storage subsystem SHALL keep one model folder for one store, which its options name by the ID. It SHALL send its `replace-model` inputs to that store, SHALL read the entities and the definitions of that store, and SHALL compare them with its own folder. The default ID SHALL be `store`. Each rule of this capability SHALL apply to each storage subsystem alone.

#### Scenario: Two storage subsystems on one hub

- **WHEN** a hub has the stores `store` and `product`, and each one has its own storage subsystem and folder
- **THEN** a hand edit of the `state.json` of the product folder sends one `product/replace-model` input, and no `store/replace-model` input

#### Scenario: A hold of one storage subsystem

- **WHEN** the `definitions` folder of the product is read-only, an input subsystem sends `product/replace-model` that changes a label of a component type of the product, and then `store/set-field` sets the title of the app bar
- **THEN** the `state.json` of the product folder does not change, and the `state.json` of the model folder holds the new title

### Requirement: Each line about the product model names the product

Each problem and each warning of a file of the product folder SHALL name the absolute path of that file. Each other line of the storage subsystem of the product SHALL start with `wishem: product: `. The lines of the storage subsystem of the store `store` SHALL not change.

#### Scenario: A file of the product that is saved in part

- **WHEN** the construct runs, and the `state.json` of the product folder `/tmp/a4-product` is saved with text that is not valid JSON
- **THEN** the terminal shows a line that starts with `wishem: problem in /tmp/a4-product/state.json: the text is not valid JSON`, and the line `wishem: product: the last correct model stays`

#### Scenario: A hold of the product

- **WHEN** the `definitions` folder of the product is read-only, and an input subsystem sends `product/replace-model` that changes a label of a component type of the product
- **THEN** the terminal shows `wishem: product: the definitions of the store differ from the files in definitions, so state.json is not written`

#### Scenario: A stop with a hold of the product

- **WHEN** the definitions of the store `product` differ from the files of the product folder, and the construct stops
- **THEN** the terminal shows `wishem: product: the process stops, and the model folder does not hold the last changes of the store`

#### Scenario: A warning of a definition file of the product

- **WHEN** the construct runs, and a person adds the file `definitions/b.json` to the product folder `/tmp/a4-product` with the label of the component type in `definitions/a.json` and a different ID
- **THEN** the terminal shows a line that starts with `wishem: warning in /tmp/a4-product/definitions/b.json: `, and no line that starts with `wishem: product: warning`

## REMOVED Requirements

### Requirement: The storage subsystem writes no definition file

**Reason**: The tools `addComponentType`, `addField`, `removeField`, and `removeComponentType` of the agent change the definitions through the hub (#870, #577). A change of the definitions that the storage subsystem does not write is lost at the next start, and it holds each later write of `state.json`.

**Migration**: The storage subsystem writes the definition files (the requirement "A change of the definitions is written to the definitions folder"). A hand edit of a definition file is read as before.
