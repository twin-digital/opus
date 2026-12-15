# PixelLab

PixelLab is the outside service that makes pixel-art images from a text description. This topic gives the endpoint, the request, the response, the errors, the price, and the decisions about size and background.

## Where the call runs

A handler of a script has no secret, and on Node.js 26 it has no network. Make the call in a task: a handler that `task()` of `@thrashplay/wishem-scripts` marks. Only a task calls PixelLab, with the `fetch` of its context. Declare the secret `pixellab` in `sidecar.secrets` of `writeScript`. The task reads the API token in `context.secrets.pixellab`. The designer adds the key in the panel of the component type, in the field `Key of pixellab`. Give the task a time limit of some minutes, for example `timeLimit: 300`. The example of the topic `tasks` is a call of this endpoint. This topic gives no `ts` example of a call.

## The request

Send `POST https://api.pixellab.ai/v2/create-image-pixen` with the header `Authorization: Bearer <key>` and a JSON body. The key is the API token from the account settings at `https://pixellab.ai/account`.

The agent uses these keys:

- `description`: a string. It is required.
- `image_size`: an object with `width` and `height`. It is required. Each side is an integer from 16 to 768 and a multiple of 4. The area is at most 512 by 512. A side below 32 needs `width` equal to `height`.
- `no_background`: a boolean. The default is `false`. `true` gives a transparent background.
- `seed`: an integer or `null`.

PixelLab accepts more keys (`outline`, `detail`, `view`, `direction`, `background_removal_task`, and `enhance_prompt`). The agent does not send them. PixelLab refuses a key that it does not know.

A call takes from a few seconds to some minutes. Set a time limit of some minutes for the call.

```json
{
  "description": "a small red fox, side view",
  "image_size": { "width": 64, "height": 64 },
  "no_background": true
}
```

## The response

The status is 200. The body has `image`, and it can have `usage`. The `image.base64` text has one of two forms. It can be a `data:` URL that starts with `data:image/png;base64,`. It can be plain base64, and then the response has a `format` field. For a `data:` URL, take the text after `base64,`. For plain base64, take all of the text. Decode that text as base64 to get the PNG bytes. `image.base64.slice(image.base64.indexOf(',') + 1)` gives the correct text for both forms.

```json
{
  "usage": { "type": "usd", "usd": 0.00718 },
  "image": { "type": "base64", "base64": "data:image/png;base64,iVBORw0KGgo=" }
}
```

When the body has `usage`, its `type` is `usd` or `generations`. The response has no seed.

## Errors

| Status | Meaning                    |
| ------ | -------------------------- |
| 401    | The API token is not valid |
| 402    | Not enough credits         |
| 422    | The request is not valid   |
| 429    | Too many requests          |
| 529    | The rate limit is exceeded |

The 422 body of `create-image-pixen` is not verified. Other v2 endpoints give `detail` as a list of objects with `loc`, `msg`, and `type` (`HTTPValidationError`). Show `detail` as JSON text when it is not a string.

## Reference pictures and edits

Two endpoints of the Pro group take reference pictures and edit pictures. Each one answers with a background job. The stage `Generate` of the topic `image-pipeline` uses them.

### generate-image-v2

Send `POST https://api.pixellab.ai/v2/generate-image-v2` with the same header and a JSON body. PixelLab refuses a key that it does not know. The keys that the agent uses:

| Key                | Type    | Rule                                                                                                                              |
| ------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `description`      | string  | Required. From 1 to 2000 characters.                                                                                              |
| `image_size`       | object  | Required. `width` and `height`: integers from 16. The largest side depends on the ratio (512 for a square).                       |
| `no_background`    | boolean | The default is `true`. Send it in each request.                                                                                   |
| `seed`             | integer | From 0.                                                                                                                           |
| `reference_images` | list    | A list of at most 4 items. Each item has `image`, `size`, and `usage_description` (a string of at most 500 characters, optional). |

`image` is `{ "type": "base64", "base64": "<plain base64 of a PNG>", "format": "png" }`. `size` is `{ "width", "height" }` of the picture. PixelLab also takes `style_image`, `style_options`, and `target_palette`. The agent does not send them.

### edit-images-v2

