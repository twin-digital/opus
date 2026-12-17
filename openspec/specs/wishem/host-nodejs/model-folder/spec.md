# wishem/host-nodejs/model-folder Specification

## Purpose

Defines how a Node.js process stores a Wishem model as files in a model folder: how the storage subsystem changes those files into the model data that the store validates, how the store follows changes to the files, and how a change of the entities is written to `state.json`.

## Requirements

### Requirement: Model folder layout

A model folder SHALL hold a `definitions` folder and a `state.json` file. Each `.json` file in `definitions` SHALL hold one component type. `state.json` SHALL hold an object with the key `entities`, the list of the entities, and MAY hold the key `assets`, the list of the assets. A file in `definitions` that does not end in `.json` SHALL be ignored.

#### Scenario: A model with one component type and one entity

- **WHEN** a model folder holds `definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json` and `state.json`
- **THEN** the model data has the component type of that file in `definitions`, and the entities of `state.json` in `entities`

#### Scenario: No state file

- **WHEN** a model folder has no `state.json`
- **THEN** the folder gives no model, and the problem names the missing file

#### Scenario: No definitions

- **WHEN** a model folder has no `definitions` folder, or the folder is empty
- **THEN** the model data has no component types, and this is not a problem

#### Scenario: A file that is not a definition

- **WHEN** `definitions` holds a file with the name `notes.txt`
- **THEN** the file is ignored

#### Scenario: The folder does not exist

- **WHEN** the path of the model folder does not exist
- **THEN** the folder gives no model, and the problem names the path

#### Scenario: A state file with assets

- **WHEN** `state.json` holds the keys `entities` and `assets`
- **THEN** the model data has the entities of `state.json` in `entities` and the assets of `state.json` in `assets`

### Requirement: The name of a definition file has no meaning

The ID of a component type SHALL come only from the `id` in its definition file. The host SHALL NOT use the name of the file as an ID or as a label. A change to a label SHALL NOT need a change to a file name.

#### Scenario: A file name that is different from the ID

- **WHEN** a definition file has the name `app-bar.json` and holds the ID `ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34`
- **THEN** the component type has the ID `ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34`

#### Scenario: A label changes

- **WHEN** the label in a definition file changes from `AppBar` to `Header`
- **THEN** the name of the file and the content of `state.json` do not change

### Requirement: Files that are not valid JSON

When `state.json` or a definition file is not valid JSON, the folder SHALL give no model, and the problem SHALL name the file.

#### Scenario: A file that is saved in part

- **WHEN** `state.json` holds text that is not valid JSON
- **THEN** the folder gives no model, and the problem names `state.json`

### Requirement: A problem names its file

When the model data from a folder is not correct, each problem that comes from one file SHALL name that file. When the model data from a folder is correct, each warning that comes from one file SHALL name that file.

#### Scenario: A field type that is not known

- **WHEN** a definition file declares a field with the type `number`
- **THEN** the problem names that definition file

#### Scenario: A component type that is not defined

- **WHEN** an entity in `state.json` uses a component type that no definition file declares
- **THEN** the problem names `state.json`

#### Scenario: Two definition files with the same label

- **WHEN** the definition files `definitions/a.json` and `definitions/b.json` of the model folder have the label `AppBar` and different IDs
- **THEN** the terminal shows a line that starts with `wishem: warning in definitions/b.json:` and holds the text of the warning, and the model is correct

#### Scenario: A problem of an asset

- **WHEN** an asset in `state.json` has a `bytes` field with a value that is not a content hash
- **THEN** the problem names `state.json`

### Requirement: The store follows the model files

The storage subsystem SHALL watch `state.json` and the `definitions` folder. After `state.json` or a file of `definitions` changes, is added, or is removed, the storage subsystem SHALL read the model folder again and SHALL send the model to the store as one `replace-model` input. A restart of the process SHALL NOT be necessary. A change of an asset file SHALL follow `wishem/host-nodejs/byte-storage`.

#### Scenario: A hand edit to the authored state

- **WHEN** the construct runs, and a person changes the title in `state.json` from `Wishem` to `Wishem workbench` and saves the file
- **THEN** the part `store` of the joined state holds `Wishem workbench`, in less than 2 seconds

#### Scenario: A hand edit to a definition

- **WHEN** the construct runs, and a person changes the label of a component type in its definition file
- **THEN** the part `store` holds the new label

#### Scenario: A new definition file

