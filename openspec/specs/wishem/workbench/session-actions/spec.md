# wishem/workbench/session-actions Specification

## Purpose

Records the actions of the designer in each session of the workbench, with their times, and prints a summary of a session, so that a trial can count the actions that a designer needs.

## Requirements

### Requirement: Each session of the workbench has a session log

When the start of the workbench has a sessions folder, the workbench SHALL write one session log for each run: the file `<sessions folder>/<session id>.jsonl`. The session ID SHALL be the UTC start time in the form `2026-12-11T09-14-02-118Z`. The first line SHALL be a `session-start` line. The command `wishem workbench` SHALL give the sessions folder `<project>/.wishem/sessions`. With no sessions folder, the workbench SHALL write no session log.

#### Scenario: A project starts the workbench

- **WHEN** the designer runs `wishem workbench` in a project
- **THEN** the folder `.wishem/sessions` of the project has a new file `<session id>.jsonl` whose first line has the kind `session-start`, the session ID, and the time

#### Scenario: A second start

- **WHEN** the designer stops the workbench and starts it again
- **THEN** the folder has two session logs, and the second start does not change the first file

#### Scenario: No sessions folder

- **WHEN** the start script runs with no option `--sessions`
- **THEN** the workbench writes no session log and serves no route `/@wishem/session/errors`

### Requirement: The log has one line for each action

Each line after the first SHALL be one JSON object with the kind of the action, its time `at` (ISO 8601, UTC, milliseconds), and the sequence number `seq` of its input when it comes from an input. The workbench SHALL get the actions from the inputs that the hub applies after the start prints `workbench at` and the first asset scan of each mounted store ends. An input that is applied before SHALL give no action. The record of the hub SHALL NOT get a time.

#### Scenario: A wish

- **WHEN** the designer sends a wish from the wish box
- **THEN** the log gets one line with the kind `wish`, the time, and the sequence number of the `agent/wish` input

#### Scenario: The inputs of the start

- **WHEN** the workbench restores its state and reports its packages at the start
- **THEN** the log has no action line for those inputs

#### Scenario: An asset file changed while no construct ran

- **WHEN** a product asset file changed while the workbench was stopped, and the first asset scan of the start sends its new bytes
- **THEN** the log has no `asset-change` line for that input

#### Scenario: A hand swap of an asset file in the session

- **WHEN** the designer replaces a product asset file on disk after the first asset scan
- **THEN** the log gets one `asset-change` line with the asset ID

#### Scenario: The record has no time

- **WHEN** the session log has lines
- **THEN** each recorded input of the hub has only `seq`, `source`, `type`, and `payload`

### Requirement: The kinds of action

The workbench SHALL give these kinds: `wish` (an `agent/wish` input), `undo` (an `agent/undo` input), `generation` and `regeneration`, `import`, `asset-change`, `select`, `picture`, `image-call`, and `error`. An input of type `agent/*` and an input of type `hub/*` SHALL give no action. An input of the agent in a wish SHALL give only `picture` actions. An input that is the effect of an action SHALL give no action of the kind of that action.

#### Scenario: An undo

- **WHEN** the designer selects Undo for a wish
- **THEN** the log gets one `undo` line, and the rewind and the reports of the undo give no line

#### Scenario: The changes of a wish

- **WHEN** the agent adds an asset with no image and sets fields in a wish
- **THEN** the log has the `wish` line and no line for the changes of the agent

#### Scenario: A rewind

- **WHEN** a `hub/rewind` input changes the product assets
- **THEN** the log gets no line

### Requirement: A generation has the count of its images

An input that is not from the agent, that has no error, and that adds one or more workbench assets with a component of the type `Generation` SHALL give one action with the count of those assets in `images`, and in `generator` the component of the input, or the input type when the input names no component. The kind SHALL be `regeneration` when the same session log already has a generation of that generator, and `generation` otherwise.

#### Scenario: The first generation

- **WHEN** the designer selects Generate in a generator with a batch of 2, and the task adds 2 candidates
- **THEN** the log gets one `generation` line with `images` 2

#### Scenario: Generate again

- **WHEN** the designer selects Generate in the same generator again, and the task adds 1 candidate
- **THEN** the log gets one `regeneration` line with `images` 1

#### Scenario: A failed generation

