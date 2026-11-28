## MODIFIED Requirements

### Requirement: One command runs the product

The command `node run.mjs` in a product build SHALL read and check `model/`, start the product construct with the scripts of the build and a clock with the step of `product.json`, and serve the link at `/link`. With a page, it SHALL serve the files of `page/` on the same port. It SHALL print the name of the product, the counts of the model, the address of the page (with a page), and the address of the link. The time SHALL run from the start.

#### Scenario: The sample product

- **WHEN** the end user runs `node run.mjs` in a build of the sample product with a page
- **THEN** the terminal shows `wishem: product sample-product`, `wishem: 2 component types, 1 entity`, `wishem: page at http://127.0.0.1:4770/`, and `wishem: link at ws://127.0.0.1:4770/link`

#### Scenario: A build with no page

- **WHEN** the end user runs `node run.mjs` in a build with no `page/` folder
- **THEN** the terminal shows no line of a page, and a request to `/` gets status 404

### Requirement: The hub of the product runs in the product process

The hub, the subsystems, and the clock of the product construct SHALL run in the product process. Each renderer SHALL reach the hub through the link. A client of the link SHALL get `welcome` with the parts `time`, `update`, and `store`.

#### Scenario: A client of the link

- **WHEN** a client opens the link of a running product process with one output subsystem
- **THEN** it gets `welcome` with the parts `time`, `update`, and `store`, and an `applied` event after each tick

## ADDED Requirements

### Requirement: A fault of a script pauses the product process

When a handler of a script of the build throws, the product process SHALL record the fault in the part `update`, pause the time, print `wishem: the script <name> failed at the event <event>: <message>`, and continue to serve the link.

#### Scenario: A handler throws

- **WHEN** a build has a script whose handler of `time/advance` throws `Error('boom')`, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event time/advance: boom`, the part `time` has `running` `false`, and a client of the link gets `welcome`
