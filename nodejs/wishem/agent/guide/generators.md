# Generators

A generator is a component of the workbench that asks an outside service for images and pushes them into the next step. This topic gives the pattern, the types, the tool calls, the scripts, and the view of a complete image generator and its select step.

## The pattern

A generator is one component of an asset or an entity of the workbench. It holds the prompt, the settings, and the results. For the API of the service, see the topic `pixellab`. For `newAssets`, `through`, and out of date, see the topic `tasks`.

When an image is made:

- Only the task `generate` calls the service. The script declares the secret `pixellab`.
- A rewind and a replay never call it.
- A change of the prompt or of a setting makes the generator out of date (`outOfDate` of the task). The product shows nothing of this.
- The generator stores a seed when the service gives one.
- The generator stores the price of each candidate and of the batch when the service gives one.

Batch:

- One **Generate** makes a batch of images.
- Each image of a batch is one request and one candidate.
- Each candidate is a workbench asset with an image component and a Generation component. The task adds it with `newAssets`.
- The `Generation` component holds the prompt, the settings, the service, the time, the seed, and the price.
- The image component of a candidate holds the raw image of the service. A repair step never replaces it. See "The raw image".

Push:

- The field `target` is a `component` field. It points at the component of the next step.
- The generator pushes a list of items into `images` of `target` with `through`. An item holds the hash, the candidate, and the notes.
- A select step takes one image of the list and pushes it into an asset of the product. It adds that asset with `product: true` when it has none.
- The rule of the push of one image: The push writes the bytes and each other field of the image component of the result that the target component also has, with the same name and type. A shared field that the image component does not give is cleared.
- An item of a list holds only the hash, so the push of a list writes only the items. A select step reads the image component of the candidate of its item, and pushes the other fields.
- The product does not refer to the generator.

History:

- Each candidate is kept.
- The field `outputs` lists the candidates in the order of generation. The field `picked` names the last new candidate.
- The field `images` holds one item for each candidate, in the order of generation.
- The bytes have no provenance. The write of the hash into the image component of a candidate, next to its Generation component, is the provenance.

## The batch and the list

The field `batch` is the batch size. The field `list` is the list setting.

- The batch size is an integer from 1 to 8. The default is 1.
- The list setting is `this batch` or `all`. The default is `all`.
- `all` gives an item for each candidate in `outputs`, in the order of generation.
- `this batch` gives the items of the last **Generate**.

The list setting selects the list that the generator pushes. The field `images` of the generator holds the list of `all` with each setting.

This generator keeps its list in its own field `images`, and it writes that list. It does not read the list of the next step with `ref`.

Before the first request, the task fails for a value that is not valid, with `The batch size is not an integer from 1 to 8.` or `The list setting is not "this batch" or "all".` One error of a request ends the task with no writes, also for the images that came before it.

A list cannot go into the image of a product asset, so a select step is necessary. See "The select step".

## The raw image

- The generator writes the raw image of the service into the image component of its candidate. It pushes the hash of that image as `image` of its items.
- A repair step reads the `image` of its items, so it reads the raw image. It pushes a new image into its own list and writes nothing into a candidate.
- A change of a repair step runs the step again on the raw images. The service gets no request, and no image costs money.
- A step never replaces the raw image of a candidate with a repaired image.

## The progress and the price

- A batch takes 75 to 150 seconds. The task calls `progress` before each request with the count and the time, for example `Image 2 of 4, 37 s`. The view shows it with `TaskStatus`.
- The price of an image is `usage.usd` of the response, when `usage.type` is `usd`. The `Generation` component of a candidate holds it in `price`.
- The field `price` of the generator holds the price of the last batch: the sum of the prices of its candidates. It has no value when the service gave no price.

## The types