- **WHEN** the task of a generator ends with an error
- **THEN** the log gets no `generation` line and no `regeneration` line

#### Scenario: A script makes a generation

- **WHEN** a script adds 2 candidates and sets `picked` to one of them in the same input
- **THEN** the log gets one `generation` line with `images` 2 and no `select` line

### Requirement: An import and a change of an asset

A `product/add-asset` input from the page SHALL give one `import` action with the asset ID. Another input that is not from the agent and that adds, removes, or changes a product asset SHALL give one `asset-change` action for each changed asset, with the asset ID, the input type, and the source `by`. The source `by` SHALL be `task` for `tasks/*`, `script` for `update/*` or `time/*`, `page` for the page, `storage` for the storage of the product folder, and `unknown` for each other input.

#### Scenario: An imported PNG file

- **WHEN** the designer drops one PNG file on the assets section
- **THEN** the log gets one `import` line with the ID of the new asset

#### Scenario: A rename

- **WHEN** the designer renames a product asset in the page
- **THEN** the log gets one `asset-change` line with the asset ID, the input type, and `by` `page`

#### Scenario: A change of a task

- **WHEN** the select step of a generator pushes an image into a product asset
- **THEN** the log gets one `asset-change` line with `by` `task` and one `picture` line

#### Scenario: A change of a script

- **WHEN** a script sets a field of a product asset
- **THEN** the log gets one `asset-change` line with `by` `script`

### Requirement: The select of a candidate

An input that is not from the agent, that adds no `Generation` asset, and that changes a field of the type `asset` to name a different workbench asset with a `Generation` component SHALL give one `select` action with the asset ID of the candidate.

#### Scenario: The designer picks an earlier candidate

- **WHEN** a generator has two candidates and the designer picks the first one
- **THEN** the log gets one `select` line with the ID of the first candidate

#### Scenario: A generation sets the newest candidate

- **WHEN** a generation adds a candidate and sets `picked` to it in the same input
- **THEN** the log gets the `generation` line and no `select` line

### Requirement: The page reports each error that it shows

The page SHALL report each element that has the role `alert` or the attribute `data-shown-error` when it shows with a text that is not empty, and when its text changes. The report SHALL hold the text (at most 500 characters). The page SHALL report one element with one text one time while it shows. The toolkit SHALL mark a `danger` callout, a `failed` task status, and the error text of a field with `data-shown-error`.

#### Scenario: A wish fails

- **WHEN** a wish fails and the wish box shows the callout `The wish failed`
- **THEN** the log gets one `error` line with the text of the callout

#### Scenario: The same error stays

- **WHEN** the page draws the same shown error again with the same text
- **THEN** the log gets no second line

#### Scenario: A field error

- **WHEN** the designer types the package name `-bad` and the form shows the error of the field
- **THEN** the log gets one `error` line with the text of the field error

#### Scenario: A failed import

- **WHEN** an import of a file fails and the assets section shows the reason
- **THEN** the log gets one `error` line with the reason

### Requirement: The route of shown errors

The workbench SHALL serve `POST /@wishem/session/errors` with the trust checks of the routes `/@wishem/secrets`: only the exact origin and host of the page. The body SHALL be JSON `{ "text": string }` with a text of 1 to 500 characters and a size of at most 4096 bytes. A good report SHALL get 204 and one `error` line with the time of its arrival. A bad body SHALL get 400, and a request that fails the trust checks SHALL get 403. Neither SHALL write a line.

#### Scenario: A good report

- **WHEN** the page posts `{"text":"The asset is not added."}`
- **THEN** the route answers 204 and the log gets one `error` line with that text

#### Scenario: A different origin

- **WHEN** a request has an origin that is not the origin of the page
- **THEN** the route answers 403 and the log gets no line

#### Scenario: A body that is not correct

- **WHEN** the body is not JSON, has no text, or has a text of more than 500 characters
- **THEN** the route answers 400 and the log gets no line

### Requirement: A fault of the session log does not stop the workbench

When a write of the session log fails, the workbench SHALL print one line `wishem: the session log cannot be written (<reason>). The workbench goes on with no session log.` and SHALL write no more lines in that run. The workbench SHALL go on.

#### Scenario: The folder cannot be written