Send `POST https://api.pixellab.ai/v2/edit-images-v2`. The keys that the agent uses:

| Key             | Type    | Rule                                                                                                      |
| --------------- | ------- | --------------------------------------------------------------------------------------------------------- |
| `method`        | string  | `edit_with_text` (the default) or `edit_with_reference`.                                                  |
| `edit_images`   | list    | Required. From 1 to 16 items. Each item has `image` (as above), `width`, and `height` (each at most 512). |
| `image_size`    | object  | Required. Each side is an integer from 32 to 512.                                                         |
| `description`   | string  | Required for `edit_with_text`. From 1 to 2000 characters.                                                 |
| `no_background` | boolean | The default is `false`.                                                                                   |
| `seed`          | integer | From 0.                                                                                                   |

`edit-images-v2` takes no `reference_images`. The method `edit_with_reference` takes one `reference_image` (`image`, `width`, `height`) and matches its style. PixelLab refuses a key that it does not know.

### The background job

The answer of each of the two endpoints is the status 202 with the keys `usage` (`null`), `background_job_id`, and `status` (`processing`). Read the job with `GET https://api.pixellab.ai/v2/background-jobs/<id>` and the same header, each 5 to 10 seconds. The `status` is `processing`, `completed`, or `failed`. A read of a job is not a new request and has no price.

A completed job has these keys: `usage`, `id`, `status`, `created_at`, and `last_response`. The pictures are in `last_response.images`: a list of `{ type, width, height, base64 }` with plain base64, no `data:` prefix, and no `format`. The `usage` of a job is at the top level of the answer, not in `last_response`. The job also holds `last_response.billing_usage` and `last_response.usage_cost_usd`.

- `usage.type` `usd`: `usage.usd` is the price in dollars.
- `usage.type` `generations`: the account pays with the generations of a subscription, `usage.generations` is a count, and the answer has no price in dollars at the top level.

One answer of `generate-image-v2` gives up to 64 pictures: 64 for a side up to 32 pixels, 16 for 51 to 64 pixels, 4 for 86 to 170 pixels, and 1 above 170 pixels. One answer of `edit-images-v2` gives one picture for each image of `edit_images` for a size above 128 pixels.

### The recorded answers

| Endpoint            | Date       | Request                                                                   | Answer of the request                                | Completed job                                                                                                    |
| ------------------- | ---------- | ------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `generate-image-v2` | 2026-12-15 | 32 by 32 pixels, `no_background` `true`, one reference of 32 by 32 pixels | 202: `usage` (`null`), `background_job_id`, `status` | 64 pictures of 32 by 32 pixels. `usage` is `generations` with `generations` 10. `usage_cost_usd` is about 0.082. |
| `edit-images-v2`    | 2026-12-15 | 32 by 32 pixels, `edit_with_text`, one image of 32 by 32 pixels           | 202: `usage` (`null`), `background_job_id`, `status` | 1 picture of 32 by 32 pixels. `usage` is `usd` with `usd` about 0.0801.                                          |

The keys of `last_response` of `generate-image-v2`: `seed`, `type`, `action`, `images`, `progress`, `billing_usage`, `generation_id`, `usage_cost_usd`, `billing_charged`, `style_reference`, `style_selection`, `style_reference_path`, `generation_started_at`, `original_image_n_colors`, and `quantized_image_n_colors`. The keys of `edit-images-v2`: the same with `generation_mode` and `quantized_images`, and with no `style_*` key. The type of `seed`, `progress`, `usage_cost_usd`, and each `*_n_colors` is number. `billing_charged` is boolean. The other keys are strings, lists, or objects.

## Price

One image of 64 by 64 pixels costs $0.00718. One image of 128 by 128 pixels costs $0.00793. These prices are estimates. The price with a transparent background is not verified.

The price of a request is a price for the request, not for a picture. The table gives the estimates of the page of the API, read on 2026-12-15.

