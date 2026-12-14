# wishem/agent/guide Specification

## Purpose

Defines the reference text of the agent: the guide folder with one Markdown file for each topic, the tool `guide` that gives the list of topics or one topic, the system prompt file, and the check of the code examples of the guide.

## Requirements

### Requirement: Each guide topic is one Markdown file in one folder

The package `@thrashplay/wishem-agent` SHALL hold the folder `guide/`. Each file in it whose name ends with `.md` SHALL be one topic. The name of the topic SHALL be the name of the file with no `.md`, and SHALL match `^[a-z0-9]+(-[a-z0-9]+)*$`. A file with a different name SHALL NOT be a topic. The title of a topic SHALL be the text of its first line that starts with `# `.

#### Scenario: A new file adds a topic

- **WHEN** the tool server runs, and a person adds the file `guide/sounds.md` with the first line `# Sounds`
- **THEN** the next call of `guide` with no argument names the topic `sounds` with the title `Sounds`, with no restart and no change to code

#### Scenario: A file with a name that is not a topic name

- **WHEN** the guide folder holds `Notes.md` and `draft.txt`
- **THEN** the list of topics names neither file

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `generators`, `image-filters`, `image-pipeline`, `model-contract`, `packages`, `pixellab`, `renderers`, `script-api`, `sidecars`, `stage-types`, `tasks`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, generators, image-filters, image-pipeline, model-contract, packages, pixellab, renderers, script-api, sidecars, stage-types, tasks, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`

### Requirement: The first guide topics

The guide SHALL hold the topics `model-contract` (the model, the assets, the IDs, and the field types), `script-api` (a script, its handlers, its context, a table of the events, and a fault), `view-api` (a React view and its prop `wishem`), `sidecars` (the sidecars and the map of prop names), `renderers` (React, PixiJS, and Godot), and `workbench-and-product` (the two targets).

#### Scenario: The event table

- **WHEN** a person compares the event table of `script-api` with `SCRIPT_EVENTS` of `@thrashplay/wishem-scripts`
- **THEN** the table has one row for each event that a script can listen for, and no other row

#### Scenario: The field types

- **WHEN** a person compares `model-contract` with `FIELD_TYPES` of `@thrashplay/wishem-core`
- **THEN** the topic names each field type, says that a `bytes` field has `accept` and that an `asset` field can have `requires`, and says that an asset is not live, so that no script gets an event for a component of an asset

#### Scenario: The events of a change

- **WHEN** an agent reads `script-api`
- **THEN** the topic gives the events that each change tool causes in a running product construct, the rule for a component that gets a different type, and what a fault of a script does

#### Scenario: A new script in a running product

- **WHEN** an agent reads `script-api`
- **THEN** the topic says that a component of a running product gets `reload` and not `start` for a new script, that `playTest` does not show this case, and that a script does not set a value only in `start`

#### Scenario: The targets

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that a change of the target `product` is a "game" change and a change of the target `workbench` is a "workbench" change

### Requirement: Each code example of the guide passes the type check

Each fenced code block of a guide topic with the language `ts` or `tsx` SHALL be one module that passes the type check of TypeScript against the packages of Wishem. Each fenced code block with the language `json` SHALL be valid JSON. The tests of `@thrashplay/wishem-agent` SHALL check each block of each topic, and a failure SHALL name the file, the line of the block, and the error.

#### Scenario: A correct example

- **WHEN** the tests of the package run, and each example of each topic is correct
- **THEN** the check passes

#### Scenario: An example with a type error

- **WHEN** a topic holds a `ts` block that returns a `number` for a prop of the type `string`
- **THEN** the check fails, and its message names the file, the line of the block, and the error of TypeScript

#### Scenario: A new topic is checked

- **WHEN** a person adds a topic file with a `tsx` block
- **THEN** the check of the next test run includes that block, with no change to the test

### Requirement: The system prompt is one Markdown file

The package `@thrashplay/wishem-agent` SHALL hold the system prompt of the agent in the one file `prompt/system.md`, and SHALL give its absolute path. A person SHALL change the system prompt by an edit of that file only. The system prompt SHALL tell the agent to read and change the project only through the tools, to read `guide` before a first change, to name the target of each change, to tag each change "game" or "workbench" in its reply, and to state each assumption.

#### Scenario: An edit of the file

- **WHEN** a person changes the text of `prompt/system.md`
- **THEN** the next read of the system prompt gives the new text, with no change to code

#### Scenario: The system prompt names the tools

- **WHEN** a test compares the tool names in `prompt/system.md` with the tools of the tool server
- **THEN** the system prompt names each tool, and names no tool that the server does not have

### Requirement: The topic model-contract gives the component field

The topic `model-contract` SHALL name the field type `component`, the form of its value, the form of `requires` with an example, the rule by which a component meets a requirement, and a reference that is not valid: a warning, not an error, a value that stays, and a removal that the store does not refuse. It SHALL say that a reference of the workbench can name a component of the product, and that a reference of the product names only the product.

#### Scenario: The field types

- **WHEN** a person compares `model-contract` with `FIELD_TYPES` of `@thrashplay/wishem-core`
- **THEN** the topic names each member of `FIELD_TYPES`, also `component`

#### Scenario: The example of a requirement

- **WHEN** the check of the code examples of the guide runs
- **THEN** the example of a model with a `component` field and `requires` passes the type check

### Requirement: The topic script-api gives the reads and the writes through a reference

The topic `script-api` SHALL give `ref(name)` of the context, the key `through` of a result with the names of the requirement, the reserved name `through`, the order of the writes, that a write through a reference sends no `changed`, and what a write through a reference that is not valid does in a product construct and in the workbench construct. Its code examples SHALL pass the check of the guide.

#### Scenario: A write through a reference

- **WHEN** an agent reads `script-api`
- **THEN** the topic has a `ts` example of a handler that reads `ref('target')` and returns `through`, and the check of the guide passes for it

#### Scenario: The errors

- **WHEN** an agent reads `script-api`
- **THEN** the topic says that a write through a reference that is not valid pauses a product construct with a fault, and that the workbench refuses the input

### Requirement: The guide gives the tools for images

The topic `view-api` SHALL give each function of the prop `wishem`, also `send`, `assetComponent`, and `bytesUrl`, with a view that draws an image. The topic `renderers` SHALL give the fourth argument of `update` of a PixiJS view, the three states of a texture, the rule that a view keeps its picture while a texture loads, the limits of an image, and the difference that React draws an SVG image and PixiJS does not. No topic SHALL say that a renderer cannot draw an image of an asset.

#### Scenario: An agent writes a view for an image

- **WHEN** an agent reads `view-api`
- **THEN** the topic has a view that reads the component of an asset, gets the URL of its hash, and draws nothing when there is no URL, and the type check of the examples passes

#### Scenario: The SVG difference

- **WHEN** an agent reads `renderers`
- **THEN** the topic says that PixiJS draws no image of the type `image/svg+xml` and that React does

### Requirement: The guide and the system prompt give the check

The topics `script-api`, `view-api`, and `sidecars` SHALL tell the agent to check code with `checkScript` or `checkView`, and SHALL give what the code can import. The topic `sidecars` SHALL say how the check makes a prop map for a sidecar with no `props`. The topic `workbench-and-product` SHALL say that each target can have a scripts folder. The system prompt SHALL tell the agent to correct each problem of a check before it says that code is correct.

#### Scenario: What a script can import

- **WHEN** an agent reads `script-api`
- **THEN** the topic says that a script imports only files of its folder, types of `@thrashplay/wishem-scripts`, the values `task` and `stage` of `@thrashplay/wishem-scripts`, and the packages of the `package.json` of its side (`product/` or `workbench/`), that a package of `devDependencies` gives types only, and that a value import of a file of the folder has the `.ts` path

#### Scenario: What a view can import

- **WHEN** an agent reads `view-api`
- **THEN** the topic says that a view imports only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`, and that a view of the target `workbench` also imports the components of the toolkit from `@thrashplay/wishem-ui` and from no subpath of it

#### Scenario: The examples pass the check

- **WHEN** a test gives each `ts` example of `script-api` and `tasks` and each `tsx` example of `view-api` and `renderers` to the check, with a sidecar and definitions that fit the example
- **THEN** the check gives no problem

#### Scenario: A guide example imports the toolkit

- **WHEN** an agent reads `view-api`
- **THEN** the topic has a `tsx` example of a workbench view that imports `Badge` from `@thrashplay/wishem-ui`, and the check of the target `workbench` gives it no problem

#### Scenario: No tool that writes code

- **WHEN** an agent reads the topics and the system prompt
- **THEN** no topic and not the system prompt says that no tool writes a script or a view, and none of them names the issue #1015

### Requirement: The topic assets gives the assets and the tools that make them

The guide SHALL hold the topic `assets`. It SHALL give the collection `assets` in the model of the product and in the model of the workbench, the field types `bytes`, `asset`, and `asset-list`, the three layers (the bytes, the asset, a use) with what belongs in each layer, the two forms of `putImage` with their limits, the rule that a sprite uses the form `pixels`, and an example of the calls that make an image asset and a use of it.

