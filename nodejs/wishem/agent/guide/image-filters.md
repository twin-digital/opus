# Image filters

An image filter is one step of a chain of images. A step is a **repair**, a **measure**, or a **select**. A repair step and a measure step use `eachImage` of the context of a task to work on each image of a list, with a cache.

## A step

A step is a component type of the workbench with a task on `changed`. See the topic `tasks` for a task. The component type has these fields:

- `images` (`image-list`): the input of the step.
- The option fields: the settings of the step, for example a number or a string.
- `target` (`component`): the component that gets the output of the step. It has a requirement: the name and the type of the field that the step writes.

A step has one of these forms:

- A **repair** step changes images. It pushes the new list.
- A **measure** step gives notes to each image, and can drop an image. It pushes the new list.
- A **select** step takes one image of the list. It pushes that image.

Write each step from the wish of the designer. The platform does not define "the best" image. Take the rule of a step from the wish, and state each rule that you assume.

## The items

An item of an `image-list` value is `{ image, candidate?, notes }`:

- `image`: the content hash of the image.
- `candidate`: the ID of the asset that the item comes from. It is optional.
- `notes`: values by name. A value is a string, a finite number, or a boolean. The name of a note is not empty.

The note `dropped` is reserved. Its value is the reason that the step dropped the item. A dropped item stays in the list, so each later panel shows the image and its reason.

A step keeps `candidate` of each item. `eachImage` does this for you.

## The push chain

Each step pushes into the next step with a write through `target`:

1. The generator of image generation, the component whose task gets images from an image service, pushes its images into `images` of the first step. See the topics `pixellab` and `tasks`. See the topic `generators`.
2. Each repair step and measure step pushes its list through `target` into `images` of the next step. The requirement of `target` is `images` of the type `image-list`.
3. A select step pushes one image into a `bytes` field. The requirement of its `target` is `bytes` of the type `bytes` that accepts `image/*`.

A list cannot go into a field of one image. Put a select step between them.

A write replaces the whole list of the target. To add images, the generator keeps its list in its own field `images`, adds the new items to it, and writes that list. It does not read the list of the next step with `ref`. See the topic `generators`, "The batch and the list".

### The runs of a chain

- A write through a reference in a task result sends `changed` to its target, so the next step runs.
- A change of an option field sends `changed` to its step. The step runs again on its images, and each step after it that gets a new list also runs. The generator is not called.
- An equal list gives no write. The steps after it do not run.

### A cycle of targets

A cycle of targets gives a warning of the validation. A write that enters its own path fails the task with `The write through the reference "target" enters a cycle: <cycle>.`

## eachImage

Only the context of a task has `eachImage`:

```text
eachImage(items, fn, options?)
```

- `items`: the list of an `image-list` prop. `undefined` is the same as `[]`.
- `fn(image)`: gets only the bytes of one item. It can be `async`.
- `options.mediaType`: the media type of each new image. The default is `image/png`.

`fn` gives an object with these optional members:

- `image`: the bytes of a new image, a `Uint8Array`. The item gets the hash of these bytes.
- `notes`: notes to add. A note replaces the input note of the same name.
- `drop`: the reason to drop the item. The item keeps its image and gets the note `dropped` with the reason.

`{}` keeps the item as it is. Do not give both `image` and `drop`.

The result is a new list in the order of `items`. `eachImage` works on one item at a time, in order. An input item with the note `dropped` goes into the result with no change and no call of `fn`.

### The errors

`eachImage` rejects, and the task fails with the text:

- `The function of eachImage gave a value that is not an object.`
- `The image of a result of eachImage is not a Uint8Array.`
- `The drop of a result of eachImage is not a text.` (`drop` is a string of at least one character.)
- `A result of eachImage gives image or drop, not both.`
- `The note "dropped" is reserved. Give drop to drop an image.`
- `The note "<name>" of a result of eachImage is not a string, a number, or a boolean.`
- `The bytes of the image <hash> are not in the store.`
- `The task was stopped.` (The signal of the task aborted before the next item.)

