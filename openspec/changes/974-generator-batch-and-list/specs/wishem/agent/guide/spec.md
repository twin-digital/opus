# Spec Delta

## MODIFIED Requirements

### Requirement: The topic generators gives the pattern of a generator

The guide SHALL hold the topic `generators`. It SHALL give the generator component of the workbench, each result as a candidate (a workbench asset with an image component and a Generation component), the fields `outputs`, `picked`, and `images`, the batch size, the list setting, the push of a list of image items through a `component` field into the next step, and the select step that pushes one image into an asset of the product.

#### Scenario: The parts of the pattern

- **WHEN** a test reads the topic `generators`
- **THEN** it names `outputs`, `picked`, `images`, `target`, `Generation`, `newAssets`, `product: true`, `through`, and the secret `pixellab`, and it says that each candidate is kept, that each image of a batch is one request and one candidate, that the bytes have no provenance and the write of the hash gives it, and that an item holds the hash, the candidate, and the notes, and it gives the rule of the push of one image, "The push writes the bytes and each other field of the image component of the result that the target component also has, with the same name and type.", and says: "An item of a list holds only the hash, so the push of a list and the push of a select step write only `bytes`."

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

With a workbench, the fake image service, and the key of `pixellab` in the secret store, the calls of the topic SHALL build a generator and a select step. The task `generate` SHALL ask the service once for each image of the batch, keep each image as a candidate, and push the list of its list setting into the select step. The select step SHALL add one product asset at its first run, and push the last item of its list that has no note `dropped` into it. The test SHALL pass on Node.js 24 and Node.js 26.

#### Scenario: A batch of 4 with the list setting all

- **WHEN** the test sends `generate` with the batch size 4 and the list setting `all`, with the fake image service in the mode `sequence`
- **THEN** the service logs 4 requests with `auth` `ok` and the status 200, `outputs` holds the 4 candidates in order, `picked` is the fourth, `images` of the generator and of `Latest` hold 4 items with the hashes of the PNG files 1 to 4 in order, each with its candidate and `notes` `{}`, the product has one new asset, and its image holds the hash of the fourth PNG

#### Scenario: The candidate

- **WHEN** the first `generate` ends
- **THEN** each candidate has an image component with the hash of its PNG, and a Generation component with the prompt, the settings, the service, and the time, and with no seed

#### Scenario: A batch of 1 gives the result of Image generation

- **WHEN** the test sets the batch size to 1 and sends `generate`
- **THEN** the service logs 1 more request, `outputs` holds 5 candidates, `picked` is the fifth, `images` of `Latest` holds 5 items, the product has no new asset, and its image holds the hash of the fifth PNG

#### Scenario: A dropped item

- **WHEN** after the batch of 1, the test sets `images` of `Latest` through the link to the current list with the note `dropped` on the last item
- **THEN** `Latest` runs, the product image holds the hash of the fourth PNG, and the service gets no request

#### Scenario: Each item dropped

- **WHEN** the test then sets each item of `images` of `Latest` to the note `dropped`
- **THEN** the task `changed` of `Latest` is `failed` with `No image to select: the list has no image that is not dropped.`, and the product image does not change

#### Scenario: A generate after a hand edit

- **WHEN** the test then sends `generate` with the batch size 1 and the list setting `all`
- **THEN** the service logs 1 more request, `outputs` holds 6 candidates, `images` of `Latest` holds 6 items with `notes` `{}`, and the product image holds the hash of the sixth PNG

#### Scenario: The list setting this batch

- **WHEN** the test sets the batch size to 2 and the list setting to `this batch`, and sends `generate`
- **THEN** the service logs 2 more requests, `outputs` holds 8 candidates, `images` of the generator holds 8 items, `images` of `Latest` holds the 2 items of the seventh and the eighth PNG, and the product image holds the hash of the eighth PNG

#### Scenario: Out of date

- **WHEN** the test changes the batch size after a `generate`
- **THEN** the task entry of the generator has `outOfDate` `true`, the product asset is not changed, and the service gets no request

#### Scenario: A batch size that is not valid

- **WHEN** the test sets the batch size to 9 and sends `generate`
- **THEN** the task of the generator is `failed` with `The batch size is not an integer from 1 to 8.`, the service gets no request, and no field of the generator, of `Latest`, or of the product changes

#### Scenario: A rewind and a replay

- **WHEN** the test rewinds to the input before the mark of the generate with the batch size 2, and a new hub replays the record
- **THEN** after the rewind `outputs` holds 6 candidates, `picked` is the sixth, `images` of `Latest` holds 6 items, and the product image holds the hash of the sixth PNG, the replay gives the same models, and the service gets no new request

#### Scenario: A stop and a start

- **WHEN** after the failed `generate` of the batch size 9, the test stops the workbench and starts it again with the same folders
- **THEN** no task starts, `images` of `Latest`, `outputs`, and the product image are the same as before the stop, and the product state file holds the hash of the eighth PNG

## ADDED Requirements

### Requirement: The topic generators gives the select step latest

The topic `generators` SHALL give the select step `Latest`: a task on `changed` that takes the last item of its `images` with no note `dropped`, adds one product asset when it has no `target`, and writes the image of that item through `target`. It SHALL give the rule that when a wish asks for a generator and says nothing about a selection, the agent adds a select step `Latest` and sets the `target` of the generator to it.

#### Scenario: The rule of a wish with no selection

- **WHEN** a test reads the topic `generators`
- **THEN** it says that the agent adds a select step `Latest` when a wish asks for a generator and names no selection, and that a list cannot go into the image of a product asset with no select step

#### Scenario: No image to select

- **WHEN** a test reads the section of the select step
- **THEN** it says that with no item that has no note `dropped`, the task fails with `No image to select: the list has no image that is not dropped.` and the product asset keeps its image