#### Scenario: The layers and the field types

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic says that the bytes hold only the data, that the asset holds settings that are true in each use, that a component of an entity holds the settings of one use, that a `bytes` value is a hash, that an `asset` value is the ID of an asset, and that an `asset-list` value is a list of the IDs of assets in order, with no ID two times

#### Scenario: The forms of an image

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic gives the form `pixels` with `palette`, `rows`, and `scale`, the form `svg`, the limits of each form, and the rule that PixiJS and Godot draw no SVG image, so a sprite uses `pixels`

#### Scenario: The example of the calls

- **WHEN** a test reads the `json` block of the example in the topic `assets`
- **THEN** the block is valid JSON, and it names the tools `putImage`, `addAsset`, and `addEntity` in that order, with each argument that the schema of each tool requires

#### Scenario: The assets of each model

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic says that each model has the collection `assets`, that an asset of the workbench keeps its bytes in the workbench, and that a value names only an asset of its own model

### Requirement: The guide and the system prompt say which files the designer can import

The system prompt and the topic `assets` SHALL say that the import accepts only PNG files. They SHALL tell the agent that, for a wish that needs a different file of the designer, it says in its reply that the file cannot be imported, does not tell the designer to import it, and adds no component type for it.

#### Scenario: A wish for music from a file

- **WHEN** a test reads `prompt/system.md` and the topic `assets`
- **THEN** each says that only a PNG file can be imported, names an audio file as a file that cannot be imported, and tells the agent not to tell the designer to import it

### Requirement: The system prompt and the topic model-contract name the asset tools

The system prompt SHALL name the tools `putImage`, `addAsset`, and `removeAsset`, and SHALL tell the agent to read the topic `assets` before it makes an asset. The topic `model-contract` SHALL say that `addComponent` adds a component to an entity or to an asset.

#### Scenario: The tool list of the system prompt

- **WHEN** a test compares the tool names in `prompt/system.md` with the tools of the tool server
- **THEN** the system prompt names `putImage`, `addAsset`, and `removeAsset`, and each other tool of the server

#### Scenario: The text of model-contract

- **WHEN** an agent reads `model-contract`
- **THEN** the topic does not say that `addComponent` adds a component only to an entity

### Requirement: The guide and the system prompt give the tools that write code

The topics `script-api`, `view-api`, and `sidecars` and the system prompt SHALL name `writeScript` and `writeView`, and SHALL say that a write checks the code first and writes nothing when the check finds a problem. The system prompt SHALL tell the agent to read the code before it writes it, and to keep each hand edit that the wish does not change. The topic `sidecars` SHALL say that a write always writes a prop map. No topic SHALL say that no tool writes code.

#### Scenario: The topics and the prompt

- **WHEN** an agent reads `script-api`, `view-api`, `sidecars`, and the system prompt
- **THEN** each one names `writeScript` and `writeView`, none of them says that no tool writes a script or a view, the system prompt has the rule to read the code first and keep each hand edit, and `script-api`, `view-api`, and the system prompt name `removeScript` and `removeView`

#### Scenario: The undo of a write

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that a write is live, that one undo of the wish restores the code, that one undo of the wish brings back a script or a view that `removeScript` or `removeView` removed, and that a view of the installed workbench cannot be written or removed

### Requirement: The system prompt and the guide give the tool reply

The system prompt and the topic `workbench-and-product` SHALL tell the agent to call `reply` after its last change, with each change and its target and each assumption, and to call `reply` again after a later change. The topic SHALL show one call of `reply` as a JSON example.

#### Scenario: The rule of the reply

- **WHEN** an agent reads the system prompt and `workbench-and-product`
- **THEN** each one names `reply`, says to call it after the last change, and says that a change after the call needs a new call

### Requirement: The topic workbench-and-product gives the context of a wish

The topic `workbench-and-product` SHALL give the lines of the context of a wish: `The place of the wish:`, `The selection:` with items of the form `<target>:<entity ID>`, and `The last turns:`. It SHALL tell the agent to use the target of a selected item for a change of that entity.

#### Scenario: The form of the selection

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that `product:e_7b1c2d3e-4f50-4a61-8b72-9c83d4e5f607` is the entity of that ID in the product

### Requirement: The guide gives the two places of a wish and the stored wish

The topic `workbench-and-product` and the system prompt SHALL tell the agent: a wish from the panel of a component type is its stored wish; read the script first and keep each hand edit that the wish does not change; call `writeScript` for that script also when the code does not change; write a new script for a type with no script; in a wish from the wish box, give the argument `wish` for each script that you write for a type that has no stored wish of the designer, as the whole description of the script after the write. The topic `sidecars` SHALL give `wish` and `wishCode`.

#### Scenario: The agent reads the place

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says what the place `the panel of the component type <ID> of the <target>` means, and that `writeScript` writes the stored wish of the designer in that place

#### Scenario: The sidecar keys

- **WHEN** an agent reads `sidecars`
- **THEN** the topic shows a script sidecar with `wish` and `wishCode`, says that a write sets `wishCode`, and says that a stored wish with `by: "designer"` is never changed by the agent

### Requirement: The guide gives the checks of a stored wish

The topic `workbench-and-product` and the system prompt SHALL tell the agent: the workbench writes the stored wish of a wish from the panel as a change of the wish, so the reply tags it (`game` for the product, `workbench` for the workbench) also when the code does not change; in a wish from the wish box, keep a script with a stored wish of the designer in agreement with it, or say in the reply that it no longer agrees.

#### Scenario: The reply tags the stored wish

- **WHEN** an agent reads `workbench-and-product` and the system prompt
- **THEN** each says that the reply of a wish from the panel tags the change of the target, also when `writeScript` changes no code

#### Scenario: A script with a wish of the designer

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that a script with a stored wish of the designer stays in agreement with it in a wish from the wish box, or the reply says that it does not

### Requirement: The guide and the system prompt say that a change keeps the live values

The topic `script-api` SHALL say that each change tool keeps the live values of a running product, also a paused one: a removed field or component loses its value, a new field or component gets its authored value, or no value, and a field with a changed `type`, `accept`, or `requires` gets its authored value, or no value. Neither the topic nor the system prompt SHALL tell the agent to warn the designer that a change tool sets the live values back.

#### Scenario: The agent reads script-api

- **WHEN** an agent reads `script-api`
- **THEN** the section "Live values" says that `addComponentType`, `addField`, `addComponent`, and `removeComponent` keep the live values of the other components, and the topic does not say that a tool makes the product construct replace its model

#### Scenario: The agent reads the system prompt

- **WHEN** an agent reads the system prompt
- **THEN** it holds no rule that tells the agent to warn the designer before `addComponentType`, `addField`, `addComponent`, or `removeComponent`

### Requirement: The topic pixellab gives the API of PixelLab

The guide SHALL hold the topic `pixellab`. It SHALL give the endpoint `POST https://api.pixellab.ai/v2/create-image-pixen`, the header `Authorization: Bearer <key>`, the request keys with their limits, the form of the response with the PNG as a `data:` URL in `image.base64`, the statuses 401, 402, 422, 429, and 529 (a 422 gives `detail` as a list), the time of a call (from some seconds to some minutes, so a time limit of some minutes), and the price of one image.

#### Scenario: The parts of the API

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic names the endpoint, `Authorization: Bearer`, `description`, `image_size`, `width`, `height`, `no_background`, `seed`, `image.base64`, `data:image/png;base64,`, `usage`, and each of the five statuses

#### Scenario: The statuses, the time, and the price

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the PNG is a `data:` URL in `image.base64`, a 422 gives `detail` as a list, the time of a call is from some seconds to some minutes (so a time limit of some minutes), and the topic gives the price of one image

#### Scenario: The topic says where the call runs

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic says that a handler of a script has no secret, and on Node.js 26 has no network; that the call is in a task, a handler that `task()` of `@thrashplay/wishem-scripts` marks; that only a task calls the service, with the `fetch` of its context and the key in `context.secrets`; that the sidecar of the script declares the secret `pixellab` in `secrets`, and the task reads the API token in `context.secrets`; and that the example of the topic `tasks` is a call of this endpoint; the topic gives no `ts` example of a call and no example value of a key

### Requirement: Each fact of the topic pixellab has its source and its date

Each fact of the API and of the price in the topic `pixellab` SHALL name the URL of its source and the date of its check, `2026-12-05`. A fact that its source page does not show SHALL have the mark `not verified`.

#### Scenario: The table of facts

- **WHEN** a test reads the table of facts of the topic `pixellab`
- **THEN** each row has a URL that starts with `https://`, and the date `2026-12-05` or the mark `not verified`

### Requirement: The topic pixellab gives the decisions of the size and the background

The topic `pixellab` SHALL give the default size of a request (64 by 64 pixels), the sizes to use (each side from 32 to 400 pixels and a multiple of 4), that the size of a result comes from its PNG and not from a field, that a sprite request sets `no_background` to `true` for a transparent background, that a transparent image has an area of at most 65,536 pixels (256 by 256) and PixelLab refuses a larger one, and that no filter is needed for a sprite.

#### Scenario: The decisions

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the section "Decisions" gives the default size `64` by `64`, the range `32` to `400`, the size from the PNG, `no_background` `true` for a sprite, and the area limit `65,536` of a transparent image

### Requirement: The request example of the topic pixellab passes the fake image service

