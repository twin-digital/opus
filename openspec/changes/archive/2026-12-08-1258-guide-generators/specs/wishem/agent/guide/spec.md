# Spec Delta

## MODIFIED Requirements

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `generators`, `model-contract`, `packages`, `pixellab`, `renderers`, `script-api`, `sidecars`, `tasks`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, generators, model-contract, packages, pixellab, renderers, script-api, sidecars, tasks, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`

## ADDED Requirements

### Requirement: The topic generators gives the pattern of a generator

The guide SHALL hold the topic `generators`. It SHALL give the generator component of the workbench, each result as a candidate (a workbench asset with an image component and a Generation component), the fields `outputs` and `picked`, the push through a `component` field, and the new product asset at the first result.

#### Scenario: The parts of the pattern

- **WHEN** a test reads the topic `generators`
- **THEN** it names `outputs`, `picked`, `target`, `Generation`, `newAssets`, `product: true`, `through`, and the secret `pixellab`, and it says that each candidate is kept and that a generation gives one result, that the bytes have no provenance and the write of the hash gives it, and that the push writes each other field of the image component that the target has with the same name and type

#### Scenario: When the service is called

- **WHEN** a test reads the topic `generators`
- **THEN** it says that only the task `generate` calls the service, that a rewind and a replay never call it, that a change of the prompt or of a setting makes the generator out of date, and that the product does not refer to the generator

### Requirement: The topic generators gives the calls of a complete example

The topic `generators` SHALL hold one `json` block with the tool calls that build the example generator: the image types, the type `Generation`, the type `Generator`, `writeScript` with the sidecar secret `pixellab`, `writeView`, and `addEntity`. A value from an earlier result SHALL have the form `<path of call n>`.

#### Scenario: The order of the calls

- **WHEN** a test reads the `json` block of the calls
- **THEN** the tools are `addComponentType` (four times), `writeScript`, `writeView`, and `addEntity`, in that order, and the sidecar of `writeScript` has `"secrets": ["pixellab"]`

#### Scenario: The code of the calls

- **WHEN** a test reads the `code` of `writeScript` and of `writeView` in the block
- **THEN** each is a placeholder that names the `ts` block or the `tsx` block of the topic

### Requirement: The script and the view of the topic generators pass the real check process

The `ts` block of the topic `generators` SHALL give no problem in the real check process as the script of the type `Generator` with its sidecar. The `tsx` block SHALL give no problem as its workbench view, with the toolkit.

#### Scenario: The check of the example

- **WHEN** the tests of `@thrashplay/wishem-agent` check the `ts` block and the `tsx` block of `generators` with a fixture of the type `Generator`
- **THEN** each check gives no problem

#### Scenario: A wrong secret name

- **WHEN** the check gets the `ts` block with a sidecar that declares no secret
- **THEN** the check gives a problem that names `pixellab`

### Requirement: The example of the topic generators follows the rule of the stored wish

The `writeScript` call of the example SHALL give the argument `wish`, the whole description of the script in the words of the designer. The topic SHALL say that a change of a generator from the panel of its type gives no `wish`.

#### Scenario: The argument wish

- **WHEN** a test reads the `writeScript` call of the example
- **THEN** it has a `wish` of 1 to 20000 characters, and the topic says that a call from the panel of the type gives no `wish`

#### Scenario: The call with no wish

- **WHEN** the test with real processes sends the `writeScript` call of the example with no `wish`
- **THEN** the tool server refuses it, and the next call with `wish` writes the script

### Requirement: The example of the topic generators runs in the workbench

With a workbench, the fake image service, and the key of `pixellab` in the secret store, the calls of the topic SHALL build a generator whose task `generate` keeps each result as a candidate, adds one product asset at the first result, and pushes each result into it. The test SHALL pass on Node.js 24 and Node.js 26.

#### Scenario: Two generations

- **WHEN** the test sends `generate`, changes the prompt, and sends `generate` again, with the fake image service in the mode `sequence`
- **THEN** the service logs 2 requests with `auth` `ok` and the status 200, `outputs` holds the 2 candidates in order, `picked` is the second, the product has one new asset, and its image holds the hash of the second PNG

#### Scenario: The candidate

- **WHEN** the first `generate` ends
- **THEN** the candidate has an image component with the hash of the first PNG, and a Generation component with the prompt, the settings, the service, and the time, and with no seed

#### Scenario: Out of date

- **WHEN** the test changes the prompt after the first `generate`
- **THEN** the task entry has `outOfDate` `true`, the product asset is not changed, and the service gets no request

#### Scenario: A rewind and a replay

- **WHEN** the test rewinds to the input before the second `generate`, and a new hub replays the record
- **THEN** `picked` is the first candidate and the product image holds the first hash after the rewind, the replay gives the same models, and the service gets no new request

### Requirement: The system prompt points to the topic generators

The system prompt SHALL tell the agent to read the topic `generators` before it builds a generator.

#### Scenario: The line of the prompt

- **WHEN** a test reads `prompt/system.md`
- **THEN** it names the topic `generators` in a rule about a generator
