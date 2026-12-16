# Concepts

> Blueprint, not a specification. See `README.md` for the status labels. Terms are defined in `glossary.md`.

This file gives the design. `architecture/README.md` gives what the code does now.

The examples in this file use the quarry room from `examples/interactions.md`. That room has a gap that the player crosses with a grapple, two goats, and a shift whistle.

## The project (**Agreed**)

A **project** is what a designer makes with Wishem. It has two parts:

- the **product**: the part that the designer ships.
- the **workbench**: the part that the designer uses to make the product.

The workbench holds one authored model. That model contains the model of the product. The product knows nothing about the workbench.

The workbench is a model that is made with Wishem. It is not a game. The workbench shows and changes the product. See "Workbench and product".

A project is a pnpm workspace with two packages, `workbench` and `product`, one for each part. The root has no `package.json`, and the project has one lockfile at the root. (**Agreed**) A script of a part imports only the packages of that part: a product script imports the packages of `product/`, and a workbench script the packages of `workbench/`. (**Agreed**) Wishem provides a pinned pnpm, so the designer installs no package manager. (**Agreed**) `wishem workbench` installs the packages at each start, with no install script, and makes an earlier project a workspace. The packages of a project are in the store of the user, which is the default store of pnpm. `wishem build` bundles the product packages that the product scripts import into `construct.mjs`, and the notices name them. The build runs no install: it stops when a package of `dependencies` is not installed by the workbench.

"Product" is an internal term. With the designer, the agent says the word for the kind of product, such as "the game".

## The model

The **model** has three parts:

- the **definitions**: the declared kinds, such as component types, entity definitions, and relations. They say what can exist.
- the behaviors: the code that changes state during play.
- the authored state: the things that the designer or the agent makes and that Wishem keeps. A construct of a product starts from them.

A **construct** is one hub and all its subsystems. It is the structure that a product has while it runs. Each running copy of a product is one construct. (**Agreed**)

The model is not a property of the hub. The model subsystems of a construct hold the model. (**Agreed**)

More than one construct of the same model can run at the same time. The designer plays in one construct while the agent runs others, for example to replay a jump or to do checks. Each one is a full construct with its own live state and its own record. The constructs have different sets of subsystems. (**Agreed**)

A construct can run with no window.

"Construct" is an internal term. With the designer, the agent says the word for the kind of product, such as "the game".

A renderer draws a picture of the live state of a construct and owns none of that state.

### Entities and components (**Agreed**)

- An **entity** is a live thing in a model: the hero, a goat, an iron ring, a door.
- An **asset** is a thing in a model that is not live: an image, a palette. An asset has the form of an entity: the ordered list of its components and the flag `enabled`. An asset gets no event, it has no place in the model order, and no renderer draws it. The model holds the assets in the list `assets`, next to `entities`.
- A **component** is a declared set of fields with optional behavior. An entity is the set of its components.
- A **component type** is the declaration of a component: its label and its fields. The declaration is data in the model, not code. A component type can have behaviors.
- Each component has a component type. No component exists without a type. A component type that only one entity uses is normal.
- The entities of a model are in an order, and the components of an entity are in an order. The order is part of the model. (**Agreed**)
- An entity can have more than one component of one component type. Each one is a separate component, with its own ID and its own fields. (**Agreed**)
- An entity, an asset, and a component each have the flag `enabled`. The default is `true`. A change of `enabled` is an input, so the record holds it. (**Agreed**)
- A component takes part in the construct only when the component and its entity are enabled. A disabled entity has no component that takes part. (**Agreed**)
- An input addresses a component by its ID. (**Agreed**)

This is the model that Unity developers know: game objects with attached components that carry state and behavior. Making a game is mostly the work of creating and managing the correct components. That is also the work of the agent.

The entity and component model is the language that the agent speaks. It is the same in every product (rule R5). What stores the entities and components is a built-in subsystem. See "Storage".

There is one difference from Unity (**Proposed**). All state lives in declared fields, and behavior code keeps no state of its own (rule R4). This is what allows a snapshot, a rewind, and the replacement of code in a running product.

Earlier ideas map onto this model:

| Idea from the brainstorm              | In the model                                             |
| ------------------------------------- | -------------------------------------------------------- |
| "Declare and register a concept"      | Define a component type                                  |
| The `docile` status                   | A component, or an entry in a `Statuses` component       |
| The rule that wakes the goats         | A behavior on a component                                |
| An inspector and tables in the editor | Tools derived from the declared fields                   |
| A "self-constructing engine"          | A library of component types that grows with the product |

### The registry

Every component type and every other kind of thing is registered (rule R6). The agent queries the registry to learn what kinds exist, what fields each kind has, and which behaviors read or change each kind.

The registry reports the definitions. It does not hold the things themselves. The things are in the authored state and the live state.

The registry is not a job of the hub. A subsystem holds it: the store. (**Proposed**)

Example: before the agent adds a `docile` status, it asks which behaviors read the statuses of an entity. The answer can be the chase behavior, the contact damage behavior, and the movement behavior. The agent then knows what a status is able to change. It asks the designer where the answer is a design choice.

### Relations between entities (**Agreed**)

Entities relate to each other. A room contains the entities in it. An entity can be attached to another, as a held item is attached to the hero.

A relation is a field of the type `reference` or `reference-list`. The value of a `reference` is the ID of one entity of the same model. The value of a `reference-list` is a list of such IDs, with no ID two times. The order of the list is part of the value. The store refuses the removal of an entity that a reference or a list of a different entity names. It is part of a snapshot, and the registry reports it, in the same way as any other field.

A field of the type `asset` is also a relation, but it names an asset and not an entity. A field of the type `asset-list` names a list of assets. A field of the type `image-list` holds a list of image items, and an item can name an asset as its candidate. See "Assets". A field of the type `component` is a relation that names a component. A field of the type `component-list` names a list of components. See "Component references".

Which relations exist in every product, and which a product adds, is an open question.

### Assets

An asset has three layers. Each layer has its own name. (**Agreed**)

- The **bytes** are the content of a file, such as a PNG. They are not in the model. A **content hash** names them.
- The **asset** is an item of `assets`. It holds components. A component of the asset has a `bytes` field with the content hash. The ID of the asset does not change when it gets new bytes.
- The **use** is a component of an entity or of an asset with an `asset` field, an `asset-list` field, or an `image-list` field. The value of an `asset` field is the ID of the asset, each item of an `asset-list` value is the ID of an asset, and the `candidate` of an image item is the ID of an asset.

The four field types: (**Agreed**)

- A `bytes` field holds a content hash. The model never holds the bytes. The definition of the field has `accept`, a list of the media types that it accepts, such as `image/*`. The helper `acceptsMediaType` applies the list.
- An `asset` field holds the ID of an asset. The definition can have `requires`, the ID of a component type that the asset must have.
- An `asset-list` field holds a list of IDs of assets, in an order that is part of the value. No ID is in the list two times, and `[]` is a value that differs from no value. The definition can have `requires`, and it applies to each item. The store refuses `remove-asset` while an item names the asset: first `remove-reference`, then `remove-asset`.
- An `image-list` field holds a list of image items, in an order that is part of the value. An item is `{ image, candidate?, notes }`. The `image` is a content hash. The `candidate` is the ID of an asset of the same model, and it is optional. An item with a candidate is one use of the asset, and the store refuses `remove-asset` while an item names the asset. The `notes` are an object of strings, numbers, and booleans. An item can repeat, and `[]` is a value that differs from no value. The field has no `accept` and no `requires`: an item image is always `image/*`. An item image has no asset file. The store refuses `set-field` with a hash that the byte index does not hold, and it refuses `add-reference` and `remove-reference` for the field.

The store refuses a value, or an item of a list, that names no asset, and an asset that has no component of that type. A use reads only the enabled components of an enabled asset. `assetComponent(model, asset, componentType)` gives the first such component of that type. When it gives no component, a renderer draws nothing for the use. The sample product has the types `Image` and `Sprite`, and each of the two renderers has a view `Sprite` that draws the image of the asset that a `Sprite` component names. A change of a flag does not make the model incorrect.