An error that `fn` throws, or a rejection of `bytes.put`, also rejects `eachImage`. The cache does not keep the failed item.

### The cache

A task process keeps the results of `fn` in a cache. The key of a result holds these parts:

- The name of the script, and the digest of its file, its sidecar, and the helper files of its folder.
- The event of the task.
- The position of the `eachImage` call in the run.
- The media type.
- The hash of the input image.
- The name and the value of each prop that is not an `image-list` field or a `component` field. These props are the option fields.

For an item in the cache, `eachImage` does not get the image, does not call `fn`, and does not decode the image.

The cache lives only as long as its task process. It is empty after a restart of the workbench and after the task process ends. A new version of a package needs a restart. The cache holds at most 4096 results and 64 MiB of images, and removes the least recently used first. A product build has no cache.

A rewind and a replay run no task. A replay uses the recorded task results and not the cache.

### The rule for fn

The result of `fn` must depend only on the image and the option fields. `fn` must not read `ref`, the event values, a secret, the clock, or `Math.random`. The cache cannot see such a value, so a change of the value does not change the result.

This rule is stricter than the rule of the topic `tasks`. A task can read the clock and use `Math.random`, because the record holds its result. `fn` cannot, because a hit gives the stored result again.

### The line of a run

The workbench prints this line when a run that called `eachImage` succeeds:

```text
wishem: the task <event> of <component> ended (eachImage: <run> run, <cached> from the cache)
```

`<run>` is the number of calls of `fn`. `<cached>` is the number of items from the cache. The model does not hold these counts.

## The background

A sprite from PixelLab has a transparent background when the request sets `no_background` to `true`. See the topic `pixellab`. In the test of #976, 4 of 4 results had only pixels that are fully opaque or fully transparent. A step that removes a background is not necessary.

Do not add a step for the background unless the designer asks for it. A step that cleans the alpha (each pixel fully opaque or fully transparent) changes no pixel of such an image. It is a safe first step for an image from a different source.

## PNG files

The platform has no image API. A step reads and writes PNG files with the package `fast-png`. Add it with `addPackage`: `name` `fast-png`, `range` `^8.0.0`, and `side` `workbench`. See the topic `packages`.

- `decode(bytes)` gives `width`, `height`, `channels`, `depth`, and `data`.
- `encode({ width, height, data, channels, depth })` gives the bytes of a PNG file.

Check `channels === 4 && depth === 8` before you read pixels. Then `data` holds 4 bytes for each pixel: red, green, blue, and alpha. A script has no `Buffer`.

## A repair step

`Snap` changes each visible pixel to the nearest color of a palette. It notes the number of changed pixels as `snapped`. An image that is not RGBA with 8 bits gives `{}`: it passes unchanged, with no note and no drop. The fields of its component type are:

- `images` (`image-list`).
- `palette` (`string`): colors `#rrggbb`, split by spaces or commas.
- `target` (`component`): it requires `images` of the type `image-list`.