- **WHEN** the construct runs, and a person adds a correct definition file to `definitions`
- **THEN** the part `store` holds the new component type

#### Scenario: A save through a temporary file

- **WHEN** an editor saves `state.json` as a temporary file and then renames it to `state.json`
- **THEN** the part `store` holds the new content

#### Scenario: The source of the input

- **WHEN** a person saves a change to `state.json`
- **THEN** the record of the hub holds one `store/replace-model` input with the source `files`

#### Scenario: A write in the hidden store

- **WHEN** the storage subsystem writes a file in `.wishem/`
- **THEN** the storage subsystem sends no input for it, and does not read `state.json` again

### Requirement: The last correct model stays

When the model files are not correct during a run, the storage subsystem SHALL send no input, the store SHALL keep the last correct model, and the process SHALL continue to run. When the files are correct again, the store SHALL hold the new model.

#### Scenario: A file that is saved in part

- **WHEN** the construct runs and `state.json` is saved with text that is not valid JSON
- **THEN** the part `store` does not change, and the record of the hub holds no new input

#### Scenario: The file is corrected

- **WHEN** `state.json` was not correct, and a person saves a correct `state.json`
- **THEN** the part `store` holds the new content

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
- **THEN** the storage subsystem writes the definition of the store to that file, so that the file holds the definition before the hand edit, and keeps a copy of the hand edit as the requirement "A write keeps the hand edit that it replaces" says

#### Scenario: An input that does not change the store

- **WHEN** the hub applies an input after which the part `store` is the same object as before
- **THEN** the storage subsystem does not write `state.json`

### Requirement: A write loses no save of a person

The storage subsystem SHALL write or remove `state.json` and each definition file, and SHALL write each asset file, only when the file holds the text or the bytes that the storage subsystem last read from or wrote to it. Otherwise it SHALL leave the file, print one line, and read the model folder again, so that the saved version becomes an input.

When `asset-files.json` or an asset file to remove holds different content, the storage subsystem SHALL keep that content in `.wishem/replaced/<time>-<4 hex>/` and SHALL write or remove the file. It SHALL try at most three times. When a person saves the file at each try, it SHALL leave the file and print one line. When an asset file to remove is a symbolic link, it SHALL remove the link and SHALL leave the target.

The storage subsystem SHALL write and remove a byte file with no such check (`wishem/host-nodejs/byte-storage`).

#### Scenario: A save between the plan and the write of state.json

- **WHEN** a person saves `state.json` after the storage subsystem plans its write and before the write replaces the file
- **THEN** `state.json` holds the version of the person, the storage subsystem does not overwrite it, and the version becomes an input

#### Scenario: A save between the plan and the write of a definition file

- **WHEN** a person saves a definition file after the storage subsystem plans its write and before the write replaces the file
- **THEN** the file holds the version of the person, and the storage subsystem does not overwrite it

#### Scenario: The commit step

- **WHEN** the storage subsystem writes or removes a model file or an asset file, or writes `asset-files.json`
- **THEN** it uses the commit step of the code storage (`wishem/host-nodejs/code-storage`): for a write, it keeps a second name of the file with a hard link, compares that file with the last text or hash, and renames the new file over the path, so that the path always has a whole file; for a removal, it moves the file aside and compares it; when the path has a newer file than the kept file, the kept file goes to `.wishem/replaced/` with one line that names it

#### Scenario: A save of an asset file between the plan and the write

- **WHEN** a person saves an asset file after the storage subsystem plans its write and before the write replaces the file
- **THEN** the file holds the version of the person, the storage subsystem reads the file again, and the store holds the bytes of the person; later write jobs go on

#### Scenario: A save of asset-files.json between the plan and the write

- **WHEN** a person saves `asset-files.json` once after the storage subsystem plans its write and before the write replaces the file
- **THEN** `asset-files.json` holds the map of the storage subsystem, `model/asset-files.json` in the replaced folder holds the version of the person, and the terminal shows the line that names the copy

#### Scenario: A save of an asset file between the plan and the removal

- **WHEN** a person saves an asset file after the storage subsystem plans its removal and before the removal
- **THEN** the file is removed, `assets/<name>` in the replaced folder holds the version of the person, and the terminal shows the line that names the copy

#### Scenario: A byte file

- **WHEN** the storage subsystem writes or removes a byte file (`wishem/host-nodejs/byte-storage`)
- **THEN** it does not compare the file with the bytes that it last read from or wrote to it, and it keeps no copy in `.wishem/replaced/`