The topic `pixellab` SHALL hold exactly one `json` block of a request body, and one `json` block of a response body. The tests of `@thrashplay/wishem-agent` SHALL send the request body to the fake image service with the key and SHALL get the status 200. The response block SHALL have the same keys as the response of the fake image service.

#### Scenario: The request example

- **WHEN** the test sends the request block of the topic to a fake image service with the key
- **THEN** the status is 200, and the request block sets `no_background` to `true` and `image_size` to 64 by 64

#### Scenario: The response example

- **WHEN** the test compares the response block of the topic with a response of the fake image service
- **THEN** both have the keys `usage.type`, `usage.usd`, `image.type`, and `image.base64`, and the `image.base64` of the block starts with `data:image/png;base64,`

### Requirement: The topic packages

The guide SHALL hold the topic `packages`. It SHALL say that each side has its own packages, that `addPackage` waits for the approval of the designer, that a call can give `pending`, that a package with an install script can fail, and how to find the types. It SHALL say that a script cannot import a package that has no types and that the agent suggests a package that has types, and that a result of an add with no `unchanged` means that the designer selected **Allow**.

#### Scenario: The topic

- **WHEN** an agent calls `guide` with the topic `packages`
- **THEN** the text names `addPackage`, `removePackage`, the two sides, **Allow**, **Deny**, the limit of 10 minutes, `entryPoints`, `typesText`, `pending`, and `@types/`, says that a script imports only the packages of its side, that a call with `pending` is repeated with the same input, that the request shows only the install script of the package itself, and how to use the result of `addPackage`, also with the same range for a package that the side has

### Requirement: The code examples of the topic packages import a package

Each `ts` block of the topic `packages` that imports a package SHALL pass the type check of `guide-check.test.ts` against a fixture package of the tests of `@thrashplay/wishem-agent` that has the same name and types. `guide-examples.test.ts` SHALL skip such a block (it marks it with its first line `// fixture package`), and a block of `packages.md` with a type error SHALL still fail `guide-check.test.ts`.

#### Scenario: An example that imports noise

- **WHEN** the tests check the topic `packages`, and a block imports `step` from `noise`
- **THEN** the block passes the check against the agent fixture `noise` (`installPackage` with the declaration `export declare function step(): number`), and a block that calls `step` with a string fails it

### Requirement: The system prompt gives the package tools

The system prompt SHALL name `addPackage` and `removePackage`, SHALL tell the agent to read the topic `packages` before the first `addPackage`, to ask for a package only when the wish needs it, and to say each denied package in the reply. The system prompt SHALL tell the agent that, for work that a known npm package does (for example smooth noise, the PNG format, or path search), it asks for the package and does not write that work itself.

#### Scenario: The package rules

- **WHEN** a person reads `prompt/system.md`
- **THEN** it names both tools and the topic `packages`, and says what to do after a denial

### Requirement: The guide gives the field type image-list

The topic `model-contract` SHALL give the type `image-list` in its table of the field types, with the item form. The topic `assets` SHALL give the item form, that the image of an item is a hash of an image with an entry in the byte index, that a `candidate` names an asset of the same model and is a use of it, and that an item image has no asset file. The topic `view-api` SHALL give the type of an `image-list` prop.

#### Scenario: The table of model-contract

- **WHEN** a test reads the topic `model-contract`
- **THEN** the table has one row for each member of `FIELD_TYPES`, and the row `image-list` names `image`, `candidate`, and `notes`

#### Scenario: The topic assets

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic gives an example item `{ "image": "sha256-…", "candidate": "a_…", "notes": { "changed": 12 } }`, says that `notes` is required and can be `{}`, and says that `add-reference` does not apply to a list of images

#### Scenario: The type of a prop in view-api

- **WHEN** a test reads the table of the type of a prop in the topic `view-api`
- **THEN** the table has one row for each member of `FIELD_TYPES`, and the row `image-list` gives the list type of the items

### Requirement: The topic script-api gives the write of a list of images

The topic `script-api` SHALL say that a write through a reference to an `image-list` field replaces the whole list of the target, that a script that adds items keeps its list in its own field and does not read the list of the target with `ref`, and that a requirement item of the type `image-list` matches only an `image-list` field, so that a list cannot go into a `bytes` field and one image cannot go into a list. Its example SHALL pass the type check.

#### Scenario: The rule of a list

- **WHEN** an agent reads the topic `script-api`
- **THEN** the section of a write through a reference says that the written list replaces the list of the target, that a script keeps its list in its own field, and that a select step is necessary before a field of one image

#### Scenario: The example of a list

- **WHEN** the test of the code examples of the guide checks the topic `script-api`
- **THEN** the example that writes a list of images through a reference passes the type check

### Requirement: The topic view-api gives the limit of a list in a view of the workbench

The topic `view-api` SHALL say, in its rules of a view, that a React view of the target `workbench` that shows the items of an `image-list` or `asset-list` prop shows at most the last 8 items, the newest last. Above 8 items, the view shows the text `8 of <count> shown` and a button `Show all <count>`, and when all items show, the button is `Show the last 8`.

#### Scenario: The rule in the topic

- **WHEN** a test reads the topic `view-api`
- **THEN** the section "The rules of a view" has one line that names `image-list`, `asset-list`, the last 8 items, `8 of <count> shown`, `Show all <count>`, and `Show the last 8`

#### Scenario: The rule and the panel agree

- **WHEN** a test of `workbench-app` reads the topic `view-api` with `readGuideTopic`
- **THEN** the line names the value of `LIST_LIMIT`

### Requirement: The topic tasks gives a task handler and its context

The guide SHALL hold the topic `tasks`. It SHALL give `task(handler, options?)` with the value import, `timeLimit` (1 to 3600 seconds, default 120), the props as they were at the event, the context (`event`, `self`, the lookups, `ref`, `bytes.put`, `bytes.get`, `fetch`, `secrets`, `signal`, `progress`, `newId`, and `eachImage`), and the rule that a task returns its writes in the form of a handler result and `newAssets`, which apply as one recorded input.

#### Scenario: The context and the writes

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `task`, `timeLimit`, `bytes.put`, `bytes.get`, `fetch`, `secrets`, `signal`, `progress`, `newId`, `through`, and `newAssets`, and says that a task has no other way to change the model

#### Scenario: The example of a task

- **WHEN** a test gives the first `ts` example of `tasks` to the check, with the script name `Picture`, a sidecar that declares the secret `pixellab` and a definition with the fields `description`, `service`, and `image`
- **THEN** the check gives no problem, and the example calls the `fetch` of the context with the header `Authorization: Bearer` and the value of `secrets.pixellab`, decodes `image.base64` with `atob`, and returns a write of `image`

### Requirement: The topic tasks gives the run of a task

The topic `tasks` SHALL give the statuses `working`, `idle`, `failed`, and `interrupted` of the part `tasks`, that an error, a stop, and the time limit end a task with no writes, that one task runs for each component at a time, that a task on `start` runs at each start of the workbench, the warning of a task on `time/advance`, and that a rewind and a replay run no task again.

#### Scenario: The rules of a run

- **WHEN** an agent reads `tasks`
- **THEN** the topic holds the four statuses, the texts `The task was stopped.` and `The task did not end in <n> seconds.`, `start`, `time/advance`, and the rule of a replay

### Requirement: The topic tasks gives the network behavior and the declared secrets

The topic `tasks` SHALL say that a task uses the network only with the `fetch` of its context and the web globals that the check knows, that a task can read the clock and use `Math.random` because its result is recorded, and that a sidecar declares secrets with `sidecar.secrets` of `writeScript`. It SHALL say that the workbench shows `Needs a key` for a declared secret that the store does not hold. It SHALL give `context.secrets` (exactly the declared names, as values; the `Secrets` type of the generated `Handlers`), the error `The secret "<name>" is not in the secret store.`, that the error of a store shows the path of the store file, the refusal `The task result holds the value of the secret "<name>". The result is refused.`, the mask `[secret <name>]` of an error, a progress message, and a line, the refused put and get, the forms that the guard finds (the exact, the URL-encoded, and the JSON-escaped text, and no other form), that the record and the files of the project hold no value, and the store that each place reads (the workbench, `wishem start`, and a product build).

#### Scenario: The secrets in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `secrets`, `writeScript`, `Needs a key`, the field `Key of <name>`, `context.secrets`, `Handlers`, the texts of a missing secret and of a refused result, `[secret <name>]`, `WISHEM_SECRETS_FILE`, and `README.txt`, holds no example value of a secret, and holds no text that says the use of a secret comes later

### Requirement: The topic tasks gives the behavior of fetch outside a task

The topics `tasks` and `script-api` SHALL say that a script has no global `fetch`, that the check refuses it with its problem text, and that a helper gets the `fetch` of the task as an argument of the type `TaskFetch`. The topic `tasks` SHALL say, for each host, what a global `fetch` of a script on the disk does, as the reason of the rule.

#### Scenario: Code that is not a task calls fetch

- **WHEN** an agent reads `tasks` and the paragraph of the synchronous handler in `script-api`
- **THEN** the text says that the check refuses a global `fetch`, names `TaskFetch`, and says that in the workbench on Node.js 26 the call fails with `ERR_ACCESS_DENIED`, that in a product construct on Node.js 25 or later and in each process on Node.js 24 the request goes out, the record does not hold it, and a replay sends it again, and that top-level code runs at each load