| Endpoint           | Size             | Price of a request |
| ------------------ | ---------------- | ------------------ |
| create-image-pixen | 32 by 32         | $0.007             |
| create-image-pixen | 64 by 64         | $0.00718           |
| create-image-pixen | 128 by 128       | $0.00793           |
| create-image-pixen | 256 by 256       | $0.0089            |
| create-image-pixen | 512 by 512       | $0.0169            |
| generate-image-v2  | up to 256 by 256 | $0.08              |
| generate-image-v2  | up to 341 by 341 | $0.115             |
| generate-image-v2  | up to 512 by 512 | $0.15              |
| edit-images-v2     | up to 256 by 256 | $0.08              |
| edit-images-v2     | up to 341 by 341 | $0.115             |
| edit-images-v2     | up to 512 by 512 | $0.15              |

The two real requests of "The recorded answers" cost about $0.082 and $0.0801 (`usage_cost_usd`).

## Decisions

- Size: a request asks for `64` by `64` pixels by default. Each side is from `32` to `400` pixels and a multiple of 4, but a request of the section "Small sprites" is a square of 16, 20, 24, or 28 pixels. The range is inside the limits of PixelLab. A slot with a side below 32 pixels follows the section "Small sprites".
- Size of a result: the size of a result comes from its PNG. No field holds the size. A renderer draws the PNG at that size times the `scale` of a use.
- Sprite: a request for a sprite sets `no_background` to `true`. PixelLab then gives a transparent background. No filter is needed. The test of #976 got 4 of 4 results with a transparent background: 32 by 32 pixels, each pixel fully opaque or fully transparent, and no pixel in between.
- Area: a transparent image has an area of at most `65,536` pixels (256 by 256). PixelLab refuses a larger one.
- Background image: a request for a floor or a sky leaves `no_background` out. Each side can be up to 400.

## Small sprites

A slot is small when a side is below 32 pixels.

The lower limit of the service is 16 pixels, and only for a square image. A request of 4 by 16 pixels gets a 422. The limit of 32 pixels is a choice of Wishem. It is the lower limit of a normal sprite, not a limit of the service.

Do not crop or stretch a larger image to the slot. A crop cuts the subject. A stretch breaks the pixels.

### A narrow slot

A narrow slot is a slot that is not a square of 16, 20, 24, or 28 pixels. Examples are 4 by 16 and 8 by 16.

1. Request a square image. Its side is the larger side of the slot, rounded up to a multiple of 4, and at least 16. Set `no_background` to `true`.
2. Write the description of a thin subject in the middle, with empty space on each side.
3. Add the step `Fit` of the topic `image-filters`, "A fit step". It trims the empty margin, puts the subject in the middle of the slot, and drops an image whose subject is larger than the slot.

`Fit` removes only transparent pixels. It never crops or scales the subject.

### A small square slot

A small square slot is a square of 16, 20, 24, or 28 pixels. Request exactly that size, with `no_background` set to `true`. Use the PNG as it is. Do not scale it. Check the size of the PNG, and drop a result of a different size.

### The outline

PixelLab outline is a key that the agent does not send. An outline step of the designer adds one pixel on each side, so it takes 2 columns of the width.

- Do not run an outline step on a slot that is narrower than 8 pixels, unless the designer asks for it.
- When the designer wants an outline and the slot is 8 pixels wide or more, draw the outline with the option `outline` of the step `Fit`. `Fit` colors only transparent pixels next to a visible pixel. It changes no visible pixel, so the inner colors stay. `Fit` counts the 2 columns of the outline, and drops an image that does not fit with its outline.

## Facts