### Requirement: A write waits for a file that is not valid

While a model file that a person edited is not valid, the storage subsystem SHALL NOT overwrite it. When a write stops for that file, the storage subsystem SHALL print the line `wishem: saves wait until <file> is fixed` once.

#### Scenario: An invalid state.json

- **WHEN** a person saves a `state.json` that is not valid, and an input changes the store
- **THEN** `state.json` stays as the person saved it, and the terminal shows the line for `state.json` once

#### Scenario: An invalid definition file

- **WHEN** a person saves a definition file that is not valid, and an input changes that definition in the store
- **THEN** the file stays as the person saved it, and the terminal shows the line for that file once

### Requirement: A read keeps the model changes that it replaces

When a read of the model folder replaces a part of the store that the model files do not hold yet, the storage subsystem SHALL keep that part in `.wishem/replaced/<time>-<4 hex>/model/` and print one line that names the folder.

#### Scenario: A file is fixed after a write waited

- **WHEN** a write waited for an invalid `state.json`, and the person saves a valid `state.json` with different entities
- **THEN** the store holds the entities of the file, `model/state.json` in the replaced folder holds the entities that were not saved, and the terminal shows the line that names the folder

#### Scenario: A definition file is fixed after a write waited

- **WHEN** a write waited for an invalid definition file, and the person saves a valid file with a different definition
- **THEN** `model/definitions/<id>.json` in the replaced folder holds the definition that was not saved

### Requirement: A write keeps the hand edit that it replaces

When a write replaces `state.json`, a definition file, `asset-files.json`, or an asset file whose content came from a read of the folder (a hand edit), or removes such a definition file or asset file, the storage subsystem SHALL keep that file in a new folder `.wishem/replaced/<time>-<4 hex>/` and print one line that names the copy. A write that replaces a text that the storage subsystem wrote itself SHALL keep no copy.

#### Scenario: A rewind over a hand edit of state.json

- **WHEN** a person edits `state.json`, the store follows it, and an input subsystem sends `hub/rewind` with the sequence number before the edit
- **THEN** `state.json` holds the earlier entities, the replaced folder holds the hand edit in `model/state.json`, and the terminal shows the line that names the file, the folder, and the sequence number before the rewind

#### Scenario: A rewind over a hand edit of a definition file

- **WHEN** a person edits a definition file, the store follows it, and a rewind returns to the state before the edit
- **THEN** the replaced folder holds the hand edit in `definitions/<file>`, and the terminal shows the line that names the file, the folder, and the sequence number

### Requirement: The start repairs a write that did not end

Before the first read, the process SHALL put back each `state.json`, each definition file, `asset-files.json`, and each asset file that a stopped write left as `.<name>.<hex>.wishem-old`, with the rules for the code folders (`wishem/host-nodejs/code-storage`).

#### Scenario: A stop between the link and the rename

- **WHEN** a process stopped after it linked the second name of `state.json` and before it renamed the new file over the path
- **THEN** the next start removes the second name, and `state.json` holds its entities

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

### Requirement: The storage subsystems of the product have their own IDs

The storage subsystem of the store `product` SHALL attach the input subsystem `product-files` and the output subsystem `product-files-writer`. The storage subsystem of the store `store` SHALL keep the IDs `files` and `files-writer`.

#### Scenario: The source of a hand edit of the product

- **WHEN** a person saves a change to the `state.json` of the product folder
- **THEN** the record of the hub holds one `product/replace-model` input with the source `product-files`

### Requirement: Each line about the product model names the product

Each problem and each warning of a file of the product folder SHALL name the absolute path of that file. Each other line of the storage subsystem of the product SHALL start with `wishem: product: `. The lines of the storage subsystem of the store `store` SHALL not change.

#### Scenario: A file of the product that is saved in part

- **WHEN** the construct runs, and the `state.json` of the product folder `/tmp/a4-product` is saved with text that is not valid JSON
- **THEN** the terminal shows a line that starts with `wishem: problem in /tmp/a4-product/state.json:1:` and ends with `: the text is not valid JSON`, and the line `wishem: product: the last correct model stays`

#### Scenario: A hold of the product

- **WHEN** the `definitions` folder of the product is read-only, and an input subsystem sends `product/replace-model` that changes a label of a component type of the product
- **THEN** the terminal shows `wishem: product: the definitions of the store differ from the files in definitions, so state.json is not written`