### Requirement: The topic tasks decodes base64 with atob

The topic `tasks` SHALL decode base64 with `atob` in its example and SHALL say not to use `Uint8Array.fromBase64`, `toBase64`, or `Temporal` while Node.js 24 is supported.

#### Scenario: Base64 in a task

- **WHEN** an agent reads `tasks`
- **THEN** the example decodes base64 with `atob`, and the text says not to use `Uint8Array.fromBase64`, `toBase64`, or `Temporal`

### Requirement: script-api and sidecars point to the topic tasks

The topic `script-api` SHALL say that a task is the exception to the rule that a handler is synchronous, and SHALL point to the topic `tasks`. The topic `sidecars` SHALL say that the agent declares the secrets of a script with `sidecar.secrets` of `writeScript`, that `[]` removes them, and that a write with no `secrets` keeps them.

#### Scenario: The exception of a task

- **WHEN** an agent reads `script-api`
- **THEN** the paragraph of the synchronous handler names `task()` and the topic `tasks`

#### Scenario: The secrets of a sidecar

- **WHEN** an agent reads `sidecars`
- **THEN** the item `secrets` names `writeScript`, `[]`, and the rule to keep the names

### Requirement: The system prompt gives the rules of a task and a secret

The system prompt SHALL tell the agent to read the topic `tasks` before it writes a task, to declare each secret of a task in `sidecar.secrets`, to read a key only from `context.secrets`, to tell the designer to add the key in the panel of the component type, and never to ask for the value of a secret or write one into code, a field, a sidecar, or a reply.

#### Scenario: The rules in the prompt

- **WHEN** a test reads `prompt/system.md`
- **THEN** it names the topic `tasks`, `sidecar.secrets`, `context.secrets`, and `Key of <name>`, holds a rule that the agent never asks for the value of a secret and never writes one, and holds no rule that tells the agent to say that the use of a key is not documented

### Requirement: The guide gives the status of a task in a view

The topic `view-api` SHALL give `wishem.task` with the fields of a `TaskView`, `wishem.stopTask()` with its outcomes, and `wishem.taskOf(component)`, with a view that shows the status and a button `Stop`. The topic `renderers` SHALL give the same three members in the tools of a PixiJS view, and SHALL say that a Godot view gets no status of a task. Each code example SHALL pass the type check of the guide.

#### Scenario: The topic view-api

- **WHEN** the agent calls `guide` with `view-api`
- **THEN** the text names `task`, `stopTask`, `taskOf`, `IDLE_TASK`, the four statuses, and `outOfDate`, and its example passes the type check

#### Scenario: The topic renderers

- **WHEN** the agent calls `guide` with `renderers`
- **THEN** the row of `pixi` names the tools of a task, and the section of Godot says that a Godot view gets no status of a task

### Requirement: The topic tasks says how a task reads a secret

The topic `tasks` SHALL say that a task reads a declared secret in `context.secrets`, with the names in the generated type `Handlers`. It SHALL give the texts of a missing value and of a value that is not usable, the path of the store file in a store error, and the store of each place.

#### Scenario: A task reads a secret

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `context.secrets['fake-image']`, `Handlers`, `The secret "<name>" is not in the secret store.`, `The secret "<name>" has no usable value.`, the path of the store file, and the stores of the workbench, of `wishem start`, and of a product build, and its `ts` example reads a declared secret and passes the type check

### Requirement: The topic tasks gives the secret guard and its limits

The topic `tasks` SHALL give the refusal texts and the mask of the secret guard, and the forms of a value that the guard finds. It SHALL say that a task can send a value away on the network, and that code of a designer can read each value of the store.

#### Scenario: The secret guard in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic holds the texts of a refused result, put, and get, `[secret <name>]`, the exact text, the URL-encoded text, and the JSON-escaped text with no other form, the network of Node.js 24, `--allow-net`, each name of the store, the raw `run` message, and `#1356`

### Requirement: The topic view-api gives the values of a custom event

The topic `view-api` SHALL give `wishem.send(name, values)`, the form and the limits of the values, and a code example of a view that sends a direction as one custom event with the values `x` and `y`. It SHALL say that a view sends one event with values, and not one event name for each value, and that a view sends an event only when a value changes.

#### Scenario: The view example

- **WHEN** the type check of the guide examples runs
- **THEN** the example of `view-api` that calls `wishem.send('move', { x, y })` passes

#### Scenario: The limits in the topic

- **WHEN** a test reads the topic `view-api`
- **THEN** the text holds the numbers of `EVENT_VALUE_LIMITS` (16, 32, 256, and 2048)

### Requirement: The topic script-api gives the values of a custom event

The topic `script-api` SHALL give `context.event.values` of a handler of a custom name, with a code example that checks the type of a value and writes it to a prop.

#### Scenario: The script example

- **WHEN** the type check of the guide examples runs
- **THEN** the example of `script-api` whose handler `move` reads `context.event.values.x`, checks that it is a number, and returns `{ moveX }` passes

### Requirement: The system prompt gives the values of a custom event

The system prompt SHALL say that a player input with a value from a click or a pointer input of a view uses `wishem.send(name, values)`, and that a key input uses the input map.

#### Scenario: The system prompt

- **WHEN** a test reads the system prompt
- **THEN** the text holds `wishem.send(name, values)`

### Requirement: The topic pixellab places the call in a task

The topic `pixellab` SHALL say that the call runs in a task whose script declares the secret `pixellab`.

#### Scenario: The task and the secret

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic names a task and the secret `pixellab`

### Requirement: The topic tasks gives the status of a task in a view

The topic `tasks` SHALL give the members of a view that read and stop a task, the component `TaskStatus`, and "out of date". It SHALL point to the topic `view-api` for the fields of a `TaskView` and for the code of a view.

#### Scenario: The status in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `wishem.task`, `wishem.stopTask()`, `wishem.taskOf`, `TaskStatus` of `@thrashplay/wishem-ui`, `outOfDate`, `.wishem/tasks.json`, and the topic `view-api`, and holds no code block of a view

#### Scenario: Out of date in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic says that a successful result records the props that it was made from, that a change of one of these props makes the component out of date until the next successful result, that a failed run keeps the mark, that the workbench keeps the fact across a restart, and that a product construct starts with no status

### Requirement: The topic tasks gives a chain of tasks

The topic `tasks` SHALL give the chain of tasks of the spec `wishem/update/tasks`: `changed` from a task result, the path, the refusal of a cycle, the cycle in the views, the pending marks, two paths to one component, and the warning of the validation. It SHALL give the differences of the writes of a task result from the writes of a pure handler as one list. The list SHALL hold the new assets of `newAssets`.

#### Scenario: The chain in the topic

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `changed`, `path`, `cycle`, the text `The write through the reference "<prop>" enters a cycle: <cycle>.`, pending marks, and the warning of the validation, and holds no text that says that the chain text comes later

#### Scenario: The rules of a chain

- **WHEN** an agent reads `tasks`
- **THEN** the topic says that the component of the task gets no `changed` from its own result, that a write `through` of a pure handler sends no `changed`, that only a write that changes a field of a component on the path enters a cycle, that a pending mark starts when the task ends with a result, an error, a write problem, or a cycle, that a promotion keeps `cycle`, that a stop, an interrupt, a rewind that ends the run, and a held fault drop the pending marks, that a fault that a handler of a target makes in the same input empties `pending` and leaves the entry `idle`, not `failed`, that two paths run a component two times, and that a chain has no depth limit

#### Scenario: The new assets in the differences

- **WHEN** an agent reads `tasks`
- **THEN** the list of the differences names `newAssets`

### Requirement: The example of the topic tasks runs in the workbench

The code of the first `ts` example of the topic `tasks` SHALL be the code that the test guide of the topic writes with `writeScript`. A test SHALL compare the two texts. With a workbench, the fake image service, and the key of the secret `pixellab` in the secret store, the task of that code SHALL write the PNG of the service into the field `image`.

#### Scenario: The fixture is the example

- **WHEN** a test reads the first `ts` example of `tasks` with `readGuideTopic` and the code of the call `writeScript` of the fixture `task-wish`
- **THEN** the two texts are equal

#### Scenario: The example makes a picture

- **WHEN** the scripted agent writes the component type `Picture`, the example as its script, a view, and an entity, the designer adds the key, and sends `generate`
- **THEN** the fake image service logs one request with `auth` `ok` and the status 200, and the field `image` holds the hash of the fake PNG

### Requirement: The topic tasks gives the new assets of a task result

The topic `tasks` SHALL give the key `newAssets` of a task result: its form, `product: true`, the order of the writes, `newId` in the context, a reference to a new asset in the same result, no write after a refusal, the refusal texts, and the IDs in a replay. It SHALL hold one `ts` example of a task that adds a candidate and a product asset, after the first `ts` example of the topic.

#### Scenario: The text of the new assets

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `newAssets`, `product: true`, `newId`, and the text `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.`

#### Scenario: The example of the new assets

- **WHEN** a test gives the `ts` example of the new assets to the check, with a sidecar and definitions with the fields `prompt`, `service`, `target` (requires `bytes` of the type `bytes` that accepts `image/*`), `outputs`, and `picked`
- **THEN** the check gives no problem, and the example returns `newAssets`, `outputs`, `picked`, `target`, and `through`