| Type         | Model     | Fields                                                                                                                                                                                                                                                                                         |
| ------------ | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Image`      | product   | `bytes` (`bytes`, accepts `image/*`); `prompt` (`string`)                                                                                                                                                                                                                                      |
| `Image`      | workbench | `bytes` (`bytes`, accepts `image/png`); `prompt` (`string`)                                                                                                                                                                                                                                    |
| `Generation` | workbench | `prompt`, `settings`, `service`, `time` (`string`); `seed`, `price` (`number`)                                                                                                                                                                                                                 |
| `Latest`     | workbench | `images` (`image-list`); `target` (`component`, requires `bytes` of the type `bytes` that accepts `image/*`, and `prompt` of the type `string`); `selected` (`string`)                                                                                                                         |
| `Generator`  | workbench | `prompt`, `service`, `list` (`string`); `width`, `height`, `batch` (`number`); `transparent` (`boolean`); `target` (`component`, requires `images` of the type `image-list`); `outputs` (`asset-list`, requires `Generation`); `picked` (`asset`); `images` (`image-list`); `price` (`number`) |

- `settings` is the JSON text of the request keys other than `description`, for example `{"image_size":{"width":64,"height":64},"no_background":true}`. It holds exactly what the service got.
- `time` is the time of the result in the ISO 8601 form.
- The default size is 64 by 64, and `transparent` is `true` by default. See the topic `pixellab`.

## The calls

These calls build the example generator and its select step. A text such as `<componentType of call 3>` is a value that you read from the result of a call, as in the topic `assets`. Replace each such text with the real value. Replace the three code texts with the blocks of the sections that they name.

- Call `query` first. Skip call 1 only when the product has an image type with a field `bytes` of the type `bytes` that accepts `image/*` and a field `prompt` of the type `string`. Skip call 2 only when the workbench has an image type with a field `bytes` of the type `bytes` that accepts `image/png` and a field `prompt` of the type `string`. Use the IDs of that type and of its fields `bytes` and `prompt` in each place that names the skipped call.
- The address in call 10 is the address of a fake image service for a test. For a real generator, replace it with the address of the service. The topic `pixellab` gives the address of PixelLab.

```json
[
  {
    "tool": "addComponentType",
    "arguments": {
      "target": "product",
      "label": "Image",
      "fields": [
        { "label": "bytes", "type": "bytes", "accept": ["image/*"] },
        { "label": "prompt", "type": "string" }
      ]
    }
  },
  {
    "tool": "addComponentType",
    "arguments": {
      "target": "workbench",
      "label": "Image",
      "fields": [
        { "label": "bytes", "type": "bytes", "accept": ["image/png"] },
        { "label": "prompt", "type": "string" }
      ]
    }
  },
  {
    "tool": "addComponentType",
    "arguments": {
      "target": "workbench",
      "label": "Generation",
      "fields": [
        { "label": "prompt", "type": "string" },
        { "label": "settings", "type": "string" },
        { "label": "service", "type": "string" },
        { "label": "time", "type": "string" },
        { "label": "seed", "type": "number" },
        { "label": "price", "type": "number" }
      ]
    }
  },
  {
    "tool": "addComponentType",
    "arguments": {
      "target": "workbench",
      "label": "Latest",
      "fields": [
        { "label": "images", "type": "image-list" },
        {
          "label": "target",
          "type": "component",
          "requires": [
            { "name": "bytes", "type": "bytes", "accept": "image/*" },
            { "name": "prompt", "type": "string" }
          ]
        },
        { "label": "selected", "type": "string" }
      ]
    }
  },
  {
    "tool": "addComponentType",
    "arguments": {
      "target": "workbench",
      "label": "Generator",
      "fields": [
        { "label": "prompt", "type": "string" },
        { "label": "service", "type": "string" },
        { "label": "width", "type": "number" },
        { "label": "height", "type": "number" },
        { "label": "transparent", "type": "boolean" },
        { "label": "batch", "type": "number" },
        { "label": "list", "type": "string" },
        { "label": "target", "type": "component", "requires": [{ "name": "images", "type": "image-list" }] },
        { "label": "outputs", "type": "asset-list", "requires": "<componentType of call 3>" },
        { "label": "picked", "type": "asset" },
        { "label": "images", "type": "image-list" },
        { "label": "price", "type": "number" }
      ]
    }
  },
  {
    "tool": "writeScript",
    "arguments": {
      "target": "workbench",
      "name": "Generator",
      "code": "<the ts block of the section: The script>",
      "sidecar": { "componentType": "<componentType of call 5>", "secrets": ["pixellab"] },
      "wish": "The generator asks the image service for a batch of images of its prompt, keeps each raw image and its price as a candidate, shows the count and the time of the batch, and pushes the list of its list setting into the next step."
    }
  },
  {
    "tool": "writeView",
    "arguments": {
      "target": "workbench",
      "name": "Generator",
      "code": "<the tsx block of the section: The view>",
      "sidecar": { "componentType": "<componentType of call 5>" }
    }
  },
  {
    "tool": "writeScript",
    "arguments": {
      "target": "workbench",
      "name": "Latest",
      "code": "<the ts block of the section: The select step>",
      "sidecar": { "componentType": "<componentType of call 4>" },
      "wish": "The select step pushes the candidate of its selected ID, or the latest image when it has no ID, with its prompt, into the image of the product."
    }
  },
  {
    "tool": "addEntity",
    "arguments": {
      "target": "workbench",
      "components": [{ "type": "<componentType of call 4>", "fields": {} }]
    }
  },
  {
    "tool": "addEntity",
    "arguments": {
      "target": "workbench",
      "components": [
        {
          "type": "<componentType of call 5>",
          "fields": {
            "<fields.0 of call 5>": "a small red fox",
            "<fields.1 of call 5>": "http://127.0.0.1:5383/v2/create-image-pixen",
            "<fields.2 of call 5>": 64,
            "<fields.3 of call 5>": 64,
            "<fields.4 of call 5>": true,
            "<fields.5 of call 5>": 4,
            "<fields.6 of call 5>": "all",
            "<fields.7 of call 5>": "<components.0 of call 9>"
          }
        }
      ]
    }
  },
  {
    "tool": "writeView",
    "arguments": {
      "target": "workbench",
      "name": "Latest",
      "code": "<the tsx block of the section: The view of the select step>",
      "sidecar": { "componentType": "<componentType of call 4>" }
    }
  }
]
```

## The script

Each constant has a comment that names the call that gives its ID. Use the IDs of your project.

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { Script, TaskFetch } from '@thrashplay/wishem-scripts'

const IMAGE = 'ct_00000000-0000-4000-8000-000000000002' // componentType of call 2
const IMAGE_BYTES = 'fld_00000000-0000-4000-8000-000000000021' // fields.0 of call 2
const IMAGE_PROMPT = 'fld_00000000-0000-4000-8000-000000000022' // fields.1 of call 2
const GENERATION = 'ct_00000000-0000-4000-8000-000000000003' // componentType of call 3
const PROMPT = 'fld_00000000-0000-4000-8000-000000000031' // fields.0 of call 3
const SETTINGS = 'fld_00000000-0000-4000-8000-000000000032' // fields.1 of call 3
const SERVICE = 'fld_00000000-0000-4000-8000-000000000033' // fields.2 of call 3
const TIME = 'fld_00000000-0000-4000-8000-000000000034' // fields.3 of call 3
const SEED = 'fld_00000000-0000-4000-8000-000000000035' // fields.4 of call 3
const PRICE = 'fld_00000000-0000-4000-8000-000000000036' // fields.5 of call 3

interface Props {
  readonly prompt: string | undefined
  readonly service: string | undefined
  readonly width: number | undefined
  readonly height: number | undefined
  readonly transparent: boolean | undefined
  readonly batch: number | undefined
  readonly list: string | undefined
  readonly target: string | undefined
  readonly outputs: readonly string[] | undefined
  readonly picked: string | undefined
  readonly images: readonly Item[] | undefined
  readonly price: number | undefined
}

interface Item {
  readonly image: string
  readonly candidate?: string
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

interface Refs {
  readonly target: { readonly images: readonly Item[] | undefined }
}

const requestImage = async (fetch: TaskFetch, service: string, key: string, body: object) => {
  const response = await fetch(service, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (response.status !== 200) {
    throw new Error(`The service answered ${String(response.status)}.`)
  }
  return (await response.json()) as {
    image: { base64: string }
    seed?: unknown
    usage?: { type?: unknown; usd?: unknown }
  }
}

export default {
  generate: task(
    async (
      {
        prompt = '',
        service = '',
        width = 64,
        height = 64,
        transparent,
        batch = 1,
        list = 'all',
        target,
        outputs,
        images,
      },
      { fetch, secrets, bytes, progress, newId },
    ) => {
      if (!Number.isInteger(batch) || batch < 1 || batch > 8) {
        throw new Error('The batch size is not an integer from 1 to 8.')
      }
      if (list !== 'this batch' && list !== 'all') {
        throw new Error('The list setting is not "this batch" or "all".')
      }
      const settings = {
        image_size: { width, height },
        ...(transparent === false ? {} : { no_background: true }),
      }

      const newAssets = []
      const items: Item[] = []
      const prices: number[] = []
      const started = Date.now()
      for (let k = 1; k <= batch; k += 1) {
        const seconds = Math.round((Date.now() - started) / 1000)
        progress(`Image ${String(k)} of ${String(batch)}, ${String(seconds)} s`)
        const { image, seed, usage } = await requestImage(fetch, service, secrets.pixellab, {
          description: prompt,
          ...settings,
        })
        const binary = atob(image.base64.slice(image.base64.indexOf(',') + 1))
        const data = new Uint8Array(binary.length)
        for (let index = 0; index < binary.length; index += 1) {
          data[index] = binary.charCodeAt(index)
        }
        const hash = await bytes.put(data, 'image/png')
        const price = usage?.type === 'usd' && typeof usage.usd === 'number' ? usage.usd : undefined
        if (price !== undefined) {
          prices.push(price)
        }

        const generation = {
          [PROMPT]: prompt,
          [SETTINGS]: JSON.stringify(settings),
          [SERVICE]: service,
          [TIME]: new Date().toISOString(),
          ...(typeof seed === 'number' ? { [SEED]: seed } : {}),
          ...(price === undefined ? {} : { [PRICE]: price }),
        }
        const candidate = {
          id: newId('asset'),
          components: [
            { id: newId('component'), type: IMAGE, fields: { [IMAGE_BYTES]: hash, [IMAGE_PROMPT]: prompt } },
            { id: newId('component'), type: GENERATION, fields: generation },
          ],
        }
        newAssets.push(candidate)
        items.push({ image: hash, candidate: candidate.id, notes: {} })
      }

      const all = [...(images ?? []), ...items]
      return {
        newAssets,
        outputs: [...(outputs ?? []), ...newAssets.map(({ id }) => id)],
        picked: newAssets[newAssets.length - 1].id,
        images: all,
        price: prices.length === 0 ? undefined : prices.reduce((sum, value) => sum + value, 0),
        ...(target === undefined ? {} : { through: { target: { images: list === 'all' ? all : items } } }),
      }
    },
    { timeLimit: 600 },
  ),
} satisfies Script<Props, 'generate', Refs, 'pixellab'>
```

## The view

The view is a view of the target `workbench`. It is one `Panel` with the title `Generator`. The panel has the `Field` `Prompt` (it saves on blur and on Enter), the `Field` `Batch size` with a number box, the button `Generate`, the status of the task, the picked image, the number of candidates, and the price of the last batch.

```tsx
import { useCallback } from 'react'
import { Button, Field, Panel, TaskStatus, TextInput, Thumbnail } from '@thrashplay/wishem-ui'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

const IMAGE = 'ct_00000000-0000-4000-8000-000000000002' // componentType of call 2
const IMAGE_BYTES = 'fld_00000000-0000-4000-8000-000000000021' // fields.0 of call 2

interface Values {
  prompt: string
  batch: number
}

interface Props {
  prompt: string | undefined
  batch: number | undefined
  outputs: readonly string[] | undefined
  picked: string | undefined
  price: number | undefined
  wishem: ViewTools<Values>
}

const Generator = ({ prompt, batch, outputs, picked, price, wishem }: Props) => {
  const hash = wishem.assetComponent(picked, IMAGE)?.fields[IMAGE_BYTES]
  const bytesUrl = useCallback((value: string) => wishem.bytesUrl(value) ?? '', [wishem.bytesUrl])
  return (
    <Panel title='Generator'>
      <Field label='Prompt'>
        <TextInput
          key={prompt}
          defaultValue={prompt}
          onBlur={(event) => {
            void wishem.setField('prompt', event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              void wishem.setField('prompt', event.currentTarget.value)
            }
          }}
        />
      </Field>
      <Field label='Batch size'>
        <TextInput
          key={batch}
          type='number'
          min={1}
          max={8}
          step={1}
          defaultValue={batch}
          onBlur={(event) => {
            const next = event.currentTarget.valueAsNumber
            if (Number.isFinite(next) && next !== batch) {
              void wishem.setField('batch', next)
            }
          }}
        />
      </Field>
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          onClick={() => {
            void wishem.send('generate')
          }}
        >
          Generate
        </Button>
        <TaskStatus task={wishem.task} onStop={wishem.stopTask} />
      </div>
      <Thumbnail hash={typeof hash === 'string' ? hash : undefined} bytesUrl={bytesUrl} />
      <p className='text-small text-fg-muted'>{outputs?.length ?? 0} candidates</p>
      {price === undefined ? null : <p className='text-small text-fg-muted'>Last batch: ${price.toFixed(4)}</p>}
    </Panel>
  )
}

export default Generator
```

## The select step

A select step takes one image of a list and pushes it into an asset of the product. Without `selected`, the step follows the newest image, and a new batch changes the image of the product. Tell the designer to press `Pick` on a candidate in the view of the step to keep an image. When a wish asks for a generator and says nothing about a selection, add a select step `Latest`, and set `target` of the generator to it.

The script of `Latest` is a task on `changed`. It runs when `images`, `target`, or `selected` changes:

- With no `selected`, it takes the last item of `images` with no note `dropped`.
- With `selected`, it takes the item whose `candidate` is `selected`. A new batch does not change the image. When that item is dropped or not in the list, the task fails with `The selected candidate is not in the list or is dropped.`
- The field `selected` holds the ID of a candidate. The view of the step (see "The view of the select step") sets it with `wishem.setField('selected', candidate)` when the designer presses `Pick`. The step runs again when `selected` changes.
- With no `target`, it adds a product asset with an image component, sets `target`, and writes through it.
- With a `target`, it only writes through it.
- It writes the image of the item. It also writes each shared field of the image component of the candidate of the item.

The requirement of `target` names `bytes` and each other field that the image type of the candidate and the image type of the product both have, with the same name and type. `PUSHED` holds each of these names other than `bytes`. Put a name in `PUSHED` only when the target accepts each value of the candidate field: the type is `string`, `number`, `boolean`, or `bytes`, and for `bytes` the `accept` of the field of the product covers each media type in the `accept` of the field of the candidate. Do not push a field of a different type. The store refuses the whole task result for one value that the target does not accept. The step always pushes `bytes`, with the image of the item. Add each name of `PUSHED` to `Refs`, with the type of its field. Read the image of the candidate with `assetComponent`, and use it only when `image?.fields.bytes === item.image`. An item with no candidate, or a candidate with no enabled image component or with other bytes, pushes `bytes` and `undefined` for each name of `PUSHED`, so the target holds no value in these fields. A name of `PUSHED` with no value in the image component of the candidate also gets `undefined`. Each other name of `PUSHED` gets `undefined`, which clears the field of the target, so the target holds no stale value.

With no item that has no note `dropped`, also for an empty list or no value, the task fails with `No image to select: the list has no image that is not dropped.` The product asset keeps its image.

See the topic `image-filters` for the other forms of a step.

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { Script } from '@thrashplay/wishem-scripts'

const PRODUCT_IMAGE = 'ct_00000000-0000-4000-8000-000000000001' // componentType of call 1
const IMAGE = 'ct_00000000-0000-4000-8000-000000000002' // componentType of call 2
const PUSHED = ['prompt'] as const

interface Item {
  readonly image: string
  readonly candidate?: string
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

interface Props {
  readonly images: readonly Item[] | undefined
  readonly target: string | undefined
  readonly selected: string | undefined
}

interface Refs {
  readonly target: { readonly bytes: string | undefined; readonly prompt: string | undefined }
}

export default {
  changed: task(async ({ images, target, selected }, { event, newId, assetComponent }) => {
    if (!['images', 'target', 'selected'].some((name) => event.props.includes(name))) {
      return undefined
    }
    const kept = [...(images ?? [])].reverse().filter(({ notes }) => !('dropped' in notes))
    if (kept.length === 0) {
      throw new Error('No image to select: the list has no image that is not dropped.')
    }
    const item =
      selected === undefined || selected === '' ? kept[0] : kept.find(({ candidate }) => candidate === selected)
    if (item === undefined) {
      throw new Error('The selected candidate is not in the list or is dropped.')
    }
    const image = item.candidate === undefined ? undefined : assetComponent(item.candidate, IMAGE)
    const fields = image?.fields.bytes === item.image ? image.fields : {}
    // Each name of `PUSHED` has the same type in the two image types. `undefined` clears the field.
    const shared = Object.fromEntries(PUSHED.map((name) => [name, fields[name]])) as Partial<Refs['target']>
    const push = { ...shared, bytes: item.image }
    const through = { target: push }
    if (target !== undefined) {
      return { through }
    }
    const part = { id: newId('component'), type: PRODUCT_IMAGE, fields: {} }
    return {
      newAssets: [{ id: newId('asset'), product: true, components: [part] }],
      target: part.id,
      through,
    }
  }),
} satisfies Script<Props, never, Refs>
```

## The view of the select step

The view is a view of the target `workbench`, for the type `Latest`. It is one `Panel` with the title `Latest`. The panel lists the items of `images` that have a candidate and no note `dropped`. It shows the last 8 items, and the button `Show all <count>` shows the other items. Each item has a `Thumbnail`. The selected item shows the text `Selected`. Each other item has a button `Pick` that calls `wishem.setField('selected', item.candidate)`. The step runs again when `selected` changes. Call 11 writes this view.

```tsx
import { useCallback, useState } from 'react'
import { Button, Panel, Thumbnail } from '@thrashplay/wishem-ui'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Item {
  readonly image: string
  readonly candidate?: string
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

interface Values {
  selected: string
}

interface Props {
  images: readonly Item[] | undefined
  selected: string | undefined
  wishem: ViewTools<Values>
}

const SHOWN = 8

const keptOf = (images: readonly Item[] | undefined) =>
  (images ?? []).flatMap(({ image, candidate, notes }) =>
    candidate === undefined || notes.dropped !== undefined ? [] : [{ image, candidate }],
  )

const Latest = ({ images, selected, wishem }: Props) => {
  const [limit, setLimit] = useState(SHOWN)
  const bytesUrl = useCallback((value: string) => wishem.bytesUrl(value) ?? '', [wishem.bytesUrl])
  const items = keptOf(images)
  const shown = items.slice(-limit)
  return (
    <Panel title='Latest'>
      {items.length > SHOWN ?
        <div className='flex flex-wrap items-center gap-2'>
          <p className='text-small text-fg-muted'>
            {limit !== SHOWN ? `${items.length} shown` : `${SHOWN} of ${items.length} shown`}
          </p>
          <Button
            onClick={() => {
              setLimit(limit === SHOWN ? items.length : SHOWN)
            }}
          >
            {limit !== SHOWN ? `Show the last ${SHOWN}` : `Show all ${items.length}`}
          </Button>
        </div>
      : null}
      <div className='flex flex-wrap gap-2'>
        {shown.map((item) => (
          <div key={item.candidate} className='flex flex-col gap-1'>
            <Thumbnail hash={item.image} bytesUrl={bytesUrl} />
            {item.candidate === selected ?
              <p className='text-small text-fg-muted'>Selected</p>
            : <Button
                onClick={() => {
                  void wishem.setField('selected', item.candidate)
                }}
              >
                Pick
              </Button>
            }
          </div>
        ))}
      </div>
    </Panel>
  )
}

export default Latest
```

## The settings of each slot

A product can have many art slots. Each slot has its own settings.

- Add one generator for each slot, as an entity of the workbench, with its own select step. Each generator has its own `prompt`, size, `transparent`, `batch`, and `list`.
- Add each style setting as a field of the type `Generator`. Its value is on the entity of the slot. See "A change of a generator".
- Do not share one field between slots. A change for one slot then stays for the next slot.
- Name the generator and its select step after the slot, so that the designer finds them.

## The wish argument

In a wish from the wish box, give the argument `wish` of `writeScript` only when the script of the type `Generator` has no stored wish of the designer. The argument is the whole description of what the script does after the write, in the words of the designer. A wish from the panel of the type `Generator` gives no `wish`. See the topic `workbench-and-product`.

The same rules apply to the script of the type `Latest`. A wish from the panel of the type `Latest` gives no `wish`.

## A change of a generator

- Call `readScript` and `readView` first. Keep each hand edit that the wish does not change.
- For a new setting, add a field to the type `Generator` with `addField`. Add the field to the prop map (see the topic `sidecars`), and add the key of the request to `settings` in the script.
- In the topic `sidecars`, "the generator" is the generator of the prop map, not a generator of images.
- Keep the fields `outputs`, `picked`, and `images`, and keep each candidate.
- Write the script and the view again. See "The wish argument".
