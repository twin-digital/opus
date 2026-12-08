## ADDED Requirements

### Requirement: The topic image-filters gives the steps of a chain of images

The guide SHALL hold the topic `image-filters` with the title `Image filters`. It SHALL give a step as a workbench component type with a task on `changed`, with the fields `images` (`image-list`), the option fields, and `target` (`component` with a requirement). It SHALL give the three forms **repair**, **measure**, and **select**, the item form `{ image, candidate?, notes }`, the reserved note `dropped`, and that a step keeps `candidate`. It SHALL give the push chain: the generator pushes into the first step, each step pushes its list through `target`, a select step pushes one image into a `bytes` field, a list cannot go into a field of one image, a write through a reference in a task result sends `changed` to its target, a change of an option field runs the step again on its images and each step after it with no call of the generator, an equal list gives no write, a cycle of targets gives a warning, and a write that enters its own path fails the task with `The write through the reference "target" enters a cycle: <cycle>.`

#### Scenario: The sections

- **WHEN** an agent calls `guide` with the topic `image-filters`
- **THEN** the text has the sections `A step`, `The items`, `The push chain`, `eachImage`, `PNG files`, `A repair step`, `A measure step`, and `A select step`, in this order, and names `dropped`, `candidate`, `changed`, `target`, and the topic `tasks`

### Requirement: The topic image-filters gives eachImage and its cache

The topic `image-filters` SHALL give `eachImage(items, fn, options?)`: the result of `fn` (`image`, `notes`, `drop`), that a dropped item passes, the order, each error text, the parts of the cache key, that a hit does not get or decode the image, that the cache lives only as long as its task process, that a replay uses the recorded task results and not the cache, the rule that `fn` depends only on the image and the option fields, and the line `ended (eachImage: <run> run, <cached> from the cache)`.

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

The topic `image-filters` SHALL have three `ts` blocks, in this order: the repair step `Snap`, the measure step `Fill`, and the select step `Best`. Each SHALL start with the line `// fixture package`, import `task` and types from `@thrashplay/wishem-scripts`, and have one task on `changed`. `Snap` and `Fill` SHALL call `eachImage` and import `decode` from `fast-png`, and `Snap` SHALL also import `encode`. `guide-check.test.ts` SHALL check the three blocks with the real types of `fast-png` in the folder `workbench/scripts` of a project, with the fields of the design for each block.

#### Scenario: The three examples

- **WHEN** the tests of `@thrashplay/wishem-agent` check the three blocks
- **THEN** each block gives no problem

#### Scenario: An example with a type error

- **WHEN** a copy of `Snap` writes a string into `images` of the target
- **THEN** the check gives a problem

### Requirement: The examples of the topic image-filters run as a chain against the fake image service

A test of `@thrashplay/wishem-workbench-app` with real processes SHALL write the three blocks of the topic `image-filters` as the scripts `Snap`, `Fill`, and `Best` of the fixture project `image-filters`, with a copy of the real `fast-png` in the project. It SHALL run the chain `Source`, `Snap`, `Fill`, `Best`, and `Sprite` against the fake image service with `images` `sequence`, and SHALL do steps 3 to 9 of the test guide of the design at the data level. It SHALL check the counts of each line of `eachImage`, the image of `Sprite`, the notes of `Best`, the failed select of an empty list, the number of requests of the service after a rewind, a replay, and a restart, and the empty cache after a restart.

#### Scenario: More images with the cache

- **WHEN** `Source` generates 2 images, and then 2 more
- **THEN** the second run of `Snap` prints `(eachImage: 2 run, 2 from the cache)`, and the service has 4 requests

#### Scenario: A change of the palette

- **WHEN** `palette` of `Snap` becomes `#ef4444 #22c55e`
- **THEN** `Snap` prints `(eachImage: 4 run, 0 from the cache)`, the service has 4 requests, and `image` of `Sprite` is the hash of the red square

#### Scenario: Each image dropped

- **WHEN** `minFill` of `Fill` becomes `0.6`
- **THEN** the task of `Best` is `failed` with `No image to select: the list has no image that is not dropped.`, and `image` of `Sprite` does not change

### Requirement: The topic tasks and the system prompt point to the topic image-filters

The list of the context in the topic `tasks` SHALL name `eachImage` and the topic `image-filters`. The system prompt SHALL tell the agent to read the topic `image-filters` before it writes a step of a chain of images.

#### Scenario: The pointers

- **WHEN** an agent reads the topic `tasks` and the system prompt
- **THEN** both name `image-filters`, and the topic `tasks` names `eachImage`
