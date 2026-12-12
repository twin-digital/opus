## MODIFIED Requirements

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

### Requirement: An import and a change of an asset

A `product/add-asset` input from the page SHALL give one `import` action with the asset ID. An input that is not from the agent, that adds, removes, or changes a product asset, and that is not an import, SHALL give one `asset-change` action for each changed asset, with the asset ID, the input type, and the source `by`. The source `by` SHALL be `task` for an input of type `tasks/*`, `script` for an input of type `update/*` or `time/*`, `page` for an input from the page, `storage` for an input from the storage of the product folder, and `unknown` for each other input.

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

## ADDED Requirements

### Requirement: A picture has its source

An input that is not of type `hub/*` or `agent/*`, and that sets a field of the type `bytes` of an asset of the workbench model or of the product model to a hash that the field did not have, SHALL give one `picture` action for each such field. The action SHALL have the sequence number, the model (`workbench` or `product`), the asset ID, the hash, and the source `by` of the input (`agent`, `script`, `task`, `page`, `storage`, or `unknown`). The source SHALL be `agent` for an input of a wish, and the action SHALL then have the wish ID in `wish`. A `picture` action in the product model whose hash is the hash of a workbench asset SHALL have the ID of that asset in `from`.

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