The bytes are in three places. The **asset file** is a file in `assets/` of the model folder, with a name that a person can read. It holds the current bytes of one `bytes` value of an asset. Two values with the same hash have two asset files with equal bytes. A **byte file** is `bytes/<hash><extension>` of the model folder. Each item image and each `bytes` value of an entity has one, also when an asset file holds the same bytes. The storage subsystem writes it, and removes it when no such value names its hash. Git holds it. The **hidden store** is a local cache in `.wishem/blobs/<hash>`: it holds the bytes of each hash, also of earlier versions. The **byte index** is a model subsystem. It holds the media type, the size, and, for an image, the width and the height of each hash. Each store has one (`bytes`, `product-bytes`). The store refuses a `bytes` value whose hash the byte index does not have, and a value whose media type the field does not accept. It applies the same rule to the image of an item of an `image-list` value, with the media type `image/*`.

A renderer gets the bytes in two steps. The hash comes through the link, as the value of a `bytes` field. The bytes come over HTTP: the construct serves `/bytes/<hash>` on the port of its link, and the remote port of the renderer gives the URL with `bytesUrl(hash)`. The React renderer draws an image with `<img src>`. The PixiJS renderer loads the bytes as a texture, keeps one texture for each hash in use, and releases it when no view asks for it. The PixiJS renderer draws no SVG image, and the React renderer draws it. The response never changes for a hash, so a browser keeps it with no limit. The route takes only `GET` and `HEAD`, refuses an origin that the link refuses, and sends a policy that stops a script in an SVG. A hash that the byte index of the construct does not hold gets status 404. A product construct gets the bytes from its parent process, and a product build serves them from its own files. The workbench serves the bytes of each product construct at `/constructs/<id>/bytes/<hash>` of its page address. (**Proposed**)

The file `asset-files.json` ties each asset file to the asset, the component, and the field of its value. At a start, `state.json` is the truth: the start reads the file of each entry, and a file with a hash that differs from `state.json` is a new version that the first scan sends. A person can save an asset file while no construct runs. A start needs only `state.json`, `definitions/`, `assets/`, `asset-files.json`, and `bytes/`. The start reads the byte file of a hash that no asset file holds, and then the hidden store. A byte file with bytes that do not agree with its name gives a warning, and the start ignores it. The first write job writes each missing byte file from the hidden store. The hidden store is also the source of a missing asset file.

Each model has its own assets. The workbench model keeps its assets, the asset files, `asset-files.json`, the byte files, and the hidden store in its model folder, with a product and with no product. A field of the type `asset` or `asset-list`, and the candidate of an image item, name only an asset of their own model. The select of a field lists only the assets of that model. A person can edit an asset file in each model folder by hand.

An asset is not content of the world. A room layout is entities, and an asset prompt makes it. (**Agreed**)

The agent makes an image with the tool `putImage`. The tool takes a grid of pixels (`pixels`), which gives a PNG, or SVG text (`svg`). It keeps the bytes and gives the hash. The agent then adds the asset with `addAsset`, and an entity or an asset uses it. A sprite uses `pixels`, because PixiJS and Godot draw no SVG image. The topic `assets` of the guide tells the agent this rule. (**Proposed**)

### How an image comes into a product

An image comes into a product in three ways. (**Proposed**)

- **Import.** The designer drops PNG, JPEG, and WebP files on the page of the workbench, or selects `Add image from file...` in the menu `Add image`. The page posts each file to the workbench process, which keeps the bytes in the hidden store of the product. Then the page sends one `product/add-asset` input. The input adds an asset with one component that holds the hash. The record holds the input, and a rewind removes the asset. The bytes stay in the hidden store.
- **Hand edit.** A person saves a PNG file in `assets/` of the product model folder. The storage subsystem sends the new hash for the asset that the file belongs to.
- **Tool.** A tool of the page can add an asset with the same input, `product/add-asset`. The agent adds an asset with `addAsset`, after it keeps the bytes with `putImage`.

An import of equal bytes makes a second asset. An import accepts only PNG, JPEG, and WebP files. The media type comes from the bytes of the file, not from its name. The designer cannot select the type of the asset, and cannot rename or remove an asset in the product panel. The select of an `asset` field lists the assets of the product, and the designer selects the new asset there.

### The image pipeline