### Requirement: The topic script-api names the reserved key newAssets

The topic `script-api` SHALL say that `newAssets` is a reserved name of a prop map, as `through` is, and that only the result of a task can hold it, with the fault `The key "newAssets" is only for the result of a task.` and a pointer to the topic `tasks`.

#### Scenario: The reserved key

- **WHEN** an agent reads `script-api`
- **THEN** the item of the reserved name names `through` and `newAssets`, and the text names the topic `tasks`

### Requirement: The topic generators gives the pattern of a generator

The guide SHALL hold the topic `generators`. It SHALL give the generator component of the workbench, each result as a candidate (a workbench asset with an image component and a Generation component), the fields `outputs`, `picked`, and `images`, the batch size, the list setting, the push of a list of image items through a `component` field into the next step, and the select step that pushes one image into an asset of the product.

#### Scenario: The parts of the pattern

- **WHEN** a test reads the topic `generators`
- **THEN** it names `outputs`, `picked`, `images`, `target`, `Generation`, `newAssets`, `product: true`, `through`, `assetComponent`, and the secret `pixellab`, and it says that each candidate is kept, that each image of a batch is one request and one candidate, that the bytes have no provenance and the write of the hash gives it, and that an item holds the hash, the candidate, and the notes, and it gives the rule of the push of one image, "The push writes the bytes and each other field of the image component of the result that the target component also has, with the same name and type.", and says: "An item of a list holds only the hash, so the push of a list writes only the items. A select step reads the image component of the candidate of its item, and pushes the other fields."

#### Scenario: When the service is called

- **WHEN** a test reads the topic `generators`
- **THEN** it says that only the task `generate` calls the service, that a rewind and a replay never call it, that a change of the prompt or of a setting makes the generator out of date, and that the product does not refer to the generator

#### Scenario: The batch size and the list setting

- **WHEN** a test reads the topic `generators`
- **THEN** it says that the batch size is an integer from 1 to 8 with the default 1, that the list setting is `this batch` or `all` with the default `all`, that `all` gives an item for each candidate in `outputs` in the order of generation, and that `this batch` gives the items of the last **Generate**

### Requirement: The topic generators gives the calls of a complete example

The topic `generators` SHALL hold one `json` block with the tool calls that build the example generator and its select step: the image types, the type `Generation`, the type `Latest`, the type `Generator`, `writeScript` of `Generator` with the sidecar secret `pixellab`, `writeView`, `writeScript` of `Latest`, and two `addEntity` calls. A value from an earlier result SHALL have the form `<path of call n>`.

#### Scenario: The order of the calls

- **WHEN** a test reads the `json` block of the calls
- **THEN** the tools are `addComponentType` (five times), `writeScript`, `writeView`, `writeScript`, and `addEntity` (two times), in that order, the sidecar of the first `writeScript` has `"secrets": ["pixellab"]`, and the sidecar of the second has no secret

#### Scenario: The code of the calls

- **WHEN** a test reads the `code` of each `writeScript` and of `writeView` in the block
- **THEN** each is a placeholder that names the section of a `ts` block or of the `tsx` block of the topic, and that section has the block

#### Scenario: The batch of the example

- **WHEN** a test reads the last `addEntity` call
- **THEN** the generator has the batch size 4, the list setting `all`, and its `target` is the component of the `Latest` entity of the call before it

### Requirement: The script and the view of the topic generators pass the real check process

The `ts` block of the generator SHALL give no problem in the real check process as the script of the type `Generator` with its sidecar. The `ts` block of the select step SHALL give no problem as the script of the type `Latest`. The `tsx` block SHALL give no problem as the workbench view of `Generator`, with the toolkit.

#### Scenario: The check of the example

- **WHEN** the tests of `@thrashplay/wishem-agent` check the two `ts` blocks and the `tsx` block of `generators` with fixtures of the types `Generator` and `Latest`
- **THEN** each check gives no problem

#### Scenario: A wrong secret name

- **WHEN** the check gets the `ts` block of the generator with a sidecar that declares no secret
- **THEN** the check gives a problem that names `pixellab`

#### Scenario: A push of one image into a list

- **WHEN** the check gets a copy of the `ts` block of the generator that pushes a string into `images` of `target`
- **THEN** the check gives a problem

### Requirement: The example of the topic generators follows the rule of the stored wish

Each `writeScript` call of the example SHALL give the argument `wish`, the whole description of the script in the words of the designer. The topic SHALL say that a change of a generator or of a step from the panel of its type gives no `wish`.

#### Scenario: The argument wish

- **WHEN** a test reads the `writeScript` calls of the example
- **THEN** each has a `wish` of 1 to 20000 characters, the wish of `Generator` names the batch and the list, the wish of `Latest` names the product, and the topic says that a call from the panel of the type gives no `wish`

#### Scenario: The call with no wish

- **WHEN** the test with real processes sends the first `writeScript` call of the example with no `wish`
- **THEN** the tool server refuses it, and the next call with `wish` writes the script

### Requirement: The example of the topic generators runs in the workbench

With a workbench, the fake image service, and the key of `pixellab` in the secret store, the calls of the topic SHALL build a generator and a select step. The task `generate` SHALL ask the service once for each image of the batch, keep each image as a candidate, and push the list of its list setting into the select step. The select step SHALL add one product asset at its first run, and push into it the last item of its list that has no note `dropped`, with the prompt of the image of the candidate of that item. For an item with no candidate, it SHALL push only the image. The test SHALL pass on Node.js 24 and Node.js 26.

#### Scenario: A batch of 4 with the list setting all

- **WHEN** the test sends `generate` with the batch size 4, the list setting `all`, and the prompt `a small red fox`, with the fake image service in the mode `sequence`
- **THEN** the service logs 4 requests with `auth` `ok` and the status 200, `outputs` holds the 4 candidates in order, `picked` is the fourth, `images` of the generator and of `Latest` hold 4 items with the hashes of the PNG files 1 to 4 in order, each with its candidate and `notes` `{}`, the product has one new asset, and its image holds the hash of the fourth PNG and the `prompt` `a small red fox`

#### Scenario: The candidate

- **WHEN** the first `generate` ends
- **THEN** each candidate has an image component with the hash of its PNG and the `prompt` `a small red fox`, and a Generation component with the prompt, the settings, the service, and the time, and with no seed

#### Scenario: Two generations

- **WHEN** the test sets the batch size to 1 and the prompt to `a small blue fox`, and sends `generate`
- **THEN** the service logs 1 more request, `outputs` holds 5 candidates, `picked` is the fifth, `images` of `Latest` holds 5 items, the product has no new asset, and its image holds the hash of the fifth PNG and the `prompt` `a small blue fox`

#### Scenario: A dropped item

- **WHEN** after the batch of 1, the test sets `images` of `Latest` through the link to the current list with the note `dropped` on the last item
- **THEN** `Latest` runs, the product image holds the hash of the fourth PNG and the `prompt` `a small red fox`, and the service gets no request

#### Scenario: An item with no candidate

- **WHEN** the test then sets `images` of `Latest` through the link to the current list and one more item with the hash of the first PNG, no candidate, and `notes` `{}`
- **THEN** `Latest` runs, the product image holds the hash of the first PNG and keeps the `prompt` `a small red fox`, the terminal shows one line `set` for the product image, and the service gets no request

#### Scenario: A candidate with other bytes

- **WHEN** the test then sets `images` of `Latest` through the link to the current list and one more item with the hash of the second PNG, the candidate of the item of the fifth PNG, and `notes` `{}`
- **THEN** `Latest` runs, and the product image holds the hash of the second PNG and keeps the `prompt` `a small red fox`

#### Scenario: Each item dropped

- **WHEN** the test then sets each item of `images` of `Latest` to the note `dropped`
- **THEN** the task `changed` of `Latest` is `failed` with `No image to select: the list has no image that is not dropped.`, and the product image does not change

#### Scenario: A generate after a hand edit

- **WHEN** the test then sends `generate` with the batch size 1 and the list setting `all`
- **THEN** the service logs 1 more request, `outputs` holds 6 candidates, `images` of `Latest` holds 6 items with `notes` `{}`, and the product image holds the hash of the sixth PNG and the `prompt` `a small blue fox`

#### Scenario: The list setting this batch

- **WHEN** the test sets the batch size to 2, the list setting to `this batch`, and the prompt to `a small green fox`, and sends `generate`
- **THEN** the service logs 2 more requests, `outputs` holds 8 candidates, `images` of the generator holds 8 items, `images` of `Latest` holds the 2 items of the seventh and the eighth PNG, and the product image holds the hash of the eighth PNG and the `prompt` `a small green fox`

#### Scenario: Out of date

- **WHEN** the test changes the batch size after a `generate`
- **THEN** the task entry of the generator has `outOfDate` `true`, the product asset is not changed, and the service gets no request

#### Scenario: A list setting that is not valid

- **WHEN** after the replay, the test sets the list setting to `some` and sends `generate`
- **THEN** the task of the generator is `failed` with `The list setting is not "this batch" or "all".`, the service gets no request, and no field of the generator, of `Latest`, or of the product changes

