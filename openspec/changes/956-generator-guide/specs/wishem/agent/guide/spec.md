# Spec Delta

## MODIFIED Requirements

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `model-contract`, `pixellab`, `renderers`, `script-api`, `sidecars`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, model-contract, pixellab, renderers, script-api, sidecars, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`

## ADDED Requirements

### Requirement: The topic pixellab gives the API of PixelLab

The guide SHALL hold the topic `pixellab`. It SHALL give the endpoint `POST https://api.pixellab.ai/v2/create-image-pixen`, the header `Authorization: Bearer <key>`, the request keys with their limits, the form of the response with the PNG as a `data:` URL in `image.base64`, the statuses 401, 402, 422, 429, and 529 (a 422 gives `detail` as a list), the time of a call (from some seconds to some minutes, so a time limit of some minutes), and the price of one image.

#### Scenario: The parts of the API

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic names the endpoint, `Authorization: Bearer`, `description`, `image_size`, `width`, `height`, `no_background`, `seed`, `image.base64`, `data:image/png;base64,`, `usage`, and each of the five statuses

#### Scenario: The topic says where the call runs

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic says that a handler of a script has no network and no secret, so that no script calls the service until Wishem has tasks and secrets (#948), and the topic gives no `ts` example of a call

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