#### Scenario: A stop with a hold of the product

- **WHEN** the definitions of the store `product` differ from the files of the product folder, and the construct stops
- **THEN** the terminal shows `wishem: product: the process stops, and the model folder does not hold the last changes of the store`

#### Scenario: A warning of a definition file of the product

- **WHEN** the construct runs, and a person adds the file `definitions/b.json` to the product folder `/tmp/a4-product` with the label of the component type in `definitions/a.json` and a different ID
- **THEN** the terminal shows a line that starts with `wishem: warning in /tmp/a4-product/definitions/b.json:`, and no line that starts with `wishem: product: warning`

### Requirement: state.json holds the assets

`state.json` MAY hold the key `assets`, the list of the assets of the model. A `state.json` with no `assets` SHALL give a model with no asset. The storage subsystem SHALL compare the assets with the assets that were last read from or written to `state.json`, in the same way as the entities. A hand edit of the assets SHALL go to the store as one `replace-model` input.

#### Scenario: A model folder with an asset

- **WHEN** `state.json` holds one entity and one asset, and the definition files declare the component types of the two
- **THEN** the part `store` holds the entity and the asset

#### Scenario: A hand edit of a hash

- **WHEN** the construct runs, and a person changes the hash of an asset in `state.json` and saves the file
- **THEN** the record of the hub holds one `store/replace-model` input with the source `files`, and the part `store` holds the new hash

#### Scenario: A hand edit that removes an asset that an entity uses

- **WHEN** the construct runs, and a person removes from `state.json` an asset that an `asset` field of an entity names
- **THEN** the terminal shows a problem that names `state.json` and the ID of the asset, the part `store` does not change, and the record of the hub holds no new input

### Requirement: A change of the assets is written to state.json

The rules for a write of the entities SHALL also apply to the assets: when the assets of the store differ from the assets that were last read from or written to `state.json`, and the store has the definitions of the disk, the storage subsystem SHALL write `state.json`. The file SHALL hold the key `entities`, and then the key `assets` when the store has one asset or more.

#### Scenario: An input adds an asset

- **WHEN** the store holds no asset, and an input subsystem sends `store/add-asset`
- **THEN** `state.json` holds the key `entities` and then the key `assets` with the new asset, and a new read of the model folder gives the same model as the part `store`

#### Scenario: An input removes the last asset

- **WHEN** the store holds one asset that no field names, and an input subsystem sends `store/remove-asset` for it
- **THEN** `state.json` holds only the key `entities`

#### Scenario: A rewind restores a hash

- **WHEN** an input sets the hash of an asset from `H1` to `H2`, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** `state.json` holds `H1` after the write ends

#### Scenario: A model folder with no asset

- **WHEN** the construct runs for the base workbench, and an input sets a title
- **THEN** `state.json` holds no key `assets`

#### Scenario: A change of a definition and an asset

- **WHEN** the `definitions` folder is read-only, an input changes a label of a component type, and then an input adds an asset
- **THEN** the storage subsystem does not write `state.json`

### Requirement: A change of the definitions is written to the definitions folder

When the hub applies an input after which the definitions of the store differ from the definitions that were last read from or written to the `definitions` folder, the storage subsystem SHALL write the changed and the added definitions, SHALL remove the file of each removed definition, and SHALL write `state.json` when the entities or the assets differ. A rewind SHALL be such an input. The storage subsystem SHALL make the `definitions` folder when it does not exist.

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

The storage subsystem SHALL write the files of a job in this order: the added definitions and the changed definitions that remove no field; then `state.json` when the entities or the assets differ; then the changed definitions that remove a field, and the removal of each removed definition file. The model folder SHALL give a correct model after each write. A read of the model folder between two writes of the same job SHALL send no input and SHALL cause no problem line.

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

### Requirement: The storage subsystem can tell a test that it is idle

The storage subsystem SHALL take the test option `onIdle`, and SHALL call it each time its queue of reads and writes becomes empty. The queue SHALL hold the write jobs, the reads of the model folder, the asset steps of a write job, and the scans of the asset files.

#### Scenario: A write and the read after it

- **WHEN** a change of the store makes the storage subsystem write `state.json`
- **THEN** `onIdle` is called after the write and after the read that follows it, and not while a job runs

#### Scenario: A scan of an asset file