#### Scenario: A batch size that is not valid

- **WHEN** the test sets the batch size to 9 and sends `generate`
- **THEN** the task of the generator is `failed` with `The batch size is not an integer from 1 to 8.`, the service gets no request, and no field of the generator, of `Latest`, or of the product changes

#### Scenario: A rewind and a replay

- **WHEN** the test rewinds to the input before the mark of the generate with the batch size 2, and a new hub replays the record
- **THEN** after the rewind `outputs` holds 6 candidates, `picked` is the sixth, `images` of `Latest` holds 6 items, and the product image holds the hash of the sixth PNG and the `prompt` `a small blue fox`, the replay gives the same models, and the service gets no new request

#### Scenario: A stop and a start

- **WHEN** after the failed `generate` of the batch size 9, the test stops the workbench and starts it again with the same folders
- **THEN** no task starts, `images` of `Latest`, `outputs`, and the product image are the same as before the stop, and the product state file holds the hash of the eighth PNG

### Requirement: The system prompt points to the topic generators

The system prompt SHALL tell the agent to read the topic `generators` before it builds a generator.

#### Scenario: The line of the prompt

- **WHEN** a test reads `prompt/system.md`
- **THEN** it names the topic `generators` in a rule about a generator

### Requirement: The topic image-filters gives the steps of a chain of images

The guide SHALL hold the topic `image-filters` with the title `Image filters`. It SHALL give a step of a chain of images, its three forms **repair**, **measure**, and **select**, its items, and the push chain.

#### Scenario: A step and its items

- **WHEN** an agent reads the sections `A step` and `The items`
- **THEN** they give a step as a workbench component type with a task on `changed`, with the fields `images` (`image-list`), the option fields, and `target` (`component` with a requirement), the three forms, the item form `{ image, candidate?, notes }`, the reserved note `dropped`, and that a step keeps `candidate`

#### Scenario: The push chain

- **WHEN** an agent reads the section `The push chain`
- **THEN** it says that the generator pushes into the first step, that each step pushes its list through `target`, that a select step pushes one image into a `bytes` field, and that a list cannot go into a field of one image

#### Scenario: The runs of a chain

- **WHEN** an agent reads the section `The push chain`
- **THEN** it says that a write through a reference in a task result sends `changed` to its target, that a change of an option field runs the step again on its images and each step after it with no call of the generator, and that an equal list gives no write

#### Scenario: A cycle of targets

- **WHEN** an agent reads the section `The push chain`
- **THEN** it says that a cycle of targets gives a warning, and that a write that enters its own path fails the task with `The write through the reference "target" enters a cycle: <cycle>.`

#### Scenario: The sections

- **WHEN** an agent calls `guide` with the topic `image-filters`
- **THEN** the text has the sections `A step`, `The items`, `The push chain`, `eachImage`, `PNG files`, `A repair step`, `A measure step`, and `A select step`, in this order, and names `dropped`, `candidate`, `changed`, `target`, and the topic `tasks`

### Requirement: The topic image-filters gives eachImage and its cache

The topic `image-filters` SHALL give `eachImage(items, fn, options?)`, its cache, the rule for `fn`, and the line of a run with the counts.

#### Scenario: The call

- **WHEN** an agent reads the section `eachImage`
- **THEN** it gives the result of `fn` (`image`, `notes`, `drop`), that a dropped item passes, the order, each error text, and the line `ended (eachImage: <run> run, <cached> from the cache)`

#### Scenario: The life of a value

- **WHEN** an agent reads the section `eachImage`
- **THEN** it gives the parts of the cache key, that a hit does not get or decode the image, that the cache lives only as long as its task process, and that a replay uses the recorded task results and not the cache

#### Scenario: The difference from the rule of a task

- **WHEN** an agent reads the rule for `fn`
- **THEN** it says that `fn` depends only on the image and the option fields, that a task can read the clock and use `Math.random` because its result is recorded, and that `fn` cannot, because a hit gives the stored result again

#### Scenario: The cache

- **WHEN** an agent reads the section `eachImage`
- **THEN** it holds `The note "dropped" is reserved. Give drop to drop an image.`, `from the cache`, the words `task process`, `replay`, and `restart`, and the rule that `fn` does not read `ref`, the event values, a secret, the clock, or `Math.random`

### Requirement: The topic image-filters gives the PNG files of a workbench package

The topic `image-filters` SHALL say that a step reads and writes PNG files with the package `fast-png` of the side `workbench`, that the agent adds it with `addPackage` (`name` `fast-png`, `range` `^8.0.0`, `side` `workbench`), the members of `decode` and of `encode` that the examples use, that a step checks `channels` and `depth` before it reads pixels, and that a script has no `Buffer`. It SHALL say that the platform has no image API.

#### Scenario: The package

- **WHEN** an agent reads the section `PNG files`
- **THEN** it names `addPackage`, `fast-png`, `^8.0.0`, `workbench`, `decode`, `encode`, `channels`, and `depth`

### Requirement: The topic image-filters gives the rule of an empty list

The topic `image-filters` SHALL say that a measure step keeps each item and marks a dropped item with the note `dropped`, that a select step looks only at the items with no note `dropped`, and that with no such item it throws `No image to select: the list has no image that is not dropped.`, so its task is `failed` with that text, it pushes nothing, and the target keeps its last image.

#### Scenario: The empty list

- **WHEN** an agent reads the section `A select step`
- **THEN** it holds `No image to select: the list has no image that is not dropped.` and says that the target keeps its last image

### Requirement: The examples of the topic image-filters pass the type check against fast-png

The topic `image-filters` SHALL have three `ts` blocks, in this order: the repair step `Snap`, the measure step `Fill`, and the select step `Best`. The tests of `@thrashplay/wishem-agent` SHALL check them with the real types of `fast-png`.

#### Scenario: The form of a block

- **WHEN** a test reads the three blocks
- **THEN** each starts with the line `// fixture package`, imports `task` and types from `@thrashplay/wishem-scripts`, and has one task on `changed`; `Snap` and `Fill` call `eachImage` and import `decode` from `fast-png`, and `Snap` also imports `encode`

#### Scenario: The project of the check

- **WHEN** `guide-check.test.ts` checks the three blocks
- **THEN** it uses the folder `workbench/scripts` of a project with the real `fast-png`, and the fields of the design for each block

#### Scenario: The three examples

- **WHEN** the tests of `@thrashplay/wishem-agent` check the three blocks
- **THEN** each block gives no problem

#### Scenario: An example with a type error

- **WHEN** a copy of `Snap` writes a string into `images` of the target
- **THEN** the check gives a problem

### Requirement: The examples of the topic image-filters run as a chain against the fake image service

A test of `@thrashplay/wishem-workbench-app` with real processes SHALL run the three blocks of the topic `image-filters` as a chain against the fake image service, and SHALL do steps 3 to 9 of the test guide of the design at the data level.

#### Scenario: The project of the chain

- **WHEN** the test makes its project
- **THEN** it writes the three blocks as the scripts `Snap`, `Fill`, and `Best` of the fixture project `image-filters`, with a copy of the real `fast-png`, and runs the chain `Source`, `Snap`, `Fill`, `Best`, and `Sprite` with `images` `sequence`

#### Scenario: The checks of the chain

- **WHEN** the test does the steps
- **THEN** it checks the counts of each line of `eachImage`, `bytes` of `Sprite`, the notes of `Best`, the failed select of an empty list, the number of requests of the service after a rewind, a replay, and a restart, and the empty cache after a restart

#### Scenario: More images with the cache

- **WHEN** `Source` generates 2 images, and then 2 more
- **THEN** the second run of `Snap` prints `(eachImage: 2 run, 2 from the cache)`, and the service has 4 requests

#### Scenario: A change of the palette

- **WHEN** `palette` of `Snap` becomes `#ef4444 #22c55e`
- **THEN** `Snap` prints `(eachImage: 4 run, 0 from the cache)`, `Fill` prints `(eachImage: 2 run, 2 from the cache)`, the service has 4 requests, and `bytes` of `Sprite` is the hash of the red square

#### Scenario: Each image dropped

- **WHEN** `minFill` of `Fill` becomes `0.6`
- **THEN** the task of `Best` is `failed` with `No image to select: the list has no image that is not dropped.`, and `bytes` of `Sprite` does not change

### Requirement: The topic tasks and the system prompt point to the topic image-filters

The list of the context in the topic `tasks` SHALL name `eachImage` and the topic `image-filters`. The system prompt SHALL tell the agent to read the topic `image-filters` before it writes a step of a chain of images.

#### Scenario: The pointers

- **WHEN** an agent reads the topic `tasks` and the system prompt
- **THEN** both name `image-filters`, and the topic `tasks` names `eachImage`

### Requirement: The topic generators gives the select step latest

The topic `generators` SHALL give the select step `Latest`: a task on `changed` that takes the last item of its `images` with no note `dropped`, adds one product asset when it has no `target`, and writes through `target` the image of that item and each other field of the image component of its candidate that the target also has, with the same name and a type of `string`, `number`, `boolean`, or `bytes` whose `accept` covers the field of the candidate, when that component holds the same image. It SHALL give the rule that when a wish asks for a generator and says nothing about a selection, the agent adds a select step `Latest` and sets the `target` of the generator to it.

