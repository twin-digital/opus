# Spec Delta

## MODIFIED Requirements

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
