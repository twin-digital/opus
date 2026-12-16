# Glossary

> Blueprint, not a specification. See `README.md` for the status labels.

Use one term for each concept. Use these exact terms in specifications and in code.

The designer sees only some of these terms. The agent and the tools use the terms for the things that a designer makes and does: behavior prompt, asset prompt, expectation, bookmark, reapply. The other terms are internal. With the designer, the agent uses the words of the product. Example: the agent says "the game" when the product is a game.

Terms in each group are in alphabetical order.

## People and roles

**Agent**: The AI that builds and changes the product for the designer. The designer can call it Wishem, 'shem, or 'shemmy.

**Designer**: The person who directs the product. The designer gives direction in natural language and does not need to read code.

**Owner**: The person who owns the Wishem project and confirms its decisions.

**Wishem**: The environment that a designer uses to make a project. Also the name of the agent.

## The project

**Assets section** (**Proposed**): The part of the product panel, below the list of entities, that shows each asset of the model of the panel with a thumbnail, its labels, its short ID, and its number of uses. It has the controls of the **import**.

**Model side** (**Proposed**): The definitions, the behaviors, and the authored state of a product or of a workbench. The model side is the model.

**Mount** (**Proposed**): To put the model of a product in the workbench construct. The product model is the store `product` of the workbench construct. The store validates it alone, and it refers to nothing of the workbench. A storage subsystem of its own keeps it.

**Package request** (**Proposed**): The question that the agent sends to the designer when it calls `addPackage`. It names the package, the side, the version, the range, the size, the number of dependencies, and the install script of the package itself. The agent adds no package without the approval of the designer, who selects **Allow** or **Deny** (**Agreed**). A request that has no answer in 10 minutes expires. A wish has one open request at a time. The part `agent` holds it, and the record holds the metadata and the answer (`agent/ask` and `agent/approve`).

**Pinned pnpm** (**Agreed**): The pnpm of the npm package `pnpm` with an exact version, which `@thrashplay/wishem` depends on. The workbench runs its `bin/pnpm.mjs` with its own Node.js, and finds it from its own module location, not with `PATH`. The designer installs no package manager.

**Presentation side** (**Proposed**): The views of a product or of a workbench for one output subsystem. The presentation side is code of the product. It is not part of the model.

