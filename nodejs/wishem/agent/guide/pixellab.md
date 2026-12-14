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

## Price

One image of 64 by 64 pixels costs $0.00718. One image of 128 by 128 pixels costs $0.00793. These prices are estimates. The price with a transparent background is not verified.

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

| Fact                                                                                                                                                                        | Source                                        | Checked      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------ |
| The base URL is `https://api.pixellab.ai/v2`. `POST /create-image-pixen` gives the image (status 200), not a job                                                            | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The authentication is HTTP bearer: `Authorization: Bearer <API token>`. The token is in the account settings                                                                | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The required keys are `description` and `image_size`. No other key is accepted (`additionalProperties: false`)                                                              | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| `image_size`: integers from 16 to 768, multiples of 4, area at most 512 by 512, `width` equal to `height` below 32                                                          | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| `no_background` (default `false`) gives a transparent background up to 65,536 pixels of area. A larger canvas is refused                                                    | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The other keys are `outline`, `detail`, `view`, `direction`, `background_removal_task`, `seed`, and `enhance_prompt`. There is no `text_guidance_scale`                     | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The OpenAPI document gives the response as `image` (`type` `base64`, a `data:image/png;base64,` URL), `usage`, `enhanced_prompt`, and `enhance_usage`                       | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| One response of `create-image-pixen` gave `image.base64` as plain base64, with a `format` field (one call)                                                                  | https://api.pixellab.ai/v2/create-image-pixen | 2026-12-13   |
| The statuses are 401, 402, 422, 429, and 529                                                                                                                                | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| A generation takes from a few seconds to a few minutes                                                                                                                      | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The 422 body of other v2 endpoints is `HTTPValidationError`: `detail` is a list of objects with `loc`, `msg`, and `type`                                                    | https://api.pixellab.ai/v2/openapi.json       | 2026-12-05   |
| The 422 body of `create-image-pixen`                                                                                                                                        | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The price of one image: 64 by 64 pixels $0.00718, 128 by 128 pixels $0.00793 (estimates)                                                                                    | https://www.pixellab.ai/pixellab-api          | 2026-12-05   |
| The price with a transparent background (the page lists no row)                                                                                                             | https://www.pixellab.ai/pixellab-api          | not verified |
| The first endpoint of each section of the docs is the default. The section Images lists `generate-image-v2`, `create-image-pixen`, and `create-image-pixflux` in that order | https://www.pixellab.ai/llms.txt              | 2026-12-05   |
| `generate-image-v2` gives a job, not the image                                                                                                                              | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The lowest price row of `generate-image-v2` is up to 256 by 256 pixels, $0.08                                                                                               | https://www.pixellab.ai/pixellab-api          | 2026-12-05   |
| The JSON form of the 401 body                                                                                                                                               | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The PNG of a result has exactly the size of `image_size`                                                                                                                    | https://api.pixellab.ai/v2/openapi.json       | not verified |
| A transparent request of `create-image-pixen` can come back with no transparent pixel                                                                                       | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The limits of 429 and 529 (requests in each minute, jobs at the same time)                                                                                                  | https://api.pixellab.ai/v2/openapi.json       | not verified |
| The plan of PixelLab for the API, and the price of the plans                                                                                                                | https://www.pixellab.ai/pixellab-api          | not verified |
| The method of "Small sprites" gives an acceptable image in a run of the service (only the step `Fit` is tested, with no service)                                            | https://api.pixellab.ai/v2/openapi.json       | not verified |
| A request of 16 by 16 pixels gives a PNG of exactly 16 by 16 pixels                                                                                                         | https://api.pixellab.ai/v2/openapi.json       | not verified |
