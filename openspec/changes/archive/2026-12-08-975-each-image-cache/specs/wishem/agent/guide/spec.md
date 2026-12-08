## ADDED Requirements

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
- **THEN** it checks the counts of each line of `eachImage`, the image of `Sprite`, the notes of `Best`, the failed select of an empty list, the number of requests of the service after a rewind, a replay, and a restart, and the empty cache after a restart

#### Scenario: More images with the cache

- **WHEN** `Source` generates 2 images, and then 2 more
- **THEN** the second run of `Snap` prints `(eachImage: 2 run, 2 from the cache)`, and the service has 4 requests

#### Scenario: A change of the palette

- **WHEN** `palette` of `Snap` becomes `#ef4444 #22c55e`
- **THEN** `Snap` prints `(eachImage: 4 run, 0 from the cache)`, `Fill` prints `(eachImage: 2 run, 2 from the cache)`, the service has 4 requests, and `image` of `Sprite` is the hash of the red square

#### Scenario: Each image dropped

- **WHEN** `minFill` of `Fill` becomes `0.6`
- **THEN** the task of `Best` is `failed` with `No image to select: the list has no image that is not dropped.`, and `image` of `Sprite` does not change

### Requirement: The topic tasks and the system prompt point to the topic image-filters

The list of the context in the topic `tasks` SHALL name `eachImage` and the topic `image-filters`. The system prompt SHALL tell the agent to read the topic `image-filters` before it writes a step of a chain of images.

#### Scenario: The pointers

- **WHEN** an agent reads the topic `tasks` and the system prompt
- **THEN** both name `image-filters`, and the topic `tasks` names `eachImage`

## MODIFIED Requirements

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `generators`, `image-filters`, `model-contract`, `packages`, `pixellab`, `renderers`, `script-api`, `sidecars`, `tasks`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, generators, image-filters, model-contract, packages, pixellab, renderers, script-api, sidecars, tasks, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`

### Requirement: The topic tasks gives a task handler and its context

The guide SHALL hold the topic `tasks`. It SHALL give `task(handler, options?)` with the value import, `timeLimit` (1 to 3600 seconds, default 120), the props as they were at the event, the context (`event`, `self`, the lookups, `ref`, `bytes.put`, `bytes.get`, `fetch`, `secrets`, `signal`, `progress`, `newId`, and `eachImage`), and the rule that a task returns its writes in the form of a handler result and `newAssets`, which apply as one recorded input.

#### Scenario: The context and the writes

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `task`, `timeLimit`, `bytes.put`, `bytes.get`, `fetch`, `secrets`, `signal`, `progress`, `newId`, `through`, and `newAssets`, and says that a task has no other way to change the model

#### Scenario: The example of a task

- **WHEN** a test gives the first `ts` example of `tasks` to the check, with the script name `Picture`, a sidecar that declares the secret `pixellab` and a definition with the fields `description`, `service`, and `image`
- **THEN** the check gives no problem, and the example calls the `fetch` of the context with the header `Authorization: Bearer` and the value of `secrets.pixellab`, decodes `image.base64` with `atob`, and returns a write of `image`