- **WHEN** a person saves an asset file, and the storage subsystem scans it
- **THEN** `onIdle` is called after the scan and the jobs that it starts end, and not while the scan runs

### Requirement: The asset files and the hidden store are not model data

A model folder MAY hold the folder `assets`, with the asset files, the file `asset-files.json`, the map of the asset files, the folder `bytes`, with the byte files and the file `.gitattributes` (`wishem/host-nodejs/byte-storage`), and the folder `.wishem`, with the hidden store (a cache, `wishem/host-nodejs/byte-storage`) and the replaced files of the code storages (no cache, `wishem/host-nodejs/code-storage`). The model data SHALL come only from `definitions` and `state.json`.

#### Scenario: A folder with asset files

- **WHEN** a model folder holds `assets/iron-ring.png`, `asset-files.json`, `bytes/<hash>.png`, `.wishem/blobs/<hash>`, and `.wishem/replaced/<time>/scripts/Color.ts`
- **THEN** the model data is the model data of `definitions` and `state.json`, and `readModelFolder` gives no problem for the three folders and the map

### Requirement: The warnings of the workbench model use the product model

When a construct has a product, the validation of the model folder of the store `store` SHALL get the product model in `targets`: at the start, the first correct product model, and at each later read of the folder, the part `product` of that time. A reference of the workbench to a component of the product SHALL then give no warning when it is valid. The validation of the product folder SHALL get no `targets`. While the product is held, the validation of the workbench folder SHALL get no targets.

#### Scenario: A valid reference at the start

- **WHEN** `wishem start` gets a workbench model with a `component` field that names the `Sprite` component of an asset of the product, and the target meets the requirement
- **THEN** the terminal shows no warning line for the field

#### Scenario: A reference that is not valid at the start

- **WHEN** the same field names `c_00000000-0000-4000-8000-000000000000`
- **THEN** the terminal shows one line that starts with `wishem: warning in state.json:` and names the entity, the field, and the ID, and the construct starts

#### Scenario: A hand edit of the workbench folder

- **WHEN** the construct runs, and a person writes a new `state.json` of the workbench in which the field names a component of the product that does not meet the requirement
- **THEN** the store accepts the new model, and the terminal shows one warning line that names `state.json`, the field, and the item of the requirement

#### Scenario: A product reference to the workbench

- **WHEN** a `component` field of the product model names a component of the workbench model
- **THEN** the terminal shows one warning line that names the product file and the ID, because the product refers to nothing of the workbench

### Requirement: The storage subsystem gives its problems to the caller

With the option `onProblems`, the storage subsystem SHALL give the caller the problems of the model files after each read that ends: each problem and each warning of `state.json` and of the definition files, as problems of the source `model`. It SHALL call `onProblems` only when the problems differ from the last call. The terminal lines SHALL NOT change.

#### Scenario: A state.json that is not JSON

- **WHEN** the construct runs, and a person saves a `state.json` of the product that is not valid JSON
- **THEN** `onProblems` gets an error with the file `state.json` and the line of the fault, and the message `The last correct model stays.`, and the terminal shows the same lines as before this change

#### Scenario: The repair

- **WHEN** the files were not correct, and a person saves correct files with no warning
- **THEN** `onProblems` gets an empty list

#### Scenario: A warning

- **WHEN** a person adds a definition file with the label of a different component type
- **THEN** `onProblems` gets a problem of the severity `warning` with that definition file and the component type

### Requirement: The problems say that the last correct model stays

When the model on the disk is not correct, the problems that the storage subsystem gives SHALL hold one problem of the severity `message`: `The last correct model stays.` While saves wait, its text SHALL be `The last correct model stays. Saves wait until <file> is fixed.`

#### Scenario: Saves wait

- **WHEN** a person saves a `state.json` that is not valid, and an input changes the store
- **THEN** `onProblems` gets the message `The last correct model stays. Saves wait until state.json is fixed.`

### Requirement: A problem of a model file has its place

The file of a problem SHALL be relative to the model folder, also for the product. A problem of text that is not valid JSON SHALL have the line and the column of the fault when the parser gives its position. A problem of the check of the model SHALL have the line and the column of the value that its path names, or of the nearest value that holds it. A problem of an entity or an asset as a whole SHALL have the line and the column of the start of that entity or asset.

#### Scenario: A missing comma

- **WHEN** a person saves a `state.json` with no comma between two entities
- **THEN** the problem has the file `state.json` and the line and the column of the start of the second entity