| Fact                                                                                                                                                                                    | Source                                        | Checked      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------ |
| The base URL is `https://api.pixellab.ai/v2`. `POST /create-image-pixen` gives the image (status 200), not a job                                                                        | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The authentication is HTTP bearer: `Authorization: Bearer <API token>`. The token is in the account settings                                                                            | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The required keys are `description` and `image_size`. No other key is accepted (`additionalProperties: false`)                                                                          | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| `image_size`: integers from 16 to 768, multiples of 4, area at most 512 by 512, `width` equal to `height` below 32                                                                      | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| `no_background` (default `false`) gives a transparent background up to 65,536 pixels of area. A larger canvas is refused                                                                | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The other keys are `outline`, `detail`, `view`, `direction`, `background_removal_task`, `seed`, and `enhance_prompt`. There is no `text_guidance_scale`                                 | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The OpenAPI document gives the response as `image` (`type` `base64`, a `data:image/png;base64,` URL), `usage`, `enhanced_prompt`, and `enhance_usage`                                   | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| One response of `create-image-pixen` gave `image.base64` as plain base64, with a `format` field (one call)                                                                              | https://api.pixellab.ai/v2/create-image-pixen | 2026-12-13   |
| The statuses are 401, 402, 422, 429, and 529                                                                                                                                            | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| A generation takes from a few seconds to a few minutes                                                                                                                                  | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The 422 body of other v2 endpoints is `HTTPValidationError`: `detail` is a list of objects with `loc`, `msg`, and `type`                                                                | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The 422 body of `create-image-pixen`                                                                                                                                                    | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The price of one image: 64 by 64 pixels $0.00718, 128 by 128 pixels $0.00793 (estimates)                                                                                                | https://www.pixellab.ai/pixellab-api          | 2026-12-05   |
| The price with a transparent background (the page lists no row)                                                                                                                         | https://www.pixellab.ai/pixellab-api          | not verified |
| The first endpoint of each section of the docs is the default. The section Images lists `generate-image-v2`, `create-image-pixen`, and `create-image-pixflux` in that order             | https://www.pixellab.ai/llms.txt              | 2026-12-05   |
| `generate-image-v2` gives a job, not the image                                                                                                                                          | https://api.pixellab.ai/v2/generate-image-v2  | 2026-12-15   |
| The lowest price row of `generate-image-v2` is up to 256 by 256 pixels, $0.08                                                                                                           | https://www.pixellab.ai/pixellab-api          | 2026-12-05   |
| The JSON form of the 401 body                                                                                                                                                           | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The PNG of a result has exactly the size of `image_size`                                                                                                                                | https://api.pixellab.ai/v2/openapi.json       | not verified |
| A transparent request of `create-image-pixen` can come back with no transparent pixel                                                                                                   | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The limits of 429 and 529 (requests in each minute, jobs at the same time)                                                                                                              | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The plan of PixelLab for the API, and the price of the plans                                                                                                                            | https://www.pixellab.ai/pixellab-api          | not verified |
| The method of "Small sprites" gives an acceptable image in a run of the service (only the step `Fit` is tested, with no service)                                                        | https://api.pixellab.ai/v2/openapi.json       | not verified |
| A request of 16 by 16 pixels gives a PNG of exactly 16 by 16 pixels                                                                                                                     | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The request of `generate-image-v2` has `reference_images` (at most 4 items with `image`, `size`, and `usage_description`), and no other key than those of the OpenAPI document          | https://api.pixellab.ai/v2/openapi.json       | 2026-12-15   |
| The request of `edit-images-v2` has `method`, `edit_images`, `image_size`, `description`, `reference_image`, `seed`, and `no_background`, and has no `reference_images`                 | https://api.pixellab.ai/v2/openapi.json       | 2026-12-15   |
| A real answer of `generate-image-v2` (32 by 32 pixels, one reference): 202 with `usage`, `background_job_id`, and `status`                                                              | https://api.pixellab.ai/v2/generate-image-v2  | 2026-12-15   |
| A real answer of `edit-images-v2` (32 by 32 pixels, `edit_with_text`): 202 with `usage`, `background_job_id`, and `status`                                                              | https://api.pixellab.ai/v2/edit-images-v2     | 2026-12-15   |
| The completed job of `generate-image-v2` holds `usage` at the top level and the pictures in `last_response.images` as plain base64 with no `format`. The `usage.type` was `generations` | https://api.pixellab.ai/v2/generate-image-v2  | 2026-12-15   |
| The completed job of `generate-image-v2` at 32 by 32 pixels held 64 pictures for one request                                                                                            | https://api.pixellab.ai/v2/generate-image-v2  | 2026-12-15   |
| The completed job of `edit-images-v2` held one picture, and its `usage.type` was `usd`                                                                                                  | https://api.pixellab.ai/v2/edit-images-v2     | 2026-12-15   |
| The price of `generate-image-v2` and of `edit-images-v2` for each size, and of `create-image-pixen` for 32 to 512 pixels                                                                | https://www.pixellab.ai/pixellab-api          | 2026-12-15   |