#### Scenario: The rule of a wish with no selection

- **WHEN** a test reads the topic `generators`
- **THEN** it says that the agent adds a select step `Latest` when a wish asks for a generator and names no selection, and that a list cannot go into the image of a product asset with no select step

#### Scenario: No image to select

- **WHEN** a test reads the section of the select step
- **THEN** it says that with no item that has no note `dropped`, the task fails with `No image to select: the list has no image that is not dropped.` and the product asset keeps its image

#### Scenario: The push of the select step

- **WHEN** a test reads the section of the select step
- **THEN** it says that the requirement of `target` names `bytes` and each other field that the image type of the candidate and the image type of the product both have, with the same name and type, that `PUSHED` holds each of these names other than `bytes`, that `PUSHED` holds a name only when its type is `string`, `number`, `boolean`, or `bytes`, and, for `bytes`, the `accept` of the field of the product covers each media type of the `accept` of the field of the candidate, that one value that the target does not accept fails the whole task result, that the step always pushes `bytes`, that `Refs` has each name of `PUSHED` with its type, that the select step reads the image component of the candidate with `assetComponent`, that it uses that component only when its `bytes` is the image of the item, and that an item with no candidate, or a candidate with no enabled image component or with other bytes, pushes only `bytes` and the target keeps its other fields

#### Scenario: A shared number field and boolean field

- **WHEN** `PUSHED` and `Refs` of the example also name a number field and a boolean field that the target requires
- **THEN** the example passes the type check, and it writes through `target` the value of each name of `PUSHED` that the image component of the candidate has

#### Scenario: The prompt in the types of the example

- **WHEN** a test reads the `json` block of the calls
- **THEN** the image type of the product and the image type of the workbench each have the fields `bytes` and `prompt`, the field `target` of `Latest` requires `bytes` of the type `bytes` that accepts `image/*`, and `prompt` of the type `string`, and the field `target` of `Generator` requires `images` of the type `image-list`

### Requirement: The topic sidecars gives the input map

The topic `sidecars` SHALL give the input map: the file name, the keys of the object, the three kinds of action with the values that each gives, the list of valid key names, the limits, one input map per component type, and the tools `readInputMap`, `checkInputMap`, and `writeInputMap`.

#### Scenario: The example of the topic

- **WHEN** a test reads the topic `sidecars`
- **THEN** it holds an input map example with a direction and a button, and the example passes the rules of an input map

#### Scenario: The limits in the topic

- **WHEN** a test reads the topic `sidecars`
- **THEN** the text holds `Tab`, `Escape`, and the limit 16 of the values

### Requirement: The guide gives the values of an input map for a play-test

The topic `sidecars` SHALL say that the keyboard sends each value of the map in each event, and give the `send` step of `playTest` that has the same values as a key.

#### Scenario: The send step

- **WHEN** a test reads the topic `sidecars`
- **THEN** it holds `{ "send": { "component": "<component ID>", "name": "player-input", "values": { "moveX": 1, "moveY": 0, "sword": false } } }`

### Requirement: The topic view-api puts keys into an input map

The topic `view-api` SHALL say that the keys of the player go into an input map, and that a view does not read keys for a player input. Its section "A player input" SHALL point to the topic `sidecars`. No code example of the topic SHALL read a key for a player input.

#### Scenario: The topic

- **WHEN** a test reads the topic `view-api`
- **THEN** the section "A player input" holds `input map` and `sidecars`, and no example holds `onKeyDown`

### Requirement: The system prompt puts keys into an input map

The system prompt SHALL say that the keys of the player go into an input map that `writeInputMap` writes, and not into a view.

#### Scenario: The system prompt

- **WHEN** a test reads the system prompt
- **THEN** the text holds `Put the keys of the player into an input map with \`writeInputMap\`, not into a view.`

### Requirement: The topic script-api gives the lookup of a component of an asset

The topic `script-api` SHALL give the lookup `assetComponent(asset, componentType)`: its result, its fields by label, and the cases with no value.

#### Scenario: The words of the lookup

- **WHEN** a test reads the topic `script-api`
- **THEN** it names `assetComponent`, says that `fields` holds the value of each field by its label, and says that the lookup gives `undefined` for an asset that does not exist, is disabled, has no enabled component of the type, or is in a different model

### Requirement: The guide gives the key smooth

The topic `model-contract` SHALL name the key `smooth` of a `number` field: only a `number` field has it, a renderer draws a smooth value between two ticks, one tick late, and each other field jumps. It SHALL say when to use it: a position or another value that moves at each tick. It SHALL say that a value that a tick moves far (a jump to a different place) belongs in a field that is not smooth.

#### Scenario: The topic model-contract

- **WHEN** a person reads `model-contract`
- **THEN** the topic names `smooth`, the type `number`, the draw between two ticks, and the case of a far jump

### Requirement: The guide says what a view gets for a smooth field

The topic `view-api` SHALL say that a view gets a smooth value that is not a value of the model at most frames, and that a view gets the value of the model at the end of each tick.

#### Scenario: The topic view-api

- **WHEN** a person reads `view-api`
- **THEN** the topic says that the prop of a smooth field can hold a value between two values of the model

### Requirement: The topic view-api gives the toolkit of a workbench view

The topic `view-api` SHALL have the section "The toolkit of a workbench view". The section SHALL name each value export of `@thrashplay/wishem-ui` with its use, and SHALL give the rules of a view of the target `workbench`. It SHALL say that a view of the target `product` has no toolkit, and that the rules do not apply to it.

#### Scenario: The list of the toolkit

- **WHEN** a test reads the section "The toolkit of a workbench view" and the value exports of `@thrashplay/wishem-ui`
- **THEN** the section names each value export, and names no component that the package does not export

#### Scenario: The rules of a workbench view

- **WHEN** an agent reads the section "The toolkit of a workbench view"
- **THEN** the section says that the root of the view is one `Panel` with a `title`
- **AND** each control with a label is the one child of a `Field` with that `label`
- **AND** each control is a component of the toolkit: `TextInput` (also for a number, with `type='number'`), `TextArea`, `Select`, `Checkbox`, or `Button`, and the view has no element `input`, `button`, `select`, `textarea`, or `label`
- **AND** the layout uses utility classes with the token names in `className`, and the view has no `style` prop and no raw colour

### Requirement: Each workbench view example of the guide follows the rules of the toolkit

Each `tsx` block of the guide that imports `@thrashplay/wishem-ui` SHALL follow the rules of the section "The toolkit of a workbench view". Each `tsx` block of the topic `view-api` that calls `wishem.setField` SHALL import `@thrashplay/wishem-ui`.

#### Scenario: A test reads each workbench view example

- **WHEN** a test parses each `tsx` block of the guide that imports `@thrashplay/wishem-ui`
- **THEN** the component returns one `Panel` with a `title` as its root, no JSX element is `input`, `button`, `select`, `textarea`, or `label`, no JSX element has a `style` attribute, and no `className` value has a `#` colour or `rgb(`

#### Scenario: A workbench example that changes a field

- **WHEN** a test reads each `tsx` block of `view-api` that calls `wishem.setField`
- **THEN** the block imports `@thrashplay/wishem-ui`

### Requirement: The system prompt points to the toolkit of a workbench view

The system prompt SHALL tell the agent to write each view of the target `workbench` with the components of the toolkit, and to follow the section "The toolkit of a workbench view" of the topic `view-api`.

#### Scenario: The rule in the system prompt

- **WHEN** a test reads `prompt/system.md`
- **THEN** it names `@thrashplay/wishem-ui`, the topic `view-api`, and the section "The toolkit of a workbench view"

### Requirement: The view of the topic generators uses the toolkit

The `tsx` block of the topic `generators` SHALL draw one `Panel` with the title `Generator`, with a `Field` `Prompt`, a `Field` `Batch size` with a number input, the `Button` `Generate`, the `TaskStatus` of the task, the `Thumbnail` of the picked image, and the number of the candidates. A blur of a field with a new value SHALL set that field. Enter in the field `Prompt` SHALL set the prompt. The script of the generator refuses a batch size that is not valid.

#### Scenario: The drawn view

- **WHEN** a test draws the `tsx` block with the prompt `a small red fox`, the batch size 4, and two candidates
- **THEN** the view has the heading `Generator`, a text box `Prompt` with `a small red fox`, a number box `Batch size` with `4`, the button `Generate`, the badge `Idle`, and the text `2 candidates`

#### Scenario: A change of the batch size

- **WHEN** the test sets the number box `Batch size` to `1` and moves the focus out of it
- **THEN** the view calls `setField('batch', 1)` one time

#### Scenario: Enter in the prompt

- **WHEN** the test types `a big blue fox` in the text box `Prompt` and presses Enter
- **THEN** the view calls `setField('prompt', 'a big blue fox')` one time

#### Scenario: No number or the same number

- **WHEN** the test empties the number box `Batch size`, or sets it to the value that it has, and moves the focus out of it
- **THEN** the view does not call `setField`

#### Scenario: Generate

- **WHEN** the test clicks `Generate`
- **THEN** the view calls `send('generate')` one time

### Requirement: The guide gives the requirement name of a label with a space