#### Scenario: Text in a number field at line 14

- **WHEN** a person saves a `state.json` with the text `"ten"` in a `number` field at line 14
- **THEN** the problem has the file `state.json` and the line 14

#### Scenario: A field type that does not exist at line 6

- **WHEN** a person saves a definition file with a field of the type `money` at line 6
- **THEN** the problem has the file of the definition and the line 6

#### Scenario: Two entities with one ID

- **WHEN** a person saves a `state.json` in which the second entity has the ID of the first entity, and the second entity starts at line 20
- **THEN** the problem has the file `state.json` and the line 20

### Requirement: A problem of a model file has its thing

A problem of the check of the model SHALL have the thing that its path names: an entity, a component, a field of a component, a component type with its field, or an asset. The IDs and the labels SHALL come from the files that the read got.

#### Scenario: Text in a number field

- **WHEN** a person saves a `state.json` with the text `"ten"` in the `number` field `Max` of the component type `Health` of the entity `e_1a2b3c4d5e…`
- **THEN** the problem has the file `state.json`, the line of `"ten"`, and the thing of the kind `field` with the label `Entity e_1a2b3c4d · Health · Max`

#### Scenario: A field type that does not exist

- **WHEN** a person saves `definitions/coin.json` with a field of the type `money`
- **THEN** the problem has the file `definitions/coin.json`, the line of the type, and the thing of the kind `component-type` with the label of the component type and of the field

### Requirement: A problem of a model file holds no path in its message

The message of a problem that the storage subsystem gives SHALL hold no path. A file that cannot be read SHALL give `the file cannot be read (<error code>)`, and a model folder that does not exist SHALL give `the model folder does not exist`. The terminal lines SHALL keep the path of the file.

#### Scenario: A file that cannot be read

- **WHEN** `state.json` cannot be read because of its permissions
- **THEN** the message of the problem is `the file cannot be read (EACCES)`, and the terminal line names the path as before this change

### Requirement: The workbench construct reports the problems of the product

With the option `problems`, the workbench construct SHALL mount the subsystem `problems`, attach the problem list, and give the problems of the storage subsystem of the product to the key `model`. It SHALL give the problem list to the caller. The storage subsystem of the store `store` SHALL give no problem to the list. While the product is held, the product loader SHALL give the rows of the key `model` (see "The problems of a held product").

#### Scenario: A fault in the product

- **WHEN** the workbench construct runs with a product and the option `problems`, and a person saves a definition file of the product with a field type that does not exist
- **THEN** the part `problems` holds under `model` the error with that file, and the message of the last correct model

#### Scenario: A fault in the model of the workbench

- **WHEN** a person saves a `state.json` of the model folder of the workbench that is not valid JSON
- **THEN** the part `problems` does not change

### Requirement: The terminal line of a problem names its line

The terminal line of a problem or a warning with a line SHALL be `wishem: <problem|warning> in <file>:<line>:<column>: <message>`. A problem with no line SHALL keep the form `wishem: <problem|warning> in <file>: <message>`. The terminal line SHALL show the same line and column as the row of the panel.

#### Scenario: Text in a number field

- **WHEN** a person saves a `state.json` with the text `"ten"` in a `number` field at line 14, column 23
- **THEN** the terminal shows a line that starts with `wishem: problem in state.json:14:23: `

#### Scenario: A problem with no line

- **WHEN** the model folder has no `state.json`
- **THEN** the terminal shows `wishem: problem in state.json: the file does not exist`

### Requirement: The message of text that is not valid JSON has one line

When the parser gives the position of the fault, the message of text that is not valid JSON SHALL be `the text is not valid JSON` with no `(line N)`. The line and the column of the problem SHALL be the position that the parser gives.

#### Scenario: A file that ends early

- **WHEN** `state.json` holds the text `{`
- **THEN** the message is `the text is not valid JSON`, and the terminal shows `wishem: problem in state.json:1:2: the text is not valid JSON`

### Requirement: The location of the problems costs little time

The read of a model folder with a `state.json` of 2 MB and one problem SHALL take no more than 60 % more time with the line and the column than with no location.

#### Scenario: A large state file with one problem

- **WHEN** the timing test reads a model folder with a `state.json` of 2 MB and the text `"ten"` in a `number` field of the last entity
- **THEN** the shortest read with the location takes no more than 1.6 times the shortest read with no location

### Requirement: The workbench construct can hold a product that is not correct