```ts
// fixture package
import { task } from '@thrashplay/wishem-scripts'
import type { ImageListItem, Script } from '@thrashplay/wishem-scripts'
import { decode, encode } from 'fast-png'

interface Props {
  readonly images: readonly ImageListItem[] | undefined
  readonly palette: string | undefined
  readonly target: string | undefined
}

interface Refs {
  readonly target: { readonly images: readonly ImageListItem[] | undefined }
}

const colorsOf = (palette: string): number[][] =>
  palette
    .split(/[\s,]+/)
    .filter((color) => /^#[0-9a-f]{6}$/i.test(color))
    .map((color) => [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16)))

const distance = (color: number[], pixel: Uint8Array): number =>
  color.reduce((sum, value, channel) => sum + (value - pixel[channel]) ** 2, 0)

const snap = (bytes: Uint8Array, colors: number[][]) => {
  const { width, height, data, channels, depth } = decode(bytes)
  if (channels !== 4 || depth !== 8 || colors.length === 0) {
    return {}
  }
  const pixels = new Uint8Array(data)
  let snapped = 0
  for (let at = 0; at < pixels.length; at += 4) {
    const pixel = pixels.subarray(at, at + 4)
    if (pixel[3] === 0) {
      continue
    }
    // The first color wins a tie.
    const nearest = colors.reduce((best, color) => (distance(color, pixel) < distance(best, pixel) ? color : best))
    if (distance(nearest, pixel) > 0) {
      pixel.set(nearest)
      snapped += 1
    }
  }
  if (snapped === 0) {
    return { notes: { snapped } }
  }
  return { image: encode({ width, height, data: pixels, channels, depth }), notes: { snapped } }
}

export default {
  changed: task(async ({ images, palette }, { eachImage }) => {
    const colors = colorsOf(palette ?? '')
    const repaired = await eachImage(images, (image) => snap(image, colors))
    return { through: { target: { images: repaired } } }
  }),
} satisfies Script<Props, never, Refs>
```

## A measure step

`Fill` measures the share of the visible pixels of each image as the note `fill`, in percent. It drops an image whose share is too low. An image that is not RGBA with 8 bits gives `{}`: it passes unchanged, with no note and no drop. The fields of its component type are:

- `images` (`image-list`).
- `minFill` (`number`): a share from 0 to 1. The default of the script is 0.6.
- `target` (`component`): it requires `images` of the type `image-list`.

```ts
// fixture package
import { task } from '@thrashplay/wishem-scripts'
import type { ImageListItem, Script } from '@thrashplay/wishem-scripts'
import { decode } from 'fast-png'

interface Props {
  readonly images: readonly ImageListItem[] | undefined
  readonly minFill: number | undefined
  readonly target: string | undefined
}

interface Refs {
  readonly target: { readonly images: readonly ImageListItem[] | undefined }
}

const measure = (bytes: Uint8Array, minimum: number) => {
  const { width, height, data, channels, depth } = decode(bytes)
  if (channels !== 4 || depth !== 8) {
    return {}
  }
  let visible = 0
  for (let alpha = 3; alpha < data.length; alpha += 4) {
    if (data[alpha] > 0) {
      visible += 1
    }
  }
  const fill = Math.round((100 * visible) / (width * height))
  if (fill < minimum) {
    return { drop: `fill ${String(fill)} % is below ${String(minimum)} %`, notes: { fill } }
  }
  return { notes: { fill } }
}

export default {
  changed: task(async ({ images, minFill }, { eachImage }) => {
    const minimum = Math.round(100 * (minFill ?? 0.6))
    const measured = await eachImage(images, (image) => measure(image, minimum))
    return { through: { target: { images: measured } } }
  }),
} satisfies Script<Props, never, Refs>
```

## A select step

`Best` takes the image with the fewest changed pixels of `Snap`. The fields of its component type are:

- `images` (`image-list`).
- `target` (`component`): it requires `bytes` of the type `bytes` that accepts `image/*`.

A select step looks only at the items with no note `dropped`. When it has no such item, also for `[]` or no value, it throws `No image to select: the list has no image that is not dropped.` The task is then `failed` with that text. The step pushes nothing. The target keeps its last image.

Show the status of the task in a view of the step: give `wishem.task` to `TaskStatus`. See the topic `tasks`, "The status in a view".

```ts
// fixture package
import { task } from '@thrashplay/wishem-scripts'
import type { ImageListItem, Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly images: readonly ImageListItem[] | undefined
  readonly target: string | undefined
}

interface Refs {
  readonly target: { readonly bytes: string | undefined }
}

// An item with no number note `snapped` counts as the largest.
const snappedOf = ({ notes }: ImageListItem): number =>
  typeof notes.snapped === 'number' ? notes.snapped : Number.POSITIVE_INFINITY

export default {
  changed: task(async ({ images }) => {
    const kept = (images ?? []).filter((item) => !('dropped' in item.notes))
    if (kept.length === 0) {
      throw new Error('No image to select: the list has no image that is not dropped.')
    }
    // The first item wins a tie.
    const best = kept.reduce((found, item) => (snappedOf(item) < snappedOf(found) ? item : found))
    return { through: { target: { bytes: best.image } } }
  }),
} satisfies Script<Props, never, Refs>
```