The topic `model-contract` SHALL say that a requirement item matches the first field whose label is equal to its `name`, and else the first field whose prop name is equal to its `name`, with the example of the label `Tile size` and the name `tileSize`. The topic `script-api` SHALL say that `ref` reads such a field by the prop name, and that the target of a reference needs no script and no sidecar. The descriptions of the tools `addField` and `addComponentType` SHALL give the same rule.

#### Scenario: The topic model-contract

- **WHEN** an agent reads `model-contract`
- **THEN** the topic names the label `Tile size` and the name `tileSize`, and says that an equal label comes first

#### Scenario: The topic script-api

- **WHEN** an agent reads `script-api`
- **THEN** the section "A write through a reference" names `ref('room')?.tileSize` for a target field with the label `Tile size`, and says that the target needs no script and no sidecar

#### Scenario: The descriptions of the tools

- **WHEN** a client lists the tools of the tool server
- **THEN** the descriptions of `addField` and `addComponentType` say that a `name` of `requires` matches a label or the prop name of a label, for example `tileSize` for `Tile size`

### Requirement: The topic sidecars gives the gamepad sources

The topic `sidecars` SHALL give the member `gamepad` of each kind of action, the list of button names with the Xbox and the PlayStation label of each, the sticks, the dead zone and its default, the rule of the stick value (scale and steps of 1/8), the order of the sources, the value `gamepad`, and the rules of the check. It SHALL say that a browser gives a gamepad to the page only after the player presses a button of it.

#### Scenario: The example of the topic

- **WHEN** a test reads the topic `sidecars`
- **THEN** it holds an input map example with gamepad sources for a direction and a button, and the example passes the rules of an input map

#### Scenario: The button names

- **WHEN** a test reads the topic `sidecars`
- **THEN** the text holds each of the 16 button names, the default dead zone `0.25`, and the value `gamepad`

#### Scenario: The send step with a gamepad

- **WHEN** a test reads the topic `sidecars`
- **THEN** it holds `{ "send": { "component": "<component ID>", "name": "player-input", "values": { "moveX": 0.5, "moveY": 0, "sword": false, "gamepad": true } } }`

### Requirement: The guide and the system prompt give the edit tools

The topics `script-api`, `view-api`, and `sidecars` and the system prompt SHALL name `editScript` and `editView`, and SHALL say that an edit checks the code first and writes nothing when the check finds a problem. The system prompt and the topics `script-api` and `view-api` SHALL tell the agent to use an edit for a small change of a file of the state, and a write for a new file or a large change.

#### Scenario: The topics and the prompt name the edit tools

- **WHEN** an agent reads `script-api`, `view-api`, `sidecars`, and the system prompt
- **THEN** each one names `editScript` and `editView`, and says that an edit writes nothing when the check finds a problem

#### Scenario: The argument wish of an edit

- **WHEN** an agent reads the system prompt and the topic `workbench-and-product`
- **THEN** each one says to give the argument `wish` for each script that the agent writes or edits for a component type that has no stored wish of the designer

#### Scenario: The rule of an edit

- **WHEN** an agent reads `script-api`, `view-api`, and the system prompt
- **THEN** each one says to use `editScript` or `editView` for a small change of a file of the state, and `writeScript` or `writeView` for a new file or a large change

### Requirement: The guide and the system prompt tell the agent to read a file that the person names

The system prompt SHALL name `listProjectFiles` and `readProjectFile` in its list of tools. The system prompt and the topic `workbench-and-product` SHALL tell the agent to read a file of the project that the wish names with `readProjectFile` before it uses the content, and not to guess the content. The topic SHALL say that the tools write nothing, and which files they refuse.

#### Scenario: A wish names a data file

- **WHEN** an agent reads the system prompt and `workbench-and-product`
- **THEN** each one names `readProjectFile` and has the rule to read a file that the wish names and not to guess its content

#### Scenario: The refusals in the topic

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that the tools write nothing, and that they refuse a path outside the project folder, a file that can hold a secret, and a file that git ignores

### Requirement: The topic view-api gives the tab of a workbench tool

The topic `view-api` SHALL say that the page shows each top-level entity of the workbench that draws a view in its own tab, and that a tool is one top-level entity. It SHALL tell the agent to give the entity of a tool a `Name` field with the name of the tool, to put the other entities of the tool under that entity through reference fields of its view, and that a tool panel can be as tall as it needs because its tab scrolls.

#### Scenario: The rule in the topic

- **WHEN** a test reads the topic `view-api`
- **THEN** the topic has a section "The tab of a workbench tool" that names the tab, the `Name` field, the reference fields, and the scroll of the tab

### Requirement: The guide and the system prompt give the tools that remove code

The topics `script-api`, `view-api`, and `workbench-and-product` and the system prompt SHALL name `removeScript` and `removeView`. The topic `workbench-and-product` and the system prompt SHALL say that one undo of the wish brings back a script or a view that a removal removed.

#### Scenario: The names of the remove tools

- **WHEN** an agent reads `script-api`, `view-api`, `workbench-and-product`, and the system prompt
- **THEN** each one names `removeScript` and `removeView`

### Requirement: The system prompt gives the rule for code of a try

The system prompt SHALL hold this rule: "Try code with `checkScript`, `checkView`, and `playTest`. When you write a script or a view only for a try, remove it with `removeScript` or `removeView` before you call `reply`. The reply names only the files that stay."

#### Scenario: The rule of a try

- **WHEN** an agent reads the system prompt
- **THEN** the section "Rules" holds the rule of a try word for word, and the line of each of `removeScript` and `removeView` in the section "Your tools" says that the undo of the wish brings the files back

### Requirement: The topic assets says that a workbench image of putImage can go into the product

The section "The tool putImage" of the topic `assets` SHALL say that, with the target `workbench`, `putImage` also keeps the bytes in the byte storage of the product, so a script of the workbench can write the hash into a product asset.

#### Scenario: The workbench image and the product

- **WHEN** an agent reads the section "The tool putImage" of the topic `assets`
- **THEN** the section says that a `putImage` for the workbench also keeps the bytes in the product, and that a workbench script can write that hash into a product asset

### Requirement: The topic script-api gives the fault in a tool result

The topic `script-api` SHALL say that a tool result with `fault` means that a script is stopped, that a reload of the script does not clear the fault, that only the designer clears it with Resume, and that the agent names the fault and Resume in its reply.

#### Scenario: The fault in a tool result

- **WHEN** an agent reads the topic `script-api`
- **THEN** the topic names the key `fault` of a tool result, says that a reload does not clear a fault, says that the designer presses Resume, and tells the agent to name the fault and Resume in its reply

### Requirement: The topic image-pipeline gives the pipeline of an image asset

The guide SHALL have the topic `image-pipeline`. It SHALL give the terms of the pipeline and the eleven tools with one example call of each. It SHALL tell the agent to change the picture of an image asset only through the pipeline tools, and SHALL say what the reconciler does with a picture that changes outside its pipeline. It SHALL say that no tool changes a type of Wishem, and that `runStage` asks the designer before a run that costs money. Each example call SHALL pass the schema of its tool.

#### Scenario: The list of topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the list has `image-pipeline` with a description of one line

#### Scenario: The terms

- **WHEN** a test reads the topic
- **THEN** it holds the terms pipeline, pipeline component, stage, stage type, active picture, label, source hash, out of date, and costs money, and the sentence that the agent does not change the picture of an image asset with `setField` on the asset

#### Scenario: The tool keepOutput

- **WHEN** a test reads the topic
- **THEN** it holds the sentence that `keepOutput` starts no run, and that the agent calls it only when the wish asks to keep the output of a stage

#### Scenario: No automatic and no manual stage

- **WHEN** a test reads the topic
- **THEN** it holds no text `result stage`, `automatic`, or `manual`

#### Scenario: The example calls

- **WHEN** the test of the guide reads the JSON blocks of the topic
- **THEN** each call passes the schema of its tool

### Requirement: The system prompt names the pipeline tools

The system prompt SHALL say that an image asset is a pipeline, SHALL name the tool `readPipeline` and the topic `image-pipeline`, and SHALL tell the agent to read the topic before it changes the picture of an image asset.

#### Scenario: The prompt

- **WHEN** a test reads the system prompt
- **THEN** it holds `readPipeline` and `image-pipeline`

### Requirement: The topic stage-types gives how to write a stage type

The guide SHALL have the topic `stage-types`. It SHALL give the two tool calls that make a stage type, `stage()` with its request and its context, the standard fields, the reserved notes, when a stage runs, what makes a stage cost money, the view of a stage type, a derived stage type, and the complete example `Flip`. Each code example SHALL pass the type check of the guide tests, and each example call SHALL pass the schema of its tool.

#### Scenario: The example Flip

- **WHEN** the guide tests check the code blocks of the topic
- **THEN** the script of `Flip` passes the type check with the generated type `Settings`

#### Scenario: The list of topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the list has `stage-types` with a description of one line

### Requirement: The system prompt points to the stage types

The system prompt SHALL say that a wish for a step, a filter, or a stage of an image makes a stage type, SHALL name the topic `stage-types` and the tool `addStageType`, and SHALL tell the agent not to build a chain of targets for an image asset.

#### Scenario: The prompt

- **WHEN** a test reads the system prompt
- **THEN** it holds `stage-types` and `addStageType`, in a rule about a step of an image
