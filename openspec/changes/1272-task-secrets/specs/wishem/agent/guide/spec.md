## MODIFIED Requirements

### Requirement: The topic pixellab gives the API of PixelLab

The guide SHALL hold the topic `pixellab`. It SHALL give the endpoint `POST https://api.pixellab.ai/v2/create-image-pixen`, the header `Authorization: Bearer <key>`, the request keys with their limits, the form of the response with the PNG as a `data:` URL in `image.base64`, the statuses 401, 402, 422, 429, and 529 (a 422 gives `detail` as a list), the time of a call (from some seconds to some minutes, so a time limit of some minutes), and the price of one image.

#### Scenario: The parts of the API

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic names the endpoint, `Authorization: Bearer`, `description`, `image_size`, `width`, `height`, `no_background`, `seed`, `image.base64`, `data:image/png;base64,`, `usage`, and each of the five statuses

#### Scenario: The topic says where the call runs

- **WHEN** an agent reads the topic `pixellab`
- **THEN** the topic says that a handler of a script has no secret, and on Node.js 26 has no network; that the call is in a task, a handler that `task()` of `@thrashplay/wishem-scripts` marks; that the sidecar declares the secret in `secrets`, and the task reads the API token in `context.secrets`; and the topic gives no `ts` example of a call