**Problem list** (**Proposed**, #1636): The list of the problems of the product that the workbench shows. It is the part `problems` of the workbench hub: a map from a key (one for each source, for example `model`) to the present problems of that source. Only the problem list (`attachProblemList` of `core`, the port `problems-reporter`) writes the part, and it writes its lists again after a rewind and at a start, so the part never holds an old problem.

**Product**: The part of a project that the designer ships. A product is a model. This is an internal term. With the designer, say the word for the kind of product, such as "the game".

**Product scripts** (**Proposed**): The folder of the scripts of a product. A script is a file with a handler for each event of a component type, a sidecar with the prop map, and a generated file with the types of the props. Each product construct process loads the product scripts, and the update subsystem of the product construct runs the handlers. The designer names the folder with the option `--product-scripts` of the `wishem` command and of the `start` script. Before the start, the command checks the scripts in a child process.

**Product panel** (**Proposed**): The tool of the workbench page that lists the entities of the mounted product or of the workbench model, and changes and clears their field values. It is derived from the definitions of that model. The select `Model` gives the part that it reads, `product` or `store`. It sends `product/<operation>` or `store/<operation>`. It has the **assets section**.

**Project**: What a designer makes with Wishem. A project has two parts: the product, and the workbench. The workbench holds one authored model, and that model contains the model of the product. The product knows nothing about the workbench.

**Project packages**: The npm packages that a project installs: the files `pnpm-workspace.yaml`, `workbench/package.json`, `product/package.json`, and `pnpm-lock.yaml`, and the folders `workbench/node_modules/`, `product/node_modules/`, and `node_modules/.pnpm/`. The project is a pnpm workspace with one package for each side. The start of the workbench installs them. No install script runs. The part `packages` (`createPackages` of `core`) holds the three files and the **Install state**.

**Side**: The workbench or the product of a project, as a package of the pnpm workspace. A script imports only the packages of its own side (**Agreed**). Not the same as **Model side** and **Presentation side**, which are parts of a model.

**Run controls** (**Proposed**): The tool of the workbench page that runs, pauses, resumes, steps, steps back, and stops the product construct `play`. It reads the part `constructs` and sends `constructs/start`, `constructs/stop`, `constructs/send`, and `constructs/rewind` through the input port of the page. It shows the status, the tick, and the time of the product construct.

**Stage** (**Proposed**): The area of the workbench page that draws the product construct `play` with the React renderer and the React views of the product. The stage reads the product construct through a link of its own, and it sends no input to it. Not the same as the **stage** of a pipeline.

**Workbench**: The part of a project that the designer uses to make the product. The workbench shows and changes the product. It holds the tools. A workbench is a model that is made with Wishem. It is not a game. The workbench runs as its own construct, and that construct does not hold the subsystems of the product. The workbench construct can have scripts of its own.

## The model

**Asset**: A thing in a model that is not live: it gets no event, it has no place in the model order, and no renderer draws it. An asset is the ordered list of its components, and it has the flag **enabled**. A field of the type `asset` or `asset-list`, or the candidate of an image item, names it, and a renderer draws that use. An asset comes from an import of a file, or from a tool of the page that sends `product/add-asset`. Each model has its own assets: the workbench model and the product model. The agent adds an asset with `putImage` and `addAsset`, with the target `workbench` or `product`. Examples: an image, a sprite sheet, a palette. A room layout is not an asset: it is content of the world, entities that an asset prompt makes.

**Asset file**: The file in `assets/` of a model folder, of the workbench or of the product, that holds the current bytes of one `bytes` value of an asset, with a name that a person can read. A person can edit it, also while no construct runs, and the storage subsystem sends the new hash. An import of bytes that no asset file holds writes a new asset file with the stem of the file name. An import of equal bytes also writes a new asset file.

**Asset file map**: The file `asset-files.json` at the root of a model folder, next to `state.json`. It ties each `bytes` value of an asset to its own asset file, with the asset, the component, and the field of the value. It holds no hash. Git holds it.

**Authored state**: The things of a model that the designer or the agent makes and that Wishem keeps: rooms, entity definitions, prompts, expectations, assets. It is part of the model. The stores of the workbench construct hold it (`store` and `product`), and a storage subsystem keeps each one (**Proposed**).

**Behavior** (**Agreed**, #839): The logic that is attached to a component type: what it does, and when. Its source is a wish (the agent writes the code from it) or code that a person wrote. Other sources are possible later, for example rules as data. A behavior also has a history and checks. A behavior also has fields. The table in "Behavior prompts" of `concepts.md` gives the parts.

**Component**: A declared set of fields with optional behavior, attached to an entity or to an asset. Each component has its own ID, a component type, the flag **enabled**, and its place in the ordered list of components of its entity or its asset. An entity can have more than one component of one component type.

**Component reference**: The value of a `component` field: the ID of one component of an entity or of an asset. The component can be in the model of the field or, for a field of the workbench model, in the product model. The field can have a requirement. A component reference that no component or no requirement makes valid is a **reference that is not valid**.

**Component type**: The declaration of a component: its label and its fields. The declaration is data (JSON), not code. A component type can have behaviors. A component type that only one entity uses is normal.

**Content hash**: `sha256-` and 64 hexadecimal digits in lowercase. The value of a `bytes` field. It names bytes that do not change.

**Custom event** (**Proposed**): An event of a script with a custom name. A custom name has lowercase letters, digits, and hyphens, and it is not the name of an event of a construct. The event can carry values: numbers, texts, and booleans. A view sends it with `wishem.send(name, values)`. The input `update/send` carries the name and the values. The update subsystem runs the handler of that name for the component of the view only.

**Definitions**: The declared kinds in a model: component types, entity definitions, and relations. They say what can exist. The registry reports them.

**Enabled**: The flag of an entity, of an asset, and of a component, `true` or `false`, with the default `true`. A component takes part in a construct only when the component and its entity are both enabled. A change of the flag is an input.

**Entity**: A live thing in a model. An entity and an asset are both made of components, and the form has no term of its own. An entity is the ordered list of its components, and it has the flag **enabled**. The entities of a model are in an order. The components of one entity can be in different subsystems.

**Entity definition** (**Proposed**): The declaration of a kind of entity, such as "goat": its name and its component types.

**Event** (**Proposed**): Something that happens in a construct at one point in its time. A behavior can respond to an event. A script gets the events `start`, `enable`, `disable`, `time/advance`, `changed`, and `reload` for a component. It also gets a custom event (see **Custom event**). A construct can make a bookmark at an event. An event is not a hub event.

**Fake image service** (**Proposed**, #956): A local HTTP service that stands in for PixelLab in the automatic tests and in a test guide. It needs a key, gives one known PNG for each valid request, and logs each request. It is the package `@thrashplay/wishem-fake-image-service`. No test calls a real image service.

**Field**: One declared value in a component. A field has one of ten types: `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, or `component`. The value of a `bytes` field is a content hash. A `bytes` field has `accept`, a list of the media types that it accepts. The value of an `asset` field is the ID of an asset. An `asset` field can have `requires`, the ID of a component type that the asset must have. The value of an `asset-list` field is a list of IDs of assets, with no ID two times, and its `requires` applies to each item. The value of an `image-list` field is a list of image items, and the field has no `accept` and no `requires`. An image item is `{ image, candidate?, notes }`. The value of a `component` field is the ID of a component. A `component` field can have `requires`, a list of requirements. A `number` field can have `smooth`: with `true`, a renderer can draw the value between two ticks.

**ID** (**Agreed** for a component type, a field, an entity, and an asset): The name of a registered thing that code and links use. It does not change. It has a prefix for the kind of thing, an underscore, and a UUID in lowercase. Prefixes: `ct_` for a component type, `fld_` for a field, `e_` for an entity, `a_` for an asset, `c_` for a component.

**Image item**: One item of the value of an `image-list` field: `{ image, candidate?, notes }`. The `image` is a content hash. The `candidate` is the ID of an asset of the same model, and it is optional. The `notes` are an object of strings, numbers, and booleans. An image item has no asset file.

**Import** (**Proposed**): The action of the designer that adds PNG, JPEG, and WebP files to the product. The designer drops files on the page or selects `Add image from file...` in the menu `Add image`. The media type comes from the bytes of the file. For each file, the workbench keeps the bytes in the hidden store of the product and adds one asset with one component that holds the hash. The designer can undo an import with a rewind. An import is not a hand edit of an asset file.

**Label** (**Agreed** for a component type and a field): The name of a registered thing that the designer sees. The designer can change it. A change of a label does not change the name of a prop.

**Live state**: The joined state of one construct of a product. It is in memory. Its durable form is a checkpoint and the record (**Proposed**).

**Model**: The definitions, the behaviors, and the authored state of a product or of a workbench. The model subsystems of a construct hold the model. The hub does not hold it.

**Native behavior**: A behavior whose current script a person wrote (**Agreed**, #839). It stays native until the designer gives it a new prompt. Question #1038 asks how rule R9 applies to it. The scripts of the sample product are the first form of it. The update subsystem runs them. They stand in for the behavior feature (issue #481).

**Sample construct** (**Proposed**): The product construct of the sample product, in a Node.js process of its own, with a clock of 500 milliseconds. It serves its link at `ws://127.0.0.1:4750/link`. The renderers draw it. The command `pnpm --filter @thrashplay/wishem-three-renderers construct` starts it.

**Reference that is not valid**: A component reference whose ID no component of the model and of its targets has, or whose target does not meet the requirement of the field. The model stays correct, the value stays, and the validation gives a warning. The store accepts the input that makes it, and the input that removes its target.

**Registry**: The part that reports the definitions. The agent queries it. The registry does not hold the things themselves. The things are in the authored state and the live state. The registry is not a job of the hub. The store holds it (**Proposed**).

**Relation**: A declared field of the type `reference` or `reference-list`. The value of a `reference` is the ID of one entity of the same model. The value of a `reference-list` is a list of such IDs, with no ID two times. A field of the type `asset-list` is also a relation, but it names assets and not entities. Examples: a room contains an entity, and a held item is attached to the hero.

**Reload**: A load of the changed code of the scripts into a construct that runs. It is an input in the record (`update/reload`). It keeps the live state and sends `reload`, not `start`.

**State**: The authored state and the live state together.

**Use**: A component of an entity or of an asset with an `asset` field that names an asset, with an `asset-list` field that names the asset in one of its items, or with an `image-list` field that names the asset as the `candidate` of one of its items. Each item of the list is one use, and each candidate of an item is one use. The assets section shows the number of uses of each asset. A setting of one use only, such as a flip, is a field of the use. A use reads only the enabled components of an enabled asset.

**Waiting script** (**Agreed**, #1567): A script whose prop map names a field that its component type does not have. The components of that type get no event until the field comes back or a reload gives a prop map with no missing field. A wait is not a fault, and it does not pause the time. The part `update` holds the waiting scripts.

## Time

**Bookmark**: A named point in a record. Rewind and replay use it as their target.

**Checkpoint** (**Proposed**): The joined state of a construct at one sequence number of the record. The hub keeps a checkpoint at the start of the record and after each input whose sequence number is a multiple of the checkpoint interval (default 100), and after each rewind. A checkpoint refers to the parts of the joined state and makes no copy.

**Clock**: An input subsystem that sends ticks at an interval. While `running` is true in the state of the `time` subsystem, the clock sends `time/advance` inputs (**Proposed**). A product that is not a game has no clock.

**Play session**: A construct with a player at the controls.

**Replay**: To apply a record to a new construct, with or without a changed value.

**Requirement**: The list `requires` of a `component` field: the fields that the target must have, each with a name and a type, and `accept` for a `bytes` field. A field of the target matches an item when its label is the name, or its prop name is the name, and its type is the type.

**Restore**: To load a checkpoint into a construct.

**Rewind**: To return a construct to an earlier point in its record. A rewind is the input `hub/rewind` with the target sequence number, and its hub event is `applied`. The hub restores the last checkpoint at or before the target and applies the record from there (**Proposed**).

**Script** (**Agreed**, #839): The code part of a behavior: a code file and a sidecar, attached to a component type, with one handler for each event that it listens for. The prompt stays the source of a behavior that the agent writes. A handler also reads the target of a reference with `ref(name)`. The workbench construct also has scripts (the workbench scripts). They run in the workbench script process.

**Secret** (**Proposed**, #950): A key that a script needs, for example the key of an image service. The sidecar of the script declares its name in the key `secrets`. The value is only in the secret store, in the memory of the parent of a **task process**, and in the task process that runs a task of the script. A task reads it in `context.secrets`. No model, record, joined state, route answer, or file of a project holds it.

**Secret guard** (**Proposed**, #1272): The check that the parent of a **task process** applies to each message of the process. It refuses a task result, a put, or a get that holds a value of a secret, and it replaces a value in an error, a progress message, and a line with `[secret <name>]`. It finds the exact text of a value, its URL-encoded text, and its JSON-escaped text.

**Secret store** (**Proposed**, #950): The file of a user that holds the values of the secrets, with the mode 0600; the store makes a missing folder with the mode 0700. It is outside each project. The package `host-nodejs` provides it (`createSecretStore`, `secretStoreFile`). The page gets only the names, through the routes `/@wishem/secrets`. The parent of a **task process** reads the declared values at each run: the workbench from its own store, and `wishem start` and a build from the store of the user who runs them (`userSecretReader`).

**Snapshot**: The state of one model subsystem, saved as data. A model library that holds its own state makes a snapshot and restores it.

**Step** (**Proposed**): One `time/advance` input that is sent while the clock is paused.

**Step back** (**Proposed**): The input `constructs/rewind` with a construct and a count of ticks. The construct manager rewinds the product construct to the state before the tick that is that many ticks back. The product construct keeps its `running` value and the changes of the authored state that were made after that tick.

**Tick** (**Agreed**): The input `time/advance`. A listener sees a tick as the hub event for an applied input. A handler of a script for `time/advance` gets the facts of one tick in its event: `ms`, `ticks`, and `now`.

**Time** (**Proposed**): The `time` subsystem. It is a model subsystem. Its state is the time of the construct, the count of ticks, `running`, and optionally `stepMs`, the step length of the clock in milliseconds. It declares the input types `time/advance` and `time/set-running`.

## Directives

**Asset prompt**: A prompt with a one-time effect that produces an asset or content of the world, such as a room layout.

**Behavior prompt**: The designer's description of a behavior. It is the source of the behavior.

**Directive**: Natural-language text from the designer that Wishem stores and keeps the product in agreement with. The three kinds are behavior prompt, asset prompt, and expectation. This is an internal term.

**Expectation**: Natural-language text from the designer that states something that must stay true. It is stored with the thing it describes. Example: "cannot cross the gap without the grapple".

## Generated things

**Batch size** (**Agreed**, the owner, 2026-11-29, #492): The number of images that one **Generate** of a **generator** makes, an integer from 1 to 8. The default is 1.

**Candidate** (**Agreed**, the owner, 2026-11-29, #954): One result of a generator: a workbench asset with an image component and a **Generation component**. The generator keeps each candidate.

**Generation component** (**Agreed**, the owner, 2026-11-29, #954): The component of a candidate that records how the image was made: the prompt, the settings, the service, the time, and the seed when the service gives one.

**Generator** (**Agreed**, the owner, 2026-11-29, #954): A component of the workbench that asks an outside service for images, keeps each result as a **candidate**, and pushes a list into the next step. The product does not refer to the generator.

**Hand edit**: A direct change by the designer to a generated thing, such as a drag. A save of a code file in a text editor is also a hand edit. The code storage sends it as an input.

**List setting** (**Agreed**, the owner, 2026-11-29, #492): The setting of a **generator** that selects the list that it pushes into the next step: `this batch` or `all`. The default is `all`.

**Managed execution** (**Proposed**): The work that the agent does around a run of an asset prompt: select the kind of reapply, find what the run affects, keep IDs, and report errors.

**Provenance**: For a thing in the authored state, the record of what made it and what changed it since. The source is an asset prompt, the designer by hand, or the agent on a request with no stored prompt.

**Reapply**: To run an asset prompt again. A refresh and a regenerate are the two proposed kinds.

**Refresh** (**Proposed**): A reapply that replaces only the things that the run made, and keeps the IDs of the things that stay.

**Regenerate** (**Proposed**): A reapply that makes the result again from the start.

**Run**: One time that the agent carries out an asset prompt. A run produces things.

**Select step** (**Agreed**, the owner, 2026-11-29, #492): A step that takes one image of a list and pushes it into an image.

## The image pipeline

**Active picture** (**Agreed**, the owner, 2026-12-13, #2332): The picture that an image asset has now, in the `bytes` field of its image component. A build of the product holds only the active picture.

**Costs money** (of a stage) (**Agreed**, the owner, 2026-12-13, #2332): The script of the stage type has a secret. Only an action of a person starts a run of such a stage.

**Label** (of a picture) (**Agreed**, the owner, 2026-12-13, #2332): The name of one picture of a stage or of the pipeline component, `<stage name> <run>.<number>`, for example `Generate 3.2`. The pipeline component has the name `Result`. Not the same as the **Label** of a component type or a field.

**Out of date** (of a stage) (**Agreed**, the owner, 2026-12-13, #2332): The **source hash** of the stage is not the hash that the output was made from. The pipeline component can also be out of date.

**Pipeline** (**Agreed**, the owner, 2026-12-13, #2332): The stages that make the picture of one image asset, in order, and the pipeline component. It is one entity of the workbench model. Each image asset has one pipeline.

**Pipeline component** (**Agreed**, the owner, 2026-12-13, #2332): The component of the type `Pipeline` that gives the result of a pipeline. It holds the list of the stages and the size of the picture. It is not a stage.

**Source hash** (**Agreed**, the owner, 2026-12-13, #2332): A hash of the settings, the input, and the code of the stage type of a stage.

**Stage** (of a pipeline) (**Agreed**, the owner, 2026-12-13, #2332): One step of a pipeline: a component that the list of the pipeline component names. It gets pictures from the stage before it, and gives pictures to the stage after it. Not the same as the **Stage** of the workbench page.

**Stage type** (**Agreed**, the owner, 2026-12-13, #2332): The kind of a stage: a component type of the workbench with the standard fields whose script sidecar has the key `stage`. The stage type `File` comes with Wishem.

## Checking

**Assumption**: A value or meaning that the agent chose without asking the designer.

**Check**: A repeatable test that the agent writes from a behavior prompt or an expectation.

**Check (of code)** (**Proposed**): The result of one run of the code check process for one script or one React view: the problems with file, line, and column, the warnings of the generator, the prop map, and the text of the generated types. The tools `checkScript` and `checkView` give it. A check writes no file. Do not confuse it with **Check**, the test that the agent writes.

**Code check process** (**Proposed**): The child process that the code checker of the package `agent` starts at the first check. It checks the code of a script or of a React view with the TypeScript compiler API in a worker thread. It has no permission to write a file or to start a process, and it runs no code of the designer. It ends at an idle time, at `close()`, and when its parent ends.

## Constructs and subsystems

**Adapter**: The code that connects a library to a subsystem.

**Adapter (of the agent)**: The code that runs one wish with an AI program and gives the result of the run. It has a name and one function, `run`. The Claude adapter and the scripted adapter are two adapters.

**Byte file**: The file `bytes/<hash><extension>` of a model folder, of the workbench or of the product, that holds the bytes of one content hash. Each item image and each `bytes` value of an entity has one. The storage subsystem writes and removes it. Git holds it, and `bytes/.gitattributes` stops git from changing its bytes.

**Byte index**: The model subsystem that holds, for each content hash, the media type, the size, and, for an image, the width and the height of the bytes. It holds no address and no path. A handler reads it with `context.bytes(hash)`.

**Texture cache**: The part of the PixiJS renderer that loads, checks, and keeps one texture for each content hash that a view asks for. It releases a texture that no view asks for, and it never destroys it.

**Built-in subsystem**: A subsystem that Wishem provides. It is in every product.

**Bytes URL**: The URL of the bytes of one content hash. It has the base of the address of a link, with the last segment `bytes/<hash>` instead of `link`. A remote port gives it with `bytesUrl(hash)`. A construct serves the bytes at that URL on the port of its link, and a browser keeps the response with no limit. A GDScript remote port gives `bytes_url(hash)`.

**Code file**: A file in the scripts folder or the views folder of a target: a script, a sidecar, a view, or a text helper file. Its name follows `isCodeFileName`, and it is not in a sub-folder. Its text is in the code part.

**Code part**: The part `code` of the workbench construct and the part `product-code` of a product (`createCode` of `core`). It holds the text of each code file by its path, `scripts/<file>` or `views/<file>`. A rewind and a replay give the code part of the position.

**Code storage**: The input subsystem and the output subsystem of `attachCodeStorage` of `host-nodejs`. It keeps the code part and the files of the code folders of one target in agreement. It sends each hand edit as an input, writes each change of the code part to the files, and moves each file that it replaces to the replaced files. It loads no script.

**Construct**: One hub and all its subsystems. A construct runs in one process or in more than one. Each running copy of a product is one construct, and the workbench runs as its own construct. The hub code is the same for each construct. This is an internal term. With the designer, say the word for the kind of product, such as "the game".

**Construct list** (**Proposed**): The model subsystem `constructs` of the workbench construct. It holds one entry for each product construct that must run: the wanted state, the sequence number of the start that wrote it, the status that the construct manager reported last, and the address of the link. A client changes it with the inputs `constructs/start`, `constructs/stop`, `constructs/send`, and `constructs/rewind`. Only the construct manager reports a status.

**Construct manager** (**Proposed**): The I/O part of the construct of the workbench process or of the Wishem command process that reads the construct list, starts each product construct in a product construct process, and gives it the product model. It reaches each product construct through a link on the IPC channel of its process. It sends each later change of the product model as inputs, passes inputs from a client to a product construct, and reports the status of each product construct. It has one job, and it attaches two subsystems: an output subsystem and an input subsystem. To a product construct, the construct manager is also an output subsystem and an input subsystem. Only the construct manager can rewind a product construct.

**Product construct process** (**Proposed**): The Node.js child process of the workbench process or of the Wishem command process that runs one product construct. It loads the product scripts, serves the link of the construct, and ends when its parent process ends.

**Product build** (**Proposed**): The folder that `wishem build` writes, or the menu item `Build` of the app bar of the workbench writes, and its archive `<out>.tar.gz`. It holds `run.mjs`, `construct.mjs`, `model/` (with the asset files, no byte files, and no hidden byte store), `bytes.json` (when the model has a `bytes` value), `bytes/` (one file for each hash that no asset file holds), `product.json`, `README.txt`, `NOTICE.txt`, `THIRD-PARTY-NOTICES.txt`, and optionally `page/` and `godot/product.pck`. An end user runs it with `node run.mjs`. It holds no module of the workbench.

**Workbench archive** (**Proposed**): The `.tgz` file of an npm package (`@thrashplay/wishem`) that holds the Wishem packages that the workbench needs. The archive writer makes it. A designer installs it with `npm install --global`.

**Installed workbench** (**Proposed**): The workbench after `npm install --global` of a workbench archive. The `wishem` command runs from it. It needs no checkout and no pnpm.

**Archive writer** (**Proposed**): The script `scripts/write-archive.ts` of `workbench-archive`. It writes a workbench archive.

**Project folder** (**Proposed**): The folder that `wishem new` makes. It holds `workbench/model/`, `product/`, `README.txt`, and the pnpm workspace files (`pnpm-workspace.yaml`, `workbench/package.json`, `product/package.json`). The workbench writes `.wishem/` of the folder and of each model folder: the hidden store, which is a cache, and the replaced files, which are no cache. A project folder is the files of a project.

**Product process** (**Proposed**): The Node.js process that an end user starts with `node run.mjs` in a product build. It holds no hub and no script. It starts the construct process (`construct.mjs`), which holds the hub, the subsystems, the clock, and the scripts of the product construct, serves the link at `/link`, and serves the files of `page/` on the same port of `127.0.0.1` (default 4770). With `--godot <path>`, the product process starts the Godot application of the build. It writes no file.

**Godot view** (**Proposed**): The kind of view that the Godot renderer runs, with a sidecar of the kind `godot`. A Godot view makes one node for each component of its component type. Rule R17 gives each renderer its own kind of view, as for the PixiJS view.

**Hidden store**: The folder `.wishem/blobs/` of a model folder, of the workbench or of the product, in the cache of the workbench: the bytes of each hash in `blobs/<hash>`. Only the storage subsystem reads and writes it. An import puts the bytes of a file in it. It is a local cache: a start needs no file of it for a hash that an asset file or a byte file holds.

**Hub**: The part of a construct that connects the subsystems. Each subsystem communicates only with the hub. The hub joins the model data that the model subsystems hold, and gives that data to each subsystem that asks. The hub carries hub events, and it keeps the ordered record of inputs that rewind and replay use. A job belongs in the hub only if a subsystem cannot do it.

**Hub event** (**Proposed**): A message from the hub to each listener of a port. The hub events are few: the construct started, an input was applied, and the construct stops. A rewind is an applied input. No hub event exists for each change of a value.

**I/O subsystem**: An output subsystem or an input subsystem. An I/O subsystem holds no state. Each I/O subsystem can read the joined state and get the hub events (**Proposed**).

**Input** (**Proposed**): Data that a subsystem sends to the hub to change state: a type and a payload. The type has the form `<subsystem>/<name>`, such as `store/set-field` or `time/advance`. The hub gives each input a sequence number and records its source.

**Input map**: The file `<Name>.input.json` of a product views folder. It names one component type, one event, and the actions: which keys give which values of the event.

**Input subsystem**: A subsystem that sends inputs to the hub. Only an input subsystem can send an input (**Proposed**). Examples: gamepad, keyboard, the clock.

**Install state**: The field `install` of the part `packages`. Its status is `pending`, `running`, `installed`, `needed`, or `failed`. A change of a package or a request for an install sets `pending`. A hand edit of a package file sets `needed`. The package storage reports `running`, `installed`, and `failed`.

**Joined state** (**Proposed**): The state of a construct that the hub gives to a reader. It has one part for each model subsystem, under the key of that model subsystem. Each part is immutable.

**Link** (**Proposed**): The connection between the process of a hub and a process that does not hold that hub. One link carries the subsystems of one process. A link is a versioned protocol of JSON messages on a WebSocket.

**Model contract**: The four conditions a library must pass to provide a model subsystem.

**Model library**: A library that provides a model subsystem.

**Model subsystem**: A subsystem that gives the state and the rules of one part of the joined state. The part changes only when the hub applies an input, and the same inputs give the same state. A model subsystem is a pure function: it gets its part and an input, and it returns the new part. A model library that holds its own state is a second form (**Proposed**). Examples: the store, the `time` subsystem, physics.

**Output subsystem**: A subsystem that only reads. It shows or plays a construct. Examples: renderer, sound.

**Package storage**: The input subsystem `packages-files` that keeps the part `packages` and the package files of a project in agreement. It sends each hand edit of a package file, the lockfile of an install, and the install state and installed versions as inputs. Only it can send `packages/set-files`, `packages/lock`, and `packages/report`.

**Path of a task** (**Proposed**, #1264): The list of the components of a chain of tasks, from the first task to the component of a task mark. The mark of a target that a **task result** wrote into has the path of that result and then the target. A mark of a different kind has its own component as its path. A path holds a component one time. A write into a component of the path is a cycle, and the entry of the task becomes `failed`.

**PixiJS view** (**Proposed**): The kind of view that the PixiJS renderer runs: a file with a default export of `create` and `update`, and a sidecar of the kind `pixi`. A PixiJS view makes one display object for each component of its component type.

**Player input subsystem**: The input subsystem of a page that reads the keys and the gamepad of the input maps and sends their values with `update/send`. `attachPlayerInput` of `renderer-react` provides it.

**Port** (**Proposed**): The interface that an I/O subsystem uses to communicate with the hub. A port has three operations: `submit(input)` sends an input, `read()` gets the joined state, and `subscribe(listener)` gets the hub events. Only an input subsystem can use `submit`. A model subsystem gets no port. In the process of the hub, a port is direct calls.

**Process**: A running thing that holds subsystems. Inside one process, a subsystem and a hub use direct calls. Between two processes, they use a link. A process has one language. A process holds zero or more hubs (**Proposed**).

**Prop map** (**Agreed**, #839): The entry `props` of a sidecar of a view or of a script. It maps the name of each prop to the ID of a field. The generator writes it from the labels when the sidecar has none, and does not change it after that. The code of a view uses only its names.

**React view** (**Agreed**): The kind of view that the HTML renderer runs: a React component. A React view that has no sidecar is not attached to a component type.

**Record**: The start and the ordered list of the inputs of a construct after the start, which the hub keeps. The start is a checkpoint. Each input has the sequence number and the source (**Proposed**). The record has a limit (default 100000 inputs). When the list is longer, the hub moves the start to a checkpoint and removes the earlier inputs. Rewind and replay use the record.

**Replaced file**: A code file that a code storage replaced or removed, kept as it was. It is in `.wishem/replaced/<time>-<4 hex>/<role>/` of the model folder of its target. No program reads or removes it.

**Remote port** (**Proposed**): The part that keeps the link to a hub, in a process that does not hold that hub. It gives the subsystems of that process the three operations of a port. It also gives the Bytes URL of a content hash.

**Renderer contract**: The four things a renderer must do.

**Script host** (**Proposed**): The code of the workbench process that starts the workbench script process and calls it. It gives the workbench construct an update subsystem (a proxy) that makes one call to the workbench script process for each input. `startScriptHost` and `attachScriptHost` of `construct-manager` provide it.

**Sidecar** (**Agreed**): A data file beside a view or a script. It holds the kind of the view (a view only), the ID of its component type, and the prop map.

**Storage subsystem** (**Proposed**): The part that keeps the authored state. It has one job, and it attaches two subsystems. Its output subsystem writes each change to files. Its input subsystem sends an input when a file changes on the disk. No other part of Wishem knows that the authored state is in files. It also keeps the bytes of the model: the asset files, the asset file map, the byte files, and the hidden store.

**Store** (**Proposed**): The built-in model subsystem that holds the definitions and the entities. A write is an input to the store. The store holds the list of entities.

**Subsystem**: A part of a construct that has one job. Wishem provides it, or a library provides it through an adapter. A subsystem has one kind, and the hub knows the kind (**Proposed**).

**Task** (**Proposed**, #949): A handler that `task()` of `@thrashplay/wishem-scripts` marks. It can be asynchronous, and it uses the network with the `fetch` of its context. The update subsystem does not call it. It puts a **task mark** for the event, and a **task process** runs the handler. A task gives a **task result**. One task runs for each component at a time. The part `tasks` holds its status: `working`, `idle`, `failed`, or `interrupted`.

**Task process** (**Proposed**, #949): The Node.js child process that runs the tasks. The workbench process starts one for the workbench scripts and one for each product construct process. The product process of a build starts one for the build. It runs with the permission model of Node.js and `--allow-net`. It serves no link and has no connection to the hub. Only a task process runs task code with network access, and a task uses it with the `fetch` of its context. On Node.js 26, the workbench script process has no network. On Node.js 24, the permission model does not limit the network. The parent of the task process gives it the values of the declared secrets with each run, and applies the **secret guard** to its messages.

**Task result** (**Proposed**, #949): The outcome of a task: the writes and the new assets that the handler returns, or an error. The **task runner** sends it as the input `tasks/result`. The update subsystem applies the writes with the usual checks. A result for a task that is not working is refused.

**Task runner** (**Proposed**, #949): The input and output subsystems that attach to a hub (`attachTaskRunner` of `update`). The runner starts each new task in a **task process**, passes the progress, enforces the time limit, and sends the **task result**. Each place attaches it before `update/start`: the script host in the workbench, `startProductConstruct` in a product construct, and `construct.mjs` in a build.

**Update subsystem** (**Agreed**): The model subsystem that runs the handlers of the scripts of a product. A construct has one update subsystem. The package `update` (**Proposed** name) provides it. For one input, it gives each started component at most one event, in the order of the model (a clear that holds a reload gives `reload` and then `changed` to one component), and runs the handler of the script of its component type. Each write goes through the store ([#843](https://github.com/twin-digital/opus/issues/843)).

**View** (**Agreed**): Code that a renderer runs to draw a component type. A view is content of the product, and it is not part of the renderer. Each renderer has its own kind of view. A view is a pure function of its props. A sidecar attaches a view to its component type.

**Workbench script process** (**Proposed**): The Node.js child process of the workbench process that runs the scripts of the workbench construct. It runs with the permission model, and it has no link. The script host starts it, calls it, and ends it. The script host never starts it again after a failure.

## Tools

**Answer (of a wish)** (**Proposed**): The structured reply that the agent gives with the tool `reply`: a text, the changes (each with the target `product` or `workbench` and a text), and the assumptions. The entry of the wish holds it. The last turns of a new wish use it.

**Component type panel**: The panel of one component type in the workbench page. It shows in the place of the product panel. It shows the fields, the script and its status, the views, and the number of entities of the type. Its tab `Wish` holds the stored wish. Its tab `Code` shows an editor for the code of the script and of the views. Press the name of the component type in the inspector to open it.

**Guide topic** (**Proposed**): One Markdown file in the folder `guide/` of the package `agent`. The tool `guide` lists the topics and gives the text of one topic. The name of a topic is the name of its file with no `.md`.

**Kept play-test**: A play-test that the project keeps as the file `product/tests/<name>.playtest.json`. It holds a rule, steps, and the values that a component must have after a step. The tool `keepPlayTest` of the agent writes it, one undo of the wish removes it, and the command `wishem test` runs each one.

**Play-test**: A run of the product that the agent starts with the tool `playTest`. The tool gives the steps to a new product construct with no clock and no tasks, gives the values and the faults, and closes the construct. A play-test changes nothing in the project.

**Read of the game** (**Proposed**): A call of the tool `readGame` of the agent. It gives the time, the values of the listed components, the held fault, and the waiting scripts of the product construct `play`, from one state. It sends no input.

**Stored wish**: The text of the wish that made the script of a component type. It is in the key `wish` of the script sidecar, with the key `by` (`designer` or `agent`). The key `wishCode` of the sidecar holds the code mark: the hash of the stored wish and the code. The status of the script is `From wish` when the code mark agrees with the stored wish and the code, and `Hand-written` when it does not.

**Tool**: A part of the designer's view of the product: a screen view, an inspector, a table, an overlay. A tool of the page reads the joined state and sends inputs through the ports of the page. (**Proposed**) This is not a tool of the agent, and it is not a view.

**Tool (of the agent)** (**Proposed**): One operation of the tool server, such as `query`, `setField`, `writeScript`, or `guide`. The agent calls it to read or change the project, including the code of its scripts and views. It is not a tool of the page (a panel of `workbench-app`) and not a tool of a view (`ViewTools`).

**Tool server** (**Proposed**): The MCP server of the workbench process. It listens on `127.0.0.1` and serves the tools of the agent. A client of a wish session calls it with a bearer token. `startToolServer` of the package `agent` starts it, and the `start` script of `workbench-app` calls that function.

**Write through a reference**: A write of a handler into the target of a `component` field of its own component, with the names of the requirement. The handler returns it in `through`. A write through a reference that is not valid pauses a product construct, and the workbench refuses its input.

**Wish**: A request of the designer that the agent makes into changes. Each wish has a wish ID. The wish ID is the source of each change that the agent makes for the wish.

**Wish session** (**Proposed**): The connection of one wish to the tool server. It has a bearer token and an input port of the hub. The wish ID is the ID of the port. The session ends when the caller closes it or when the tool server stops.

## Planning

**Change**: A unit of work. A change is always an OpenSpec change. Each GitHub issue is planned as one change.

**Milestone**: One row of the roadmap, such as "Agent access". A milestone has one or more changes. It agrees with a GitHub milestone, such as "Wishem: Agent access".

## Terms that are not used

| Do not use                                                  | Use                                                                                                              | Reason                                                                                                                                                                             |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arrangement, instance, wheel, for a running copy of a model | Construct                                                                                                        | One word for the concept.                                                                                                                                                          |
| Attachment interface                                        | Port                                                                                                             | A subsystem communicates with the hub through a port. No formal "attachment" object exists.                                                                                        |
| Client and server                                           | The hub and the remote port, or the two sides of a link                                                          | A link carries a port between two processes. One side has the hub, and the other side has a remote port. See rule R17.                                                             |
| Component, for React code                                   | View, or React view                                                                                              | A component is a part of an entity in a model.                                                                                                                                     |
| Core                                                        | Hub, for the part that connects the subsystems. Store, for the part that holds the definitions and the entities. | "Core" has more than one meaning. The part that connects the subsystems does not hold the model. `core` is a current name in the code.                                             |
| Designer statement                                          | Expectation                                                                                                      | One word for the concept.                                                                                                                                                          |
| Engine, for Wishem as a whole                               | Wishem, or the model                                                                                             | No engine is built ahead of a product.                                                                                                                                             |
| Folder, file, for where a model is stored                   | No term. Write "the authored model of the product".                                                              | Storage in files is the method of one storage subsystem. Only the text about a storage subsystem uses these words.                                                                 |
| Game model                                                  | Model                                                                                                            | A model is not always the model of a game. The workbench is a model, and it is not a game.                                                                                         |
| Game state                                                  | State                                                                                                            | The state of a model is not always the state of a game.                                                                                                                            |
| Game truth                                                  | State and rules                                                                                                  | Plain words for the same thing.                                                                                                                                                    |
| Generation prompt                                           | Asset prompt                                                                                                     | Shorter, and it pairs with "behavior prompt".                                                                                                                                      |
| Host                                                        | Process                                                                                                          | "Host" has more than one meaning: the running thing that holds subsystems, and the code that assembles a construct. `host-nodejs` is a current name in the code.                   |
| Invariant, constraint, requirement                          | Expectation                                                                                                      | An expectation can be soft. Games and physics libraries use "constraint" and "requirement" for other things. "Requirement" is used only for the `requires` of a `component` field. |
| Kernel, microkernel                                         | Hub                                                                                                              | In an operating system, a process runs on the kernel. Here, a process holds the hub.                                                                                               |
| Origin record                                               | Provenance                                                                                                       | Provenance is the usual term for this record.                                                                                                                                      |
| Presentation slot                                           | Output subsystem or input subsystem                                                                              | Input is not presentation.                                                                                                                                                         |
| Project, for a row of the roadmap                           | Milestone                                                                                                        | A project is what a designer makes with Wishem. "Milestone" agrees with the GitHub milestones.                                                                                     |
| Recording                                                   | Record                                                                                                           | One word for the concept. The record of the hub is also the record of changes with their sources.                                                                                  |
| Rerun                                                       | Replay                                                                                                           | One word for the concept.                                                                                                                                                          |
| Runtime, cell, island, for the thing that holds subsystems  | Process                                                                                                          | One word for the concept.                                                                                                                                                          |
| Scene graph                                                 | Model, or the renderer's objects                                                                                 | Use "model" for entities and components. Use "the renderer's objects" for the display side.                                                                                        |
| Simulation, sim                                             | Construct                                                                                                        | An agent helps the designer make a simulation as a product, so the word has a second meaning.                                                                                      |
| Slot                                                        | Subsystem                                                                                                        | Games use "slot" for equipment and saved games.                                                                                                                                    |
| Stored words                                                | Directive                                                                                                        | Internal term for the three kinds together.                                                                                                                                        |
| Subject, for what a workbench shows and changes             | No term. Write "the workbench shows and changes the product".                                                    | The sentence gives the relation in plain words. A second term for the product is not necessary.                                                                                    |
| Truth slot, truth library, truth contract                   | Model subsystem, model library, model contract                                                                   | Plain words for the same things.                                                                                                                                                   |