With the option `holdProduct`, the workbench construct SHALL mount the part `product-load`, which holds the store `product`. A product model that is not correct at the start SHALL NOT stop the start: the construct SHALL print each problem with the absolute path of its file, and SHALL start with an empty product model, empty parts `product-bytes` and `product-asset-files`, and `product-load` at `{ "loaded": false }`.

#### Scenario: state.json is not valid JSON

- **WHEN** the workbench construct starts with `holdProduct` and a product whose `state.json` is not valid JSON
- **THEN** the construct starts, the part `product` has no definitions, no entities, and no assets, and the part `product-load` is `{ "loaded": false }`

#### Scenario: A correct product

- **WHEN** the workbench construct starts with `holdProduct` and a correct product
- **THEN** the part `product-load` is `{ "loaded": true }`, and the part `product` holds the model of the folder

#### Scenario: A product folder that does not exist still stops the start

- **WHEN** the workbench construct starts with `holdProduct` and a product folder that does not exist
- **THEN** the start fails with the problem of the folder

#### Scenario: A workbench model that is not correct still stops the start

- **WHEN** the workbench construct starts with `holdProduct`, a correct product, and a workbench `state.json` that is not valid JSON
- **THEN** the start fails with the problem of that file

#### Scenario: No option

- **WHEN** a construct starts with a product whose `state.json` is not valid JSON and no option `holdProduct`
- **THEN** the start fails with the problem, as before

### Requirement: No file of a held product is written

While the part `product-load` is `{ "loaded": false }`, the workbench process SHALL NOT write, move, or remove a file of the product model folder or of its hidden byte store. The bytes of each file of the folder SHALL stay the same.

#### Scenario: An input during the hold

- **WHEN** the construct holds a product whose `state.json` is not valid JSON, and a client sends `product/add-entity` and `store/add-entity`
- **THEN** after 2 seconds, each file of the product model folder has the same bytes as before the start, and no file was added to it

### Requirement: The problems of a held product

While the part `product-load` is `{ "loaded": false }`, the problem list SHALL hold under the key `model` the rows of the problems of the last read of the product model folder, in the form of the rows of the storage subsystem, and one row of the severity `message` with the text `The model on the disk is not correct, so the product is empty. It loads when the files are correct.` The rows SHALL follow each save of a file of the folder in 5 seconds.

#### Scenario: The rows at the start

- **WHEN** the construct holds a product whose `state.json` is not valid JSON at line 18, column 5
- **THEN** the key `model` holds the row `error`, `the text is not valid JSON`, `state.json`, line 18, column 5, and the message row

#### Scenario: A different fault

- **WHEN** the construct holds a product, and the person saves a correct `state.json` and a definition file with a field type that does not exist
- **THEN** in 5 seconds the key `model` holds the row of that definition file and the message row, and the part `product-load` stays `{ "loaded": false }`

### Requirement: The held product loads when its files are correct

When a read of the held product folder gives a correct model, the workbench process SHALL send the entries of its bytes to `product-bytes`, the model from the source `product-loader`, and the paths of its asset files. It SHALL then keep the folder with the model folder storage, as for a product that was correct at the start, and SHALL print `wishem: product: the model is correct: <counts>`. The key `model` SHALL then hold only the warnings.

#### Scenario: A repair

- **WHEN** the construct holds a product, and the person saves a correct `state.json`
- **THEN** in 5 seconds the part `product-load` is `{ "loaded": true }`, the part `product` holds the entities of the file, and the key `model` has no row

#### Scenario: A save after the load

- **WHEN** the product loaded after a repair, and a client sets a field of an entity of the product
- **THEN** `state.json` holds the new value

#### Scenario: An image asset

- **WHEN** the held product has an image asset with its asset file, and the person repairs `state.json`
- **THEN** the part `product-bytes` holds the entry of the hash of the asset, and the part `product-asset-files` holds the path of its asset file

### Requirement: A rewind across the load holds the product again

When a rewind restores the part `product-load` to `{ "loaded": false }`, the model folder storage of the product SHALL write no file and SHALL send no input while the part stays so. The workbench process SHALL read the folder again and load it as at a repair.

#### Scenario: A rewind to before the load

- **WHEN** the product loaded at the input 9, and a rewind goes to the input 8
- **THEN** no file of the product model folder changes, and in 5 seconds the part `product-load` is `{ "loaded": true }` and the part `product` holds the model of the folder