## A fit step

`Fit` puts the visible part of each image into a slot. It trims the empty margin, puts the subject in the middle of the slot, and can draw an outline. It never crops or scales the subject. It drops an image with no visible pixel, and an image whose subject (with its outline) is larger than the slot. It notes the size as `boxWidth` and `boxHeight`. An image that is not RGBA with 8 bits gives `{}`. See the topic `pixellab`, "Small sprites". The fields of its component type are:

- `images` (`image-list`).
- `width` (`number`) and `height` (`number`): the size of the slot in pixels.
- `outline` (`string`): a color `#rrggbb`, or empty for no outline. The outline is one pixel on each transparent pixel next to a visible pixel. It changes no visible pixel.
- `target` (`component`): it requires `images` of the type `image-list`.

```ts
// fixture package
import { task } from '@thrashplay/wishem-scripts'
import type { ImageListItem, Script } from '@thrashplay/wishem-scripts'
import { decode, encode } from 'fast-png'

interface Props {
  readonly images: readonly ImageListItem[] | undefined
  readonly width: number | undefined
  readonly height: number | undefined
  readonly outline: string | undefined
  readonly target: string | undefined
}

interface Refs {
  readonly target: { readonly images: readonly ImageListItem[] | undefined }
}

const fit = (bytes: Uint8Array, width: number, height: number, outline: string) => {
  const source = decode(bytes)
  if (source.channels !== 4 || source.depth !== 8) {
    return {}
  }
  let left = source.width
  let top = source.height
  let right = -1
  let bottom = -1
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      if (source.data[(y * source.width + x) * 4 + 3] > 0) {
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
  }
  if (right < 0) {
    return { drop: 'the image has no visible pixel' }
  }
  const ring = /^#[0-9a-f]{6}$/i.test(outline) ? 1 : 0
  const boxWidth = right - left + 1 + 2 * ring
  const boxHeight = bottom - top + 1 + 2 * ring
  const notes = { boxWidth, boxHeight }
  if (boxWidth > width || boxHeight > height) {
    const reason = `the subject is ${String(boxWidth)} by ${String(boxHeight)}, more than the slot of ${String(width)} by ${String(height)}`
    return { drop: reason, notes }
  }
  const pixels = new Uint8Array(width * height * 4)
  const shiftX = Math.floor((width - boxWidth) / 2) + ring - left
  const shiftY = Math.floor((height - boxHeight) / 2) + ring - top
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const at = (y * source.width + x) * 4
      pixels.set(source.data.subarray(at, at + 4), ((y + shiftY) * width + x + shiftX) * 4)
    }
  }
  if (ring > 0) {
    const color = [1, 3, 5].map((start) => Number.parseInt(outline.slice(start, start + 2), 16))
    const visible = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < width && y < height && pixels[(y * width + x) * 4 + 3] > 0
    const edge: number[] = []
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const next = visible(x - 1, y) || visible(x + 1, y) || visible(x, y - 1) || visible(x, y + 1)
        if (!visible(x, y) && next) {
          edge.push((y * width + x) * 4)
        }
      }
    }
    for (const at of edge) {
      pixels.set([...color, 255], at)
    }
  }
  return { image: encode({ width, height, data: pixels, channels: 4, depth: 8 }), notes }
}

export default {
  changed: task(async ({ images, width, height, outline }, { eachImage }) => {
    if (width === undefined || height === undefined) {
      throw new Error('Fit needs the width and the height of the slot.')
    }
    const fitted = await eachImage(images, (image) => fit(image, width, height, outline ?? ''))
    return { through: { target: { images: fitted } } }
  }),
} satisfies Script<Props, never, Refs>
```
