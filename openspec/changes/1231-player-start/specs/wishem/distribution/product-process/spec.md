## MODIFIED Requirements

### Requirement: One command runs the product

The command `node run.mjs` in a product build SHALL read and check `model/`, start the product construct with the scripts of the build and a clock with the step of `product.json`, and serve the link at `/link`. With a page, it SHALL serve the files of `page/` on the same port. It SHALL print the name of the product, the counts of the model, the address of the page (with a page), and the address of the link. The time SHALL start as the requirement "The start of the time" gives.

#### Scenario: The sample product

- **WHEN** the end user runs `node run.mjs` in a build of the sample product with a page
- **THEN** the terminal shows `wishem: product sample-product`, `wishem: 4 component types, 1 entity`, `wishem: the game waits for Start on the page`, `wishem: page at http://127.0.0.1:4770/`, and `wishem: link at ws://127.0.0.1:4770/link`

#### Scenario: A build with no page

- **WHEN** the end user runs `node run.mjs` in a build with no `page/` folder
- **THEN** the terminal shows no line of a page, and a request to `/` gets status 404

### Requirement: The time of the product can start paused

With `--paused`, the part `time` SHALL start with `running` false, and the process SHALL print `wishem: the time of the product starts paused`. This SHALL apply to each build, also with `--godot` and with no page. A client of the link can then advance the time with `time/advance`, or start it with `time/set-running`.

#### Scenario: A paused start

- **WHEN** the end user runs `node run.mjs --paused` and no input arrives for 1500 milliseconds
- **THEN** the part `time` holds 0 ticks

#### Scenario: A paused start with Godot

- **WHEN** the end user runs `node run.mjs --paused --godot <path>` in a build with a Godot pack and no page, and no input arrives for 1500 milliseconds
- **THEN** the terminal shows `wishem: the time of the product starts paused`, and the part `time` holds 0 ticks with `running` `false`

### Requirement: A fault of a script pauses the construct process

When a handler of a script of the build throws, the construct process SHALL record the fault in the part `update`, pause the time, print `wishem: the script <name> failed at the event <event>: <message>`, and continue to serve the link. The construct process SHALL write its lines to the terminal of `run.mjs`.

#### Scenario: A handler throws

- **WHEN** a build with no page has a script whose handler of `time/advance` throws `Error('boom')`, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event time/advance: boom`, the part `time` has `running` `false`, and a client of the link gets `welcome`

#### Scenario: A handler throws after the start of a page

- **WHEN** a build with a page has a script whose handler of `time/advance` throws `Error('boom')`, and a page link sends `time/set-running` with `running` `true`
- **THEN** the terminal shows `wishem: the script <name> failed at the event time/advance: boom`, and the part `time` has `running` `false`

## ADDED Requirements

### Requirement: The start of the time

A run of a build with a page and with no `--godot` SHALL wait for the player: the part `time` SHALL start with `running` `false`, and the process SHALL print `wishem: the game waits for Start on the page` before the line of the page. A run of a build with no page, and a run with `--godot`, SHALL start with `running` `true` when `--paused` is not given.

#### Scenario: A build with a page

- **WHEN** the end user runs `node run.mjs --port 0` in a build with a page, and no input arrives for 1500 milliseconds
- **THEN** the part `time` holds 0 ticks with `running` `false`

#### Scenario: A build with no page

- **WHEN** the end user runs `node run.mjs --port 0` in a build with no page
- **THEN** the terminal shows no line `wishem: the game waits for Start on the page`, and a client of the link gets an `applied` event of `time/advance` with no input of its own

#### Scenario: A build with a page and Godot

- **WHEN** the end user runs `node run.mjs --godot <path>` in a build with a page and a Godot pack
- **THEN** the terminal shows no line `wishem: the game waits for Start on the page`, and the part `time` has `running` `true`

#### Scenario: Start through the link

- **WHEN** a build with a page waits for the player, and a client of the link sends `time/set-running` with `running` `true`
- **THEN** the hub accepts the input, and the clock sends ticks

### Requirement: The time pauses when the last page closes

A run that waits for the player SHALL count the links whose output subsystem has an ID of the form `product-page-<16 hexadecimal digits>-view`. When that count becomes 0 and `running` is `true`, the construct process SHALL send `time/set-running` with `running` `false` from its input subsystem `product-process`. A link of a different client SHALL NOT change the count.

#### Scenario: The only page closes

- **WHEN** a page link started the time, and that link closes
- **THEN** the part `time` gets `running` `false` from the source `product-process`, and the count of ticks stops

#### Scenario: Two pages

- **WHEN** two page links are open, the time runs, and one of them closes
- **THEN** the time still runs

#### Scenario: A client that is not a page

- **WHEN** a page link started the time, a client with the output subsystem `test-viewer` is open, and the page link closes
- **THEN** the part `time` gets `running` `false`

#### Scenario: A refused hello

- **WHEN** a page link is not open, and the hub refuses a hello after it attached the view subsystem of that hello
- **THEN** the construct process sends no `time/set-running` input, and a time that a client with another ID started stays `running` `true`

#### Scenario: No pause with Godot

- **WHEN** `node run.mjs --godot <path>` runs a build with a page, a page link opens, and that link closes
- **THEN** the time still runs

### Requirement: A page during the start

A page link that the hub accepts before `update/start` SHALL count like each other page link. A `time/set-running` from it SHALL apply in the order of arrival, and the scripts SHALL get `start` one time.

#### Scenario: Start before update/start

- **WHEN** a test holds the start of the scripts, a page link sends `time/set-running` with `running` `true`, and the test then releases the hold
- **THEN** the handler of `start` runs one time, and the clock sends ticks

#### Scenario: A page that closes before update/start

- **WHEN** a test holds the start of the scripts, a page link sends `time/set-running` with `running` `true` and then closes, and the test then releases the hold
- **THEN** the part `time` has `running` `false`, and the handler of `start` runs one time

### Requirement: The construct process knows the Godot application

`run.mjs` SHALL pass the flag `--godot` to `construct.mjs` when the end user gives `--godot <path>`, and SHALL NOT pass it otherwise.

#### Scenario: The arguments of the construct process

- **WHEN** the end user runs `node run.mjs --port 0 --godot <path>`
- **THEN** `construct.mjs` gets the arguments `--port 0 --godot`, and with no `--godot` it gets `--port 0`