The picture of each image asset of the product comes from a **pipeline**: a list of stages in order. (**Agreed**, the owner, 2026-12-13, #2332)

An **image asset** is an asset with a component of an **image type**: a component type of the product with a `bytes` field that accepts an image, and the `number` fields `width` and `height`. The two numbers are the size of the asset. The product holds only the **active picture**, so a build holds no stage, no setting, and no other picture.

A pipeline is one entity of the workbench model. Its **pipeline component**, of the type `Pipeline`, holds the list of the stages, and each **stage** is a component that the list names. The list is a field of the type `component-list` (see "Component references"), so its order is the order of the stages. A **stage type** is a component type with the standard fields whose script sidecar has the key `stage`, so a stage has a script, settings, and a view as each other component has. Each stage gets the pictures of the stage before it, and gives pictures to the stage after it. Wishem comes with the stage type `File`: its output is the picture of its setting `file`.

The pipeline component gives the result, and it is not a stage. It takes one picture of the output of the last stage, or a blank picture with no input. It crops or pads that picture to the size of the pipeline, with no scale. Then it writes the active picture and the size into the asset. The size goes only from the pipeline into the asset.

A stage is **out of date** when its **source hash**, over its settings, its input, and the code of its stage type, is not the hash that its output was made from. The **reconciler** of the workbench process keeps the rules after each input: the input of a stage is the output of the enabled stage before it, a stage that is out of date and does not cost money runs, and each image asset gets a pipeline. The page, the agent, and the reconciler change a pipeline with the same kinds of input, so an undo and a rewind work for a pipeline as for each other part of the model.

A stage **costs money** when its script has a secret. The **money gate** of the update subsystem starts the task of such a script only for an `update/send` of a person: the page, a wish, or `call-tools.ts`. No rule of the reconciler, no start, no rewind, and no undo starts it. The agent asks the designer before each run of a stage that costs money. The action `keepOutput` marks the output of a stage as current with no run.

The pipeline is the source of the picture. When the picture of an asset changes outside its pipeline, for example by a hand edit of its asset file, a pipeline with exactly one `File` stage takes the new picture into `file`. Each other pipeline writes its result again.

### Component references

A field of the type `component` holds the ID of one component of an entity or of an asset. The component can be the component that holds the field. The definition of the field can have `requires`, a list of items `{ name, type, accept? }`. A component meets the requirement when, for each item, its component type has a field whose label is the `name`, or else whose prop name is the `name`, and whose type is the `type`. The prop name of a label is the name that a sidecar gets for it: `Tile size` gives `tileSize`. (**Agreed**)

For an item with `accept`, the field must accept each media type of the item: `*/*` covers each pattern, `<type>/*` covers `<type>/*` and `<type>/<subtype>`, and `<type>/<subtype>` covers only itself. The name `Image` does not meet the label `image`, because the prop name of `image` is `image`. The flag `enabled` does not change this rule.

The scope of a reference: a value finds its target in its own model first. In the workbench construct, the validation of the workbench model also reads the product model, so a field of the workbench can name a component of the product. The product model names only itself. (**Agreed**)

A reference that is not valid is a warning and not an error. The store accepts an input that sets a value that names no component, and an input that removes the target, a required field, or the asset of the target. The value stays. A value that is not a component ID (`c_` and a UUID) is an error. (**Agreed**)

`checkComponentReference(scope, field, value)` gives the target and the map `props` from each name of the requirement to the ID of a field of the target. `componentTargets(scope, field)` gives each component that meets the requirement. A script that reads or writes through a reference uses `props`.

A field of the type `component-list` holds a list of distinct component IDs, in an order that is part of the value. `[]` is a value that differs from no value. The definition can have `requires`, with the rules of a `component` field, and it applies to each item. An item with no target, or whose target does not meet the requirement, is a warning, and a reader skips it. A removal of a component does not depend on a list that names it. The check of a cycle does not follow a list. A script and a view get the value as a list of strings. `ref` and `through` do not take the field. (**Agreed**)

#### Reads and writes

A handler reads the target of a `component` field of its own component with `ref(name)`. `name` is a prop of the prop map. `ref` gives a frozen object with one key for each name of the requirement, with the value of the field of the target. It gives no value when the field has no value or the reference is not valid. A disabled target is read. A `name` that is not a prop of a `component` field fails the handler.

A handler writes into the target with the key `through` of its result: `{ through: { target: { image: hash } } }`. Each key is a prop of a `component` field. Each key of the value is a name of the requirement. A value is a `set-field`, and `undefined` is a `clear-field`. A handler names only its own props and the props of `through`, so it cannot write to a different component. `through` is a reserved name of a prop map. These forms are settled by this change.

A script uses the names of the requirement and never the IDs of the fields of the target. The map `props` of `checkComponentReference` gives the field ID of each name.

The writes of one input apply in the order in which the handlers run. In one result, the new assets of a task result come first, then the own props, and then `through`. When two writes change one field, the last write gives the value. A handler reads the writes of the handlers before it. A write through a reference in the result of a handler sends no `changed` to its target. A write through a reference in the result of a task sends `changed` to its target. The `changed` comes in the input of the task result. A task handler of the target gets a mark, and the mark holds the path of the chain: the path of the task result and then the target.

A write through a reference that is not valid is an error of the handler: the field has no value, no component has the ID, or the target does not meet the requirement. In a product construct, the error is a fault with `reference`, the name of the prop. The scripts port pauses the time.

In the workbench construct, the hub refuses the input. The problem is `The script <name> cannot write through the reference "<prop>" of the component <ID>: <reason>.`, with the path `["through", <ID>, <prop>]`. The workbench shows the error on the component. The refusal applies to a hand edit, `update/send`, `update/resume`, and `update/reload`. The last model stays. A task result is not refused: the task fails and no write applies.

The exception: `update/start` of the workbench gives a fault with `reference`, and no refusal. The owner accepted this exception in #934 (option A). The page cannot continue from a refused start, and the callout `Script error` with `Resume` can continue from a fault.

When a product is mounted, a workbench script writes into the store of the product through a reference. The update subsystem has the target product, and the wrapped product store applies the write.

### References (**Open**)

The blueprint has several ways for one thing to point at another, and no shared terms for them. This needs a brainstorm in milestone 1.

The ways that exist now:

- a relation: a field of one entity refers to another entity
- a link: a name in a prompt refers to a registered thing
- an ID: the name that code and links use
- a link from a thing that is made during play to the thing in the authored state that made it
- provenance: a thing in the authored state refers to the prompt that made it

The cases to list in the brainstorm:

- a reference to a different component of the same entity
- a reference to a different entity, in one store: a `reference` field or a `reference-list` field (settled)
- a reference to a component of a different entity: a `component` field (settled; see "Component references")
- each of these when the two components are in the same subsystem, and when they are in different subsystems

A component is in one subsystem. An entity is not in a subsystem, because its components can be in different subsystems. The brainstorm must decide if names need a namespace for each subsystem.

### Authored state and live state

- **Authored state** is the part of the model that the designer or the agent makes and that Wishem keeps: rooms, entity definitions, prompts, expectations, assets.
- **Live state** is the joined state of one construct of a product. A construct makes its live state from the authored state when it starts.

"State" means the authored state and the live state together.

A change that the agent makes in a paused construct is also made in the authored state, so that the change is still there the next day.

"Storage" says what holds each state and what keeps it.

## Constructs and subsystems

A construct is assembled from one hub and subsystems. A **subsystem** is a part of a construct that has one job. Wishem provides a subsystem itself, or a library provides it through an adapter. (**Agreed**)

- A **built-in subsystem** is a subsystem that Wishem provides. It is in every product. Example: the store, which holds the definitions and the entities.
- Each product chooses its other subsystems. Examples: physics, the renderer, sound.

### The hub (**Agreed**)

The **hub** is the part of a construct that connects the subsystems.

- The hub knows each subsystem.
- A subsystem communicates only with the hub. A subsystem does not address a different subsystem (rule R20).
- The hub joins the model data that the model subsystems hold. It gives that data to each subsystem that asks.
- The hub carries hub events. The hub events are few, because a hub event for each change costs too much in a game.
- The hub keeps the ordered record of inputs that rewind and replay use.
- A job belongs in the hub only if a subsystem cannot do it.

The hub code is the same TypeScript code for each construct. A workbench construct and a product construct have the same hub code and different subsystems. (**Proposed**)

### Kinds of subsystem

A subsystem has one kind. The hub knows the kind. (**Proposed**)

| Kind                 | What it does                                                                                                        | Examples                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **Model subsystem**  | Gives the state and the rules of one part of the joined state. The part changes only when the hub applies an input. | The store, the `time` subsystem, physics |
| **Input subsystem**  | Sends inputs to the hub.                                                                                            | Gamepad, keyboard, touch, the clock      |
| **Output subsystem** | Only reads. It shows or plays a construct.                                                                          | Renderer, sound                          |

Output subsystems and input subsystems together are the **I/O subsystems**.

### The port

A subsystem has three operations on the hub: send an input, read the joined state, and get the hub events. A subsystem has no way to ask a different subsystem to do something. (**Agreed**)

Control is state. Example: pause is an input that sets `running` in the `time` part of the joined state, and the clock reads `running`. (**Agreed**)

An I/O subsystem uses the three operations through a **port** (**Proposed**):

| Operation             | Meaning               | Which subsystem can use it |
| --------------------- | --------------------- | -------------------------- |
| `submit(input)`       | Send an input.        | An input subsystem only    |
| `read()`              | Get the joined state. | Each I/O subsystem         |
| `subscribe(listener)` | Get the hub events.   | Each I/O subsystem         |

These items are **Proposed**:

- A model subsystem gets no port. It cannot send an input.
- A part that draws and also sends, such as a page with a form, attaches two subsystems: one output subsystem and one input subsystem.
- A part that reads and also sends for one job, such as the storage subsystem or the construct manager, also attaches two subsystems: one output subsystem and one input subsystem.

A request with a reply through the hub is a possible later addition. (**Agreed**) It is for a query of an output subsystem, such as a screenshot. It is not for control. See "The renderer contract". (**Proposed**)

### Model subsystems

A model subsystem gives state or rules. It has one of two forms. (**Proposed**)

- **A pure function.** The model subsystem gets its part of the state and an input, and it returns the new part. The hub holds the parts. A part that did not change is the same object.
- **A model library that holds its own state.** The model subsystem makes a snapshot of its state and restores it. The design of this form is **Open**. See [#574](https://github.com/twin-digital/opus/issues/574).

A model subsystem declares the types of input that it applies. It can read the joined state while it applies an input. (**Proposed**)

A library that provides a model subsystem is a **model library**. It must pass the **model contract**:

1. Its whole state can be read and written as data.
2. Its state can be saved and restored exactly.
3. The same input always gives the same result.
4. It runs with no window, faster than real time.

Candidates discussed (**Unverified**):

| Candidate                     | Model contract | Notes                                                               |
| ----------------------------- | -------------- | ------------------------------------------------------------------- |
| ECS library such as bitECS    | Passes         | State is plain arrays. Components are declared.                     |
| Rapier physics (WASM)         | Passes         | Has snapshot and restore, and a deterministic build.                |
| Matter.js, Planck.js          | Partly         | Runs with no window. Save and restore needs custom work.            |
| Phaser Arcade physics         | Fails          | Tied to Phaser scenes and frame timing. No snapshot.                |
| PixiJS or Phaser display tree | Fails          | Holds GPU objects. Suitable as an output subsystem only.            |
| Three.js `Object3D` tree      | Partly         | Works with no renderer and has a JSON format. Uses renderer words.  |
| LDtk or Tiled level files     | Passes         | For authored scenes. LDtk has a world grid of rooms with neighbors. |

A top-down game in a 16-bit style does not need a physics engine. Its movement is tile collision with integer positions.

### I/O subsystems

An I/O subsystem holds no state. (**Agreed**)

An I/O subsystem connects a construct to something that is not a model subsystem. Examples: the player, real time, the disk, a different construct.

These rules apply (**Proposed**):

- **I/O rule.** A construct gives the same result from the same record when an I/O subsystem is removed.
- **Output rule.** The agent can learn what an output subsystem showed or played. For a renderer this is a screenshot. For sound this is a record of the sounds that played.
- **Input rule.** Each input that an input subsystem sends is in the record. A record or the agent can take the place of an input subsystem.

The control of an I/O subsystem is also state. That state is in a part of the joined state. An input changes it, and the I/O subsystem reads it. (**Agreed**)

What an output subsystem holds is derived from the live state and can be built again from it at any time.

The **player input subsystem** is an input subsystem of a page. `renderer-react` provides it. It reads the keys, and the gamepad when a map has a gamepad source, while its element has the focus. When a key or the gamepad changes a value of an **input map**, it sends `update/send` with the values of the map to each enabled component of the component type. When the focus leaves, it sends the released values. The record holds these inputs and no key. See the [README of `renderer-react`](../renderer-react/README.md).

## Inputs and the record

An **input** is data: a type and a payload. The type has the form `<subsystem>/<name>`. Examples: `store/set-field` and `time/advance`. (**Proposed**)

The hub does these things with each input (**Proposed**):

1. The hub rejects an input when no model subsystem declares its type.
2. The hub gives the input a sequence number and records the source of the input.
3. The hub appends the input to the **record**.
4. The hub gives the input to each model subsystem that declares the type, in the order of registration.

The record is a record of inputs. It is not a record of each change of a value. (**Proposed**)

The record has a start and a list of inputs. The start is a checkpoint: the joined state after one sequence number. For a new hub, the start is the sequence number 0 and the first joined state. The hub keeps a checkpoint at the start and after each input whose sequence number is a multiple of the checkpoint interval (default 100), and after each rewind. A checkpoint refers to the parts and makes no copy. (**Proposed**)

The record has a limit (default 100000 inputs after the start). When the list is longer, the hub moves the start to a checkpoint and removes the earlier inputs and checkpoints. (**Proposed**)

The ID `hub` and the input types `hub/<name>` belong to the hub. No model subsystem or I/O subsystem uses them. (**Proposed**)

A write from the workbench or from the agent is an input. Thus the record is also the record of changes with their sources, which provenance and undo need. (**Proposed**) The code files are state too. The parts `code` and `product-code` hold the text of each script, view, sidecar, and text helper file. A hand edit of a code file is an input, so the record holds it.

A write of a handler is not an input. The record holds the input that caused the event, with its own source (for example `page-input`, `files`, or `scripts`). The part `update` after that input holds each write with the name of its script, so a reader of an applied event gets the script as the source of the change. (**Proposed**)

An undo is a rewind. A rewind restores the part `store` and the part `update` of the target, so the writes of a handler go with their input. The designer cannot undo a write of a script alone. A step back before an event removes the event and its writes. (**Proposed**) A rewind also takes back the parts `code` and `product-code`. The code storage writes the restored files, so a definition and the code that uses it go back together. This includes a later hand edit of a code file, and a file that no wish changed. Each file that a rewind replaces stays in `.wishem/replaced/` of the model folder, which no program reads or removes. A rewind to the position before the undo restores the hand edit, because the record holds the undone positions.

## Joined state and hub events

The **joined state** is the state of a construct that the hub gives to a reader. It has one part for each model subsystem, under the key of that model subsystem. (**Proposed**)

- The hub holds the parts. Each part is immutable. A part that did not change is the same object. (**Proposed**)
- A reader in the process of the hub gets the parts with no copy. Thus a renderer can read the joined state on each frame. (**Proposed**)
- Hub events do not carry the state. A subsystem that needs the state reads it. (**Proposed**)

The hub has these hub events (**Proposed**):

- The construct started.
- An input was applied. The hub event has the sequence number and the type of the input. A rewind is an applied input of the type `hub/rewind`.
- The construct stops.

The hub has no hub event for each change of a value.

### How the live state is composed (**Proposed**)

The live state of a construct is its joined state. Each model subsystem contributes its part. A built-in model subsystem contributes its part in the same way as one that a library provides.

- A checkpoint is the joined state at one sequence number of the record. The hub keeps it. For a model subsystem that is a pure function, the checkpoint refers to the part and makes no copy.
- The registry reports each definition together with the model subsystem that owns it.
- A construct passes the model contract when each model subsystem passes it.
- The entity is what joins the parts. The physics part and the store part refer to the same goat by one entity ID.
- The source of the input that makes an entity supplies the entity ID. Thus a replay gives the same ID.
- The store holds the list of entities. No part of the hub knows an entity.

## Time

Each input is in the record. The same starting state and the same inputs always give the same result. Random values come from a seed. (rule R3)

The **clock** is a subsystem that sends ticks at an interval. A product that is not a game has no clock. (**Agreed**) [The game loop](#the-game-loop) says how the clock and the other parts work together.

A tick is the input `time/advance`. A listener sees a tick as the hub event for an applied input. (**Agreed**)

A construct that has no clock has the record, rewind, and replay. (**Proposed**)

Time has two subsystems (**Proposed**):

- `time` is a model subsystem. Its state is the time of the construct, the count of ticks, and `running`. It declares the input types `time/advance` and `time/set-running`.
- The clock is an input subsystem. While `running` is true, the clock sends `time/advance` at an interval.

These operations follow from the record and the two subsystems (**Proposed**):

| Operation         | Meaning                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| **Pause**, resume | Send `time/set-running`.                                                                                       |
| **Step**          | Send one `time/advance` while the clock is paused.                                                             |
| **Snapshot**      | A model library that holds its own state saves that state as data.                                             |
| **Checkpoint**    | The hub keeps the joined state at one sequence number of the record.                                           |
| **Restore**       | Load a checkpoint into a construct.                                                                            |
| **Rewind**        | Restore the last checkpoint at or before the target, then apply the record from that checkpoint to the target. |
| **Replay**        | Apply a record to a new construct, with or without a changed value. The hub option `record` does it.           |
| **Bookmark**      | Give a name to a point in a record.                                                                            |

The agent sends `time/advance` inputs to run a construct faster than real time. (**Proposed**)

A replay with a changed value answers a question such as "would I have made the jump".

### Bookmarks (**Agreed**)

A **bookmark** is a named point in a record. Rewind and replay use a bookmark as their target.

A bookmark gives the designer and the agent a shared name for a moment, in the way that an entity name gives them a shared name for a thing:

- "Go back to when I entered the room."
- "Replay from where I picked up the grapple, with the higher jump."

A construct makes bookmarks automatically at registered events. Examples:

- the player enters a room
- the player gets an item or an ability
- the player takes damage or fails
- the designer pauses the construct
- the agent makes a change: one bookmark before the change and one after it
- a check of an expectation fails

Each product registers its own events, so each product has its own automatic bookmarks.

A bookmark has more uses:

- **Play from here.** The designer starts play at a bookmark.
- **A start for a check.** A check of "cannot cross the gap without the grapple" starts from a bookmark at the edge of the gap.
- **A report.** "It breaks here" is a bookmark that the agent can open.

A bookmark inside one play session is simple. A bookmark that is kept for a long time is not, because the product changes. See [#479](https://github.com/twin-digital/opus/issues/479).

## The game loop

A game loop has these jobs: a fixed step, an accumulator, a catch-up with a limit, a source of real time, an update of the rules, and a render. This section says which part of Wishem has each job. The facts come from `clock/src/clock.ts` and `clock/src/time.ts`.

| Job                   | Part of Wishem                                                                                                                                                                                                       | State                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Fixed step            | The clock. Each tick is `time/advance { ms: stepMs }`, with the same `ms` each time (50 ms by default). The reason is rule R3.                                                                                       | Built                                                                                    |
| Accumulator           | The clock. At each call of its timer it sends `floor((real time - last) / stepMs)` ticks and moves `last` by that number of steps.                                                                                   | Built                                                                                    |
| Catch-up with a limit | The clock. One call sends at most `maxTicksPerCall` ticks (5 by default) and drops the time above the limit.                                                                                                         | Built                                                                                    |
| Source of real time   | The option `now` of the clock. The default is `performance.now()`, a monotonic clock.                                                                                                                                | Built                                                                                    |
| Pause, step, rewind   | The part `time` (`running` and `stepMs`) and the inputs `time/set-running` and `hub/rewind`. After `time/set-running` and `hub/rewind`, and when the clock starts, the clock measures real time again.               | Built                                                                                    |
| Update of the rules   | One model subsystem, the update subsystem. Each rule of a product that reacts to a tick is a handler in a script that this subsystem runs.                                                                           | Built ([#617](https://github.com/twin-digital/opus/issues/617))                          |
| Render                | A renderer. It draws when the part that it reads changes, so it draws at the tick rate and after the delay of the link. The React renderer also draws a smooth value at each frame between two ticks, one tick late. | Built for the React renderer ([#1556](https://github.com/twin-digital/opus/issues/1556)) |

### Fixed step

A tick has the same length each time, so the same record gives the same state (rule R3). Rewind and replay need this. The delta of a tick is the payload `ms` of `time/advance`. The part `time` holds `now` (the sum of the deltas), `ticks`, and `running`. It can also hold `stepMs`, the length of a tick.

### Catch-up and the source of real time

The accumulator keeps the time of the construct near the real time. When the timer is late, the clock sends more than one tick in the call. When more than `maxTicksPerCall` ticks are due, the time of the construct runs slower than the real time for that moment. This stops a loop of more and more work.

`performance.now()` does not jump when the user or the system changes the clock of the computer. A timer such as `setInterval` is not exact, and the accumulator corrects the count of ticks. The hub runs in a Node.js process (rule R21). The clock of a construct runs in the same process. A tab of a web browser can slow a timer when the tab is not in front, and a Node.js process does not have this problem.

### Not built

- **Interpolation in other renderers.** The PixiJS renderer and the Godot renderer draw no frame between two ticks.
- **A step length that changes.** The step length is set when the clock starts. A product cannot ask for a different rate while it runs.
- **The cost of a tick.** Each tick is an input in the record and goes to each listener and through each link. The cost for each tick of each listener is not measured. The [report of 2026-12-08](milestones/smooth-motion-measurement.md) gives the time of a whole tick of the model of the full size, with one link client and with none. In that report, the 95th percentile of the tick time at the step of 16 ms with one link client is 1.58 ms. The record has a limit ([#533](https://github.com/twin-digital/opus/issues/533)).

### Decision: the update subsystem (**Agreed**)

One model subsystem is the update subsystem. It runs the handlers of the scripts in an order that the specification of the update subsystem gives. A script is code that this subsystem runs. It is not a subsystem. (rule R22)

The part `update` holds the version of the code of the scripts and the digest of its set. A construct keeps each version that its process loaded. A rewind, a step back, and a replay in the same process run each recorded input with the version of its position, and the next input runs the code that the process loaded last. A replay in a process that does not have a version, or has other code for it, fails with the version in the error. The record holds the text of the code in the parts `code` and `product-code`. A replay in a different process (`recordedLibrary` of `construct-manager`) loads the code of the record for each version that the record needs. A version with no code, or with code that does not load in that process, fails in the same way. A reload is the input `update/reload`: it keeps the live state and sends `reload`, not `start`, to the components of the changed scripts.

The scripts `Count` and `Color` of the sample product are its first scripts. The changes are [#617](https://github.com/twin-digital/opus/issues/617) and [#843](https://github.com/twin-digital/opus/issues/843). The declaration of a behavior in the model, the prompt, the history, and the replacement of code while the product runs belong to the behavior feature ([#481](https://github.com/twin-digital/opus/issues/481)).

### Tasks (**Proposed**)

A task is a handler that `task()` marks. A script uses a task for work that takes time or needs the network, for example a call to an image service. The update subsystem does not call a task handler. It puts a mark in the part `update`. The subsystem `tasks` then sets the status of the component to `working`. A task runner starts the task and sends the result as an input. Because the result is an input, the record shows each task, and a rewind or a replay never runs a task again. A task that has no runner at the start becomes `interrupted`.

One task runs for each component at a time. A second `update/send` for a working component is refused.

A task runs only in a task process. A process that holds the hub or a link never runs task code. The task process is a child process with the permission model of Node.js and `--allow-net`. It serves no link and has no connection to the hub. It reads the scripts folder and sends its results, its progress, and its bytes to its parent. Each parent passes them on to the hub of its place. The workbench script process has no network and runs no task. The workbench process starts the task process of the workbench scripts and of each product construct. The product process of a build starts the task process of the build. The container diagram in `docs/architecture/README.md` shows them.

Decision on the time limit (question 1): the default time limit of a task is 120 seconds. A script sets another limit with `task(handler, { timeLimit })`, an integer from 1 to 3600 seconds. The mark holds the limit. A change of the code changes only later tasks. When a task does not end in time, the runner ends it with an error and no writes.

Decision on the progress (question 3): a task can report progress with a short message. Each message is the input `tasks/progress`, so the record holds it and a replay shows the same status. The runner sends the first message at once, and then at most one message in each second for each task. A new message replaces a message that waits. The runner cuts a message to 200 characters. The runner sends no message after the task ends.

A task puts bytes with `bytes.put(data, mediaType)`. The data is at most 32 MiB. The put resolves after the byte index of the construct holds the entry, so the result can refer to the hash.

A task gets the secrets that the sidecar of its script declares, in `context.secrets`. The mark holds the declared names. The parent of the task process reads the secret store at each run and gives the values only to the task process. The parent has a secret guard, which refuses or masks a value that comes back from the task process. See "Secrets".

A task result can write into the target of a `component` field with the key `through`. A write that changes a field of the target sends `changed` to the target, in the input of the task result. The task handler of the target gets a mark. Thus tasks form a chain: the result of one task starts the task of its target.

A task result can also add assets with the key `newAssets`. A new asset goes into the model of the task component, or, with `product: true`, into the product. The new assets apply first, so an own prop and a write `through` of the same result can name them. A new component gets no event. The record holds the IDs, so a rewind and a replay add the same assets.

Each mark has a path. The path is the list of the components of the chain, from the first task to the component of the mark. A mark that no task result made has the path of its own component. The mark of a target has the path of the task result and then the target. The runner copies the path of the entry into `tasks/result`, so the record holds the path of each result.

A path holds a component one time. When a task result changes a field of a component on its own path, the input applies no write of the result. The entry of the task component becomes `failed` with the error `The write through the reference "<prop>" enters a cycle: <cycle>.` The entry of the target gets `cycle`, the path and then the target. The part `update` holds no fault. A write that sets the value that the field already holds is not a cycle. The validation of the model also gives a warning for a cycle of component references. The warning does not stop the model.

When the target already has a working task, the mark of a chain waits in `pending` of its entry. The mark starts when the working task ends. A stop or an interrupt of the task removes the pending marks. Each chain has its own path, so a target can run one time for each chain that reaches it.

### Decision: interpolation in a renderer (**Agreed**)

The direction is interpolation in a renderer. A renderer keeps the state of the last two ticks. At each frame of its own, it draws a value between them from its own real time. A user sees smooth motion at each frame rate, one tick late.

The model says which fields a renderer draws between two values (for example a position) and which fields jump (for example a text or a color name). The key `smooth` of a `number` field is this fact of the model. The React renderer draws a smooth value between two ticks. The PixiJS renderer and the Godot renderer draw each state as it comes.

## Storage

The text that defines Wishem does not say "folder" or "file" for where a model is stored. Storage in files is the method of one storage subsystem. (**Agreed**)

These items are **Proposed**:

- The **store** is the built-in model subsystem that holds the definitions and the entities. A write is an input to the store. The package `core` holds the code of the store. `core` is a current name in the code.
- The authored state is the state of the stores of the workbench construct. A storage subsystem keeps each store.
- A **storage subsystem** keeps the authored state. It has one job, and it attaches two subsystems. Its output subsystem writes each change to files. Its input subsystem sends an input when a file changes on the disk. Only the storage subsystem knows that the authored state is in files.
- The storage subsystem also keeps the bytes of the model: the asset files in `assets/`, the map `asset-files.json`, the byte files in `bytes/`, and the hidden store `.wishem/blobs/`. A save of an asset file in an image editor is a new version of the asset.
- The live state is the joined state of a product construct. The store of that construct starts from the authored model that the workbench gives to the construct.
- The live state is in memory. Its durable form is a checkpoint and the record.

### Secrets

The **secret store** is one file of the user, outside each project. It holds the values of the secrets that scripts need. A script declares the names of its secrets in its sidecar. The store is not part of the model: no input, record, joined state, or file of a project holds a value. The workbench process serves only the names to the page, and the page sets and removes a value through routes of the workbench process.

A value leaves the parent of a task process only in the message `run`. The workbench uses its own store for the tasks of its scripts and of the product construct. `wishem start` and `run.mjs` of a build use the store of the user who runs them. The **secret guard** of the parent refuses a task result, a put, or a get that holds a value, and a refused result is in the record as the error of `tasks/result`. It masks a value in an error, a progress message, and a line. A replay or a rewind reads no store.

The guard stops a leak by accident. It finds the exact text of a value, its URL-encoded text, and its JSON-escaped text. A task has the network, and a script can ask for each name of the store, so the guard does not stop code that is written to attack ([#1356](https://github.com/twin-digital/opus/issues/1356)).

## Processes and links

A **process** is a running thing that holds subsystems. (**Agreed**)

- A process has one language. Example: a hub in a Node.js process, and a renderer and physics in a Godot process. (**Agreed**)
- A construct runs in one process or in more than one. (**Agreed**)
- Inside one process, a subsystem and the hub use direct calls. Between two processes, they use a connection. (**Agreed**)
- A process holds zero or more hubs. Example: fifty previews of a sprite are fifty small constructs in one process. A page that holds only a renderer has no hub. (**Proposed**)

These items are **Proposed**:

- In the process of the hub, a port is direct calls.
- Between processes, a **link** carries a port. A link is a versioned protocol of JSON messages on a WebSocket.
- One link carries the subsystems of one process.
- The side of the hub sends the joined state at the start. With each applied input, it sends each part that changed, as a whole part or as a patch of its changes. The other side sends inputs.
- A process that does not hold that hub holds a **remote port**. The remote port keeps the link, and it gives the subsystems of that process the three operations of a port.
- A remote port exists in TypeScript, for a page in a web browser, and in GDScript, for Godot. The package `renderer-godot` holds the remote port in GDScript.
- A model subsystem in a process that does not hold that hub must apply each input and confirm it before the hub continues. The protocol reserves the messages for this case. The design has no such model subsystem.
- Two subsystems in one process that does not hold that hub can share data that is derived from the joined state. State that is not derived goes through the hub, as a part of a model subsystem.

## Workbench and product

The workbench is its own construct. It does not hold the subsystems of the product. (**Agreed**)

These items are **Proposed**:

- The workbench construct has the store `store` for the model of the workbench. It has the store `product` for the **mounted** product. The store `product` validates the product model alone, and the product model refers to nothing of the workbench.
- The workbench construct has the model subsystem `constructs`, which holds the list of the product constructs that must run.
- The `wishem` command with `--product` holds the construct list and the construct manager in the same way, with no page.
- The workbench construct has the **construct manager**, which reads the list. The construct manager has one job, and it attaches two subsystems: an output subsystem that reads, and an input subsystem that sends. The construct manager does these things:
  - It starts and stops the product constructs. A product construct is a hub in a product construct process, a child process of the workbench process, with the parts `time` and `store`, the rules of the product, a clock, and its own link.
  - It gives each product construct the product model.
  - A fault of a product script ends or fails one product construct process. The workbench continues.
  - It sends each later change of the product model to the product construct as an input.
  - It reports the status of each product construct to the workbench hub as inputs.
- To a product construct, the construct manager is also an output subsystem and an input subsystem. A hub does not connect to a hub.
- Only the construct manager can rewind a product construct. A rewind of the workbench is an undo of the authored state, and the product construct follows it.
- A client steps a product construct back with the input `constructs/rewind`. The construct manager keeps a history of the ticks of each product construct. It rewinds the product construct to the state before an earlier tick. The product construct keeps its `running` value and the changes of the authored state that were made after that tick. A rewind or a replay of the workbench does not step the product construct back again.
- The workbench page has the **run controls** and the **stage** for the product construct `play`. The run controls send each input through the input port of the page to the workbench construct, so the record of the workbench holds each action of the designer. The stage reads the product construct through its own link, at the path `/constructs/<id>/link` of the page address. It gives the views an input port that accepts only `update/send` and `tasks/stop` and refuses each other input with `not-permitted`.
- The agent connects to the workbench construct through a link.
- The workbench construct has no clock and no part `time`. It has the record, so it has undo and rewind.
- The workbench construct has the update subsystem when it has scripts. The workbench scripts run in the **workbench script process**, a Node.js child process of the workbench process. The workbench process holds a proxy for the update subsystem. The proxy runs no rule: it makes one call to the child process for each input and applies the answer. The child process runs with the permission model and has no link. (**Proposed**)
- A view sends a custom event with `wishem.send(name, values)`. The input `update/send` carries the name and the values, and the script of the component of the view handles it. (**Proposed**)
- A fault of a workbench script holds the scripts. The workbench still accepts each input of the store, so the designer can correct the model. The input `update/resume` clears the fault. The proxy does not start the workbench script process again after a failure of that process. The designer restarts the workbench. (**Proposed**)
- A change of the scripts folder loads the scripts again in the workbench script process. The reload is the input `update/reload`. It keeps the state. (**Proposed**)

### The wish box

The wish box is the dock of the workbench page. It holds the conversation with the agent and the prompt box. The agent states its answer with the tool `reply`. The answer has a text, a tag `game` or `workbench` for each change, and the assumptions that the agent made. The tags and the assumptions are the form of R16 (see `rules.md`).

Each wish carries the last 6 turns of the part `agent` and the selection of the page. The conversation lasts for the run. The undo of a wish runs the undo check: when the rewind also removes later changes that the wish did not make, the dock names them, and the designer confirms with `Undo all`.

## Renderers

### The renderer contract

A renderer is an output subsystem with more requirements. It follows the **renderer contract**:

1. It draws from the live state of a construct.
2. It gives a screenshot on request.
3. It maps a point on the screen back to the entity drawn there.
4. It draws tool overlays, such as a ring that shows a distance.

Item 3 is what resolves "the platform to my right" and a click to inspect.

Items 2 and 3 are requests that need a reply. They have no path through the hub. (**Proposed**) A request with a reply through the hub is a possible later addition. (**Agreed**)

The renderer keeps its own objects, such as sprites, layers, and draw order. Wishem does not define them. Example: in a 3/4 perspective the renderer sorts by y position, and the live state has no such order.

Under this contract a pixel-art game can pick PixiJS, a 3D game can pick Three.js, and a card game can pick plain HTML and CSS.

### The three renderers

Wishem has three renderers: the React renderer, the PixiJS renderer, and the Godot renderer. The three renderers use the same TypeScript hub (rule R17). (**Agreed**)

- Each renderer reads the hub through a port. The Godot renderer uses a remote port in GDScript. (**Proposed**)
- The React renderer is the package `renderer-react`. It runs React views and reads a port. The page gives the port. (**Proposed**) The requirements of the package are in `wishem/renderer-html/renderer`.
- The PixiJS renderer and the Godot renderer each have one view. (**Agreed**)
- The Godot renderer is in the package `renderer-godot`. Its view is the Godot view (sidecar kind `godot`). Its runner runs in a Node.js process and starts the Godot application in Docker. (**Proposed**)
- The PixiJS renderer is the package `renderer-pixi`. Its view is the PixiJS view (sidecar kind `pixi`). The package `pixi-page` holds a page that reads the sample construct through a link. (**Proposed**)
- The view of the PixiJS renderer is `ClearColor`. The view of the Godot renderer is the same. Each clears the viewport to a color that a field gives. (**Proposed**)
- The proof that a renderer works is a screenshot that changes when the clock advances. (**Proposed**)

### Views (**Agreed**)

A **view** is content of the product. A renderer supplies the code that loads, mounts, and runs views.

- Each renderer provides its own kind of view. Wishem does not define one set of visual components for all renderers.
- A view has the shape of a behavior: code that is attached to a component type, with the fields of the component as its inputs. A view is not a behavior: a renderer runs a view, the hub never loads it, and a view changes state only through the inputs that it sends with `wishem`. The store changes the state.
- A sidecar attaches a view to its component type by the ID of the component type, and its prop map maps the name of each prop to the ID of a field. A component type that has no view is not drawn.
- The fields in the component type definition are the source. The types of the props of a view are generated.
- A view gets the fields of its own component type. When the same data needs more than one view, the data is in one component type, and each view has its own component type with a field that refers to the data. A field of the type `reference` gives the view the picture of the entity that it names. A field of the type `reference-list` gives the view a list of such pictures, in the order of the value. An entity that a component with a view names is held: the renderer draws it only in the picture of its holder, and a reference to an entity on the path draws nothing.
- A view is a pure function of its props. A view holds no state.
- A renderer imports the model. The model never imports a renderer (rule R1).

The views of a product are with the product, in one folder for each renderer. (**Proposed**)

A product has two sides (**Proposed**). The **model side** is the definitions, the behaviors, and the authored state. The **presentation side** is the views for one output subsystem. The presentation side is code of the product and is not part of the model. The I/O rule is the test: the model gives the same result when the output subsystem is removed. A workbench has the same two sides.

A component of a renderer can hold **transient state**. State is transient when all three of these things are true:

1. A reload of the page loses it with no harm to the designer.
2. No other part of the page, and no behavior, reads it.
3. The agent does not need it to know what the designer did.

Examples of transient state: hover, focus, the open state of a select, the scroll position, the caret, and text in a control before the designer commits it. The text in the prompt box is transient now. The selection of the product panel is also transient state.

Each other state is in the model. An event in a view sends an input to the hub.

Reason: the web browser holds focus, hover, the scroll position, and the caret, so no HTML renderer can put them in the model. Each change of a value in the store of the workbench is an input, and the storage subsystem writes it.

### Adapters

An adapter connects a library to a subsystem. An adapter is written when a product first picks that library (rule R7). The first game pays for one adapter in each subsystem that a library provides. The PixiJS renderer and the Godot renderer are the exception that rule R7 gives.

A built-in subsystem needs no adapter. A library can replace a built-in subsystem through an adapter. Example: an ECS library as the store.

## Distribution

- A product is distributed as a product build: a folder and its `.tar.gz` archive that `wishem build` writes. The build holds `run.mjs` (the product process, which starts the construct process) and `construct.mjs` (the construct process, with the hub, the subsystems, the clock, the product scripts, and the product packages that they import), the model, and optionally the page and a Godot pack. (**Proposed**, decision of the lead agent in #543)
- An end user runs the build with `node run.mjs` on a computer with Node.js 24. The build needs no checkout, no package manager, and no `node_modules`. A Godot renderer runs with the Godot 4.7.2 of the end user. (**Proposed**, decision of the lead agent in #543)
- For the MVP, the hub of each construct is in a Node.js process, and each renderer reads it through a link. The product process holds the hub, and the page and the Godot application reach it through the link. (**Agreed**, owner, 2026-11-27)
- The build holds no module of the workbench. The builder checks the module list of each bundle at each build.
- Each archive holds the notice "All rights reserved." and the licence text of each third-party package that a bundle holds. Wishem has no licence. (**Agreed**, owner, 2026-11-27)
- A release of Wishem is the changesets release `@thrashplay/wishem@<version>` that the CI run of `main` makes when the Version Packages pull request merges. It holds the sample product build and the workbench archive. (**Agreed**, owner, 2026-11-29, [#851](https://github.com/twin-digital/opus/issues/851))
- The workbench is distributed as a workbench archive: one `.tgz` file of an npm package (`@thrashplay/wishem`, private) that holds the Wishem packages. The release `@thrashplay/wishem@<version>` holds it (see the item above). (**Proposed**, decision of the lead agent in #544)
- The designer installs the workbench with `npm install --global <archive>`. npm gets the third-party packages from the npm registry. The designer needs Node.js 26 or later and npm, and no checkout and no pnpm. (**Proposed**, decision of the lead agent in #544)
- The designer makes a project folder with `wishem new <folder>` and starts the workbench with `wishem workbench`. The folder holds the model of the workbench and the product, and the pnpm workspace files `pnpm-workspace.yaml`, `workbench/package.json`, and `product/package.json`. The installed workbench holds the pnpm that it runs: the designer installs no package manager, and each start installs the packages of the project. The workbench writes `.wishem/` of the project and no file in the install folder. The folder `.wishem/blobs/` is a cache. The folder `.wishem/replaced/` is no cache: it holds the files that a rewind replaced. (**Proposed**, decision of the lead agent in #544)
- The hub stays in a Node.js process: the workbench process holds the workbench hub, and each product construct runs in a product construct process. The page reaches the hubs through links. (**Proposed**, decision of the lead agent in #544)
- `wishem build` runs in an installed workbench and writes the same product build as in a checkout. The notices never name a package of Wishem as a third party. (**Proposed**, decision of the lead agent in #544)
- No package of Wishem is published to npm unless the owner agrees. (**Agreed**)

## Directives

A **directive** is natural-language text from the designer that Wishem stores and keeps the product in agreement with. There are three kinds. (**Agreed**)

"Directive" is an internal term. The tools and the agent use the names of the three kinds with the designer.

| Kind                | What it produces                  | Runs                    |
| ------------------- | --------------------------------- | ----------------------- |
| **Behavior prompt** | A function                        | Again and again in play |
| **Asset prompt**    | An asset: a sprite, a room layout | Once, and on a reapply  |
| **Expectation**     | Nothing. It constrains.           | When the agent checks   |

### Behavior prompts

Where a traditional editor has a code editor with a function, Wishem has a text area with the designer's description of the behavior (the "behavior prompt"). The agent writes the function behind it.

A behavior has these parts (**Agreed**):

| Part        | Content                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Prompt**  | The designer's description. This is the source.                                                                           |
| **Code**    | The function that the agent wrote from the prompt.                                                                        |
| **History** | Every version of the behavior, viewable over time. The agent wrote a version from a prompt, or a person wrote it by hand. |
| **Fields**  | Declared values. Answers to clarifying questions become fields.                                                           |
| **Checks**  | Small repeatable tests that the agent writes from the prompt.                                                             |

The source of a behavior is a wish (the agent writes the code from it) or code that a person wrote. Other sources are possible later, for example rules as data. A script is the code of a behavior that runs. The runtime runs only scripts. (**Agreed**, #839) Question #1038 asks for the text of rule R9.

How the agent writes and runs a check is not designed. See [#481](https://github.com/twin-digital/opus/issues/481).

Two kinds of problem have two different fixes (rule R9):

- The code does not do what the prompt says. This is a bug. The agent changes the code.
- The code does what the prompt says, and the designer does not like it. The designer changes the prompt or adds to it.

**Kept code.** The code for a behavior is stored. When the prompt changes, the agent edits the stored code and changes only what the new prompt requires. It does not write the code again from the start (rule R11). (**Agreed**)

**Fields from answers.** If the agent asks how far the whistle carries and the answer is 8 tiles, `range = 8` becomes a field. The designer can change the field by hand without a request to the agent. (**Agreed**)

**Names are links.** "Shift whistle", "goat", and "docile" in a prompt point at registered things. If the meaning of `docile` changes, the agent knows which behaviors to check again. The tools show these links to the designer. See "Recognized names in text". (**Agreed**. The details are open.)

**IDs and labels (Agreed for a component type, a field, an entity, and a component).** A component type, a field, an entity, and a component each have an ID that does not change. The ID has a prefix for the kind of thing, an underscore, and a UUID. A component type and a field each have a label. The designer sees the label and can change it at any time. Code and links use the ID. The authored state refers to component types and fields by ID. The ID is not usually shown.

### Native behaviors

A person can view and edit the code behind a behavior. The edit makes a new version in the history, written by hand. (**Agreed**) A behavior whose current script a person wrote is a **native behavior**. (**Agreed**, #839)

A native behavior is not locked. The designer can give it a new prompt. The agent then writes a new version, and the behavior is not native. (**Agreed**)

The script `Count` of the sample product is a native behavior that the update subsystem runs. It stands in for the behavior feature (issue #481).

The update subsystem runs the handler of a script one time for each enabled component of its component type, in the order of the model. It does not run the handler for a disabled component, or for a component of a disabled entity.

The agent starts the new version from the current code, as for each other prompt change (rule R11). A hand edit to code has the same problems as a hand edit to a generated room: the prompt does not describe it, and a later change can remove it. (**Proposed**)

### Asset prompts

An asset prompt has a one-time effect. "Break up the floor with rubble piles" places rubble once. It does not create a function that runs during play. Prompts that seed a map are asset-generating prompts, the same as prompts that make sprites.

- The prompt is always stored with its result. (**Agreed**)
- The agent records the provenance of each thing that the run produced, so that a reapply can replace it. (**Agreed**)
- The designer can change the prompt and select **reapply**. (**Agreed**)
- The designer can also edit the result by hand, for example by a drag. (**Agreed**)
- A hand edit is lost on a reapply unless the prompt was changed to match. The system warns first. (**Agreed**)
- A hand edit is not written back into the prompt. Why the designer moved a rubble pile is not obvious: nearer to one thing, farther from another. A guess is brittle. (**Agreed**)

Random map generation that runs during play is a different case. It is a behavior, not an asset prompt.

### Provenance (**Agreed**)

**Provenance** is the record of what made a thing in the authored state and what changed it since. Each rubble pile has its own provenance, so a warning can name the one changed pile.

Provenance has two facts. Each fact has one of three sources.

| Fact                 | An asset prompt                        | The designer, by hand                 | The agent, on a request with no stored prompt |
| -------------------- | -------------------------------------- | ------------------------------------- | --------------------------------------------- |
| **Made by**          | "Break up the floor with rubble piles" | The designer puts a goat in the room. | "Add a goat by the east wall."                |
| **Changed since by** | A later prompt that adjusts the thing  | A drag                                | "Move the platform to my right."              |

A request with no stored prompt cannot be applied again. For a reapply, it has the same effect as a hand edit.

Provenance applies to authored state only. A thing that is made during play has no provenance. It has a link to the thing in the authored state that made it. Example: a goat that appears after the first crossing links to the rule that made it appear, and that rule has provenance.

A change that the agent makes in a paused construct gets provenance when it is written to the authored state.

A long chain of links between things that are made during play can make the first source slow to find. This is not a problem now, and no design exists for it.

### What a reapply affects (**Proposed**)

A reapply can affect three groups of things.

| Group                 | What is in it                                                                                                                            | Known from                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1. Made by the run    | The walls of the room, the gap, the iron ring                                                                                            | Provenance                 |
| 2. Depends on group 1 | Things that were put in the room later, and things attached to them or put in position against them                                      | Relations between entities |
| 3. Refers to group 1  | Exits from other rooms, expectations on the room, behaviors with prompts that name the ring, bookmarks and checks that start in the room | Links by ID                |

The agent can find all three groups only if provenance, declared relations, and IDs all exist.

Two kinds of reapply are possible. This area needs a brainstorm in milestone 4.

- **Refresh.** The agent replaces only the things that the run made. The subject of the prompt, such as the room, keeps its ID. A thing that is still there after the change keeps its ID.
- **Regenerate.** The agent makes the result again from the start.

The designer selects the kind, or the agent selects it from the change to the prompt.

### Managed execution of a prompt (**Proposed**)

This is a placeholder for a design. The agent does not only run an asset prompt. It manages the run. The work has these parts:

1. Select the kind of reapply.
2. Find what the run affects, in the three groups.
3. Show the designer what will change before it changes.
4. Keep the IDs of the things that stay.
5. Make the change.
6. Find the errors that the change caused, such as a thing in a position that is no longer correct or an expectation that fails.
7. Report those errors to the designer.

### Expectations

The idea of an expectation is agreed. The mechanism is not designed. The points below say what an expectation is for. They do not say how the agent checks one. See [#483](https://github.com/twin-digital/opus/issues/483).

An expectation states, in natural language, something that must stay true. It is stored with the thing it describes. Example on a room: "cannot cross the gap without the grapple".

- The agent checks a change against the expectations that the change can affect. It does this the way a tester does manual testing. (**Agreed**)
- The agent can turn an expectation into a deterministic automated test. (**Agreed**)
- The agent does not simulate the whole game with every power-up to find effects that no expectation covers. (**Agreed**)
- When the agent notices such an effect, it tells the designer as a remark and does not block the change. (**Proposed**)

## Tools

The designer sees the product through tools: a view of the screen, an inspector, tables of the registered kinds, a world map. The workbench holds the tools. See the wireframe in `examples/`.

- Tools are built as the project needs them. Each project can have tools that only it uses. (**Agreed**)
- A table and an inspector for any registered kind are derived from its declaration. A hand-built panel is the exception. (**Proposed**) The product panel of the workbench page is the first inspector (#537).
- A toolkit exists so that the agent can add a tool without building an editor from nothing. (**Agreed** as an expected part of the base)

### Recognized names in text (**Proposed**)

The tools highlight each known name in text. This applies to directives, to the designer's messages, and to the agent's replies. It also applies while the designer types.

A name is known if it is in one of these sets:

- the names of things in the product, such as "goat" and "the Kiln"
- the kinds that the product registered, such as "status" and "item"
- the terms of Wishem, such as "expectation", "bookmark", and "reapply"

The highlight has these effects:

- **Confirmation.** The designer sees that a name refers to the intended thing.
- **A signal for a new thing.** A name with no highlight is not known. In "the goats stay docile until the shift whistle blows", no highlight on "shift whistle" shows that the agent must create it or ask about it.
- **A way to the thing.** The designer selects a highlight to open the thing that it names.

There are two levels of recognition. A match against the registry is immediate and needs no agent. After the agent reads the text, it confirms what each name refers to, and the tools show that the link is confirmed.

A highlight means that a name is known. It does not mean that the agent understood the sentence.

For a directive, the confirmed links are stored with the text. When a thing gets a new name, the agent can then update or report each directive that refers to it.