- **WHEN** the sessions folder is read-only
- **THEN** the workbench starts, prints the line one time, and the page works

### Requirement: A command prints the summary of a session

`wishem actions [<folder>] [--session <id>] [--json]` SHALL print the summary of the newest session log of the project, or of the session `<id>`: the session ID and file, the count of each kind (also 0), the images of the generations and of the regenerations, the pictures for each source, the image calls of each wish, the time from the first action to the last action, and each error with its time. `--json` SHALL print the same summary as one JSON object.

#### Scenario: A known session

- **WHEN** a session log has 3 wishes, a generation with 2 images, 2 regenerations with 1 image each, 1 import, 2 asset changes, 1 select, 1 picture of the agent, 1 image call, 1 undo, and 2 errors, from 09:14:40 to 09:27:11
- **THEN** the command prints the counts 3, 1, 2, 1, 2, 1, 1, 1, 1, 2, the images 2 and 2, the picture count with `agent 1`, one line for each wish with its number of image calls, the time `12m 31s`, and the two errors, and ends with exit code 0

#### Scenario: A session with no action

- **WHEN** the session log has only its first line
- **THEN** the command prints each count as 0, the time `0s`, and `errors: none`

#### Scenario: A line that is not correct

- **WHEN** the last line of the log is not complete
- **THEN** the command skips it, prints `wishem: 1 line of the session log is not correct and is skipped` to stderr, and prints the summary of the other lines

### Requirement: The command refuses a missing session

The command SHALL end with exit code 1 and one line on stderr when the folder is not a project, when the project has no session log, or when the session `<id>` does not exist. A wrong option SHALL end with exit code 2 and the usage.

#### Scenario: No session

- **WHEN** the project has no folder `.wishem/sessions` or the folder has no session log
- **THEN** the command prints `wishem: <project>/.wishem/sessions has no session log. Start the workbench with: wishem workbench` and ends with exit code 1

#### Scenario: An unknown session

- **WHEN** the designer gives `--session 2026-01-01T00-00-00-000Z` and no such file exists
- **THEN** the command prints `wishem: no session 2026-01-01T00-00-00-000Z in <project>/.wishem/sessions` and ends with exit code 1

#### Scenario: An unknown option

- **WHEN** the designer gives `wishem actions --all`
- **THEN** the command prints the usage and ends with exit code 2

### Requirement: A picture has its source

An input that is not of type `hub/*` or `agent/*`, and that sets a `bytes` field of a workbench asset or a product asset to a new hash, SHALL give one `picture` action for each field, with the sequence number, the model, the asset ID, the hash, and the source `by`. The source `by` is `agent`, `script`, `task`, `page`, `storage`, or `unknown`. An action of the agent SHALL have the wish ID in `wish`. A product picture with the hash of a workbench asset SHALL have the ID of that asset in `from`.

#### Scenario: A picture of the agent

- **WHEN** the agent keeps an image with `putImage` and adds a product asset with its hash
- **THEN** the log gets one `picture` line with `by` `agent`, the wish ID, and the hash

#### Scenario: A picture of a script

- **WHEN** a script sets the bytes of a product asset to a new hash
- **THEN** the log gets one `picture` line with `by` `script`

#### Scenario: A picture of a select step

- **WHEN** a task writes the hash of a candidate into the bytes of a product asset
- **THEN** the log gets one `picture` line with `by` `task` and the ID of the candidate in `from`

#### Scenario: A candidate of a generation

- **WHEN** a task adds a workbench asset with image bytes
- **THEN** the log gets one `picture` line with the model `workbench` and `by` `task`

#### Scenario: The hash stays

- **WHEN** an input renames a product asset and keeps its bytes
- **THEN** the log gets no `picture` line

### Requirement: The image calls of the agent are in the log

When a tool of a wish keeps an image in a byte storage, the workbench SHALL add one `image-call` action with the wish ID, the tool name, and the hash. A call that the byte storage refuses SHALL give no line.

#### Scenario: A call of putImage

- **WHEN** the agent calls `putImage` with a valid grid of pixels
- **THEN** the log gets one `image-call` line with the wish ID, `putImage`, and the hash of the image

#### Scenario: A refused call

- **WHEN** a `putImage` call has no pixels and no SVG
- **THEN** the log gets no `image-call` line
