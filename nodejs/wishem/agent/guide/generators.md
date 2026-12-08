# Generators

A generator is a component of the workbench that asks an outside service for an image and pushes the image into the product. This topic gives the pattern, the types, the tool calls, the script, and the view of a complete image generator.

## The pattern

A generator is one component of an asset or an entity of the workbench. It holds the prompt, the settings, and the results. For the API of the service, see the topic `pixellab`. For `newAssets`, `through`, and out of date, see the topic `tasks`.

When an image is made:

- Only the task `generate` calls the service. The script declares the secret `pixellab`.
- A rewind and a replay never call it.
- A change of the prompt or of a setting makes the generator out of date (`outOfDate` of the task). The product shows nothing of this.
- The generator stores a seed when the service gives one.

One result for each generation:

- One generation gives one result.
- Each result is a candidate: a workbench asset with an image component and a Generation component. The task adds it with `newAssets`.
- The `Generation` component holds the prompt, the settings, the service, the time, and the seed.

Push:

- The field `target` is a `component` field. It points at the image component of one product asset. The task writes the image into it with `through`.
- The push writes the bytes, and each other field of the image component that the target has with the same name and type.
- With no `target`, the first result adds a product asset with `product: true` and sets `target`.
- The product does not refer to the generator.

History:

- Each candidate is kept.
- The field `outputs` lists the candidates in the order of the results. The field `picked` names the candidate of the last push.
- The bytes have no provenance. The write of the hash into the image component of a candidate, next to its Generation component, is the provenance.

## The types

| Type         | Model     | Fields                                                                                                                                                                                                                                            |
| ------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Image`      | product   | `bytes` (`bytes`, accepts `image/*`)                                                                                                                                                                                                              |
| `Image`      | workbench | `bytes` (`bytes`, accepts `image/png`)                                                                                                                                                                                                            |
| `Generation` | workbench | `prompt`, `settings`, `service`, `time` (`string`); `seed` (`number`)                                                                                                                                                                             |
| `Generator`  | workbench | `prompt`, `service` (`string`); `width`, `height` (`number`); `transparent` (`boolean`); `target` (`component`, requires `bytes` of the type `bytes` that accepts `image/*`); `outputs` (`asset-list`, requires `Generation`); `picked` (`asset`) |

- `settings` is the JSON text of the request keys other than `description`, for example `{"image_size":{"width":64,"height":64},"no_background":true}`. It holds exactly what the service got.
- `time` is the time of the result in the ISO 8601 form.
- The default size is 64 by 64, and `transparent` is `true` by default. See the topic `pixellab`.

## The calls

These calls build the example generator. A text such as `<componentType of call 3>` is a value that you read from the result of a call, as in the topic `assets`. Replace each such text with the real value. Replace the two code texts with the blocks of "The script" and "The view".

- Call `query` first. Skip call 1 only when the product has an image type with a field `bytes` of the type `bytes` that accepts `image/*`. Skip call 2 only when the workbench has an image type with a field `bytes` of the type `bytes` that accepts `image/png`. Use the IDs of that type and of its field `bytes` in each place that names the skipped call.
- The address in call 7 is the address of a fake image service for a test. For a real generator, replace it with the address of the service. The topic `pixellab` gives the address of PixelLab.

```json
[
  {
    "tool": "addComponentType",
    "arguments": {
      "target": "product",
      "label": "Image",
      "fields": [{ "label": "bytes", "type": "bytes", "accept": ["image/*"] }]
    }
  },
  {
    "tool": "addComponentType",
    "arguments": {
      "target": "workbench",
      "label": "Image",
      "fields": [{ "label": "bytes", "type": "bytes", "accept": ["image/png"] }]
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
        { "label": "seed", "type": "number" }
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
        {
          "label": "target",
          "type": "component",
          "requires": [{ "name": "bytes", "type": "bytes", "accept": "image/*" }]
        },
        { "label": "outputs", "type": "asset-list", "requires": "<componentType of call 3>" },
        { "label": "picked", "type": "asset" }
      ]
    }
  },
  {
    "tool": "writeScript",
    "arguments": {
      "target": "workbench",
      "name": "Generator",
      "code": "<the ts block of this topic>",
      "sidecar": { "componentType": "<componentType of call 4>", "secrets": ["pixellab"] },
      "wish": "The generator asks the image service for an image of its prompt, keeps each image as a candidate, and pushes the last image into the image of the product."
    }
  },
  {
    "tool": "writeView",
    "arguments": {
      "target": "workbench",
      "name": "Generator",
      "code": "<the tsx block of this topic>",
      "sidecar": { "componentType": "<componentType of call 4>" }
    }
  },
  {
    "tool": "addEntity",
    "arguments": {
      "target": "workbench",
      "components": [
        {
          "type": "<componentType of call 4>",
          "fields": {
            "<fields.0 of call 4>": "a small red fox",
            "<fields.1 of call 4>": "http://127.0.0.1:5383/v2/create-image-pixen",
            "<fields.2 of call 4>": 64,
            "<fields.3 of call 4>": 64,
            "<fields.4 of call 4>": true
          }
        }
      ]
    }
  }
]
```

## The script

Each constant has a comment that names the call that gives its ID. Use the IDs of your project.

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { Script, TaskFetch } from '@thrashplay/wishem-scripts'

const PRODUCT_IMAGE = 'ct_00000000-0000-4000-8000-000000000001' // componentType of call 1
const IMAGE = 'ct_00000000-0000-4000-8000-000000000002' // componentType of call 2
const IMAGE_BYTES = 'fld_00000000-0000-4000-8000-000000000021' // fields.0 of call 2
const GENERATION = 'ct_00000000-0000-4000-8000-000000000003' // componentType of call 3
const PROMPT = 'fld_00000000-0000-4000-8000-000000000031' // fields.0 of call 3
const SETTINGS = 'fld_00000000-0000-4000-8000-000000000032' // fields.1 of call 3
const SERVICE = 'fld_00000000-0000-4000-8000-000000000033' // fields.2 of call 3
const TIME = 'fld_00000000-0000-4000-8000-000000000034' // fields.3 of call 3
const SEED = 'fld_00000000-0000-4000-8000-000000000035' // fields.4 of call 3

interface Props {
  readonly prompt: string | undefined
  readonly service: string | undefined
  readonly width: number | undefined
  readonly height: number | undefined
  readonly transparent: boolean | undefined
  readonly target: string | undefined
  readonly outputs: readonly string[] | undefined
  readonly picked: string | undefined
}

interface Refs {
  readonly target: { readonly bytes: string | undefined }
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
  return (await response.json()) as { image: { base64: string }; seed?: unknown }
}

export default {
  generate: task(
    async (
      { prompt = '', service = '', width = 64, height = 64, transparent, target, outputs },
      { fetch, secrets, bytes, progress, newId },
    ) => {
      progress('Asking the service')
      const settings = {
        image_size: { width, height },
        ...(transparent === false ? {} : { no_background: true }),
      }
      const { image, seed } = await requestImage(fetch, service, secrets.pixellab, {
        description: prompt,
        ...settings,
      })
      const binary = atob(image.base64.slice(image.base64.indexOf(',') + 1))
      const data = new Uint8Array(binary.length)
      for (let index = 0; index < binary.length; index += 1) {
        data[index] = binary.charCodeAt(index)
      }
      const hash = await bytes.put(data, 'image/png')

      const generation = {
        [PROMPT]: prompt,
        [SETTINGS]: JSON.stringify(settings),
        [SERVICE]: service,
        [TIME]: new Date().toISOString(),
        ...(typeof seed === 'number' ? { [SEED]: seed } : {}),
      }
      const candidate = {
        id: newId('asset'),
        components: [
          { id: newId('component'), type: IMAGE, fields: { [IMAGE_BYTES]: hash } },
          { id: newId('component'), type: GENERATION, fields: generation },
        ],
      }
      const part = target === undefined ? { id: newId('component'), type: PRODUCT_IMAGE, fields: {} } : undefined

      return {
        newAssets: [candidate, ...(part ? [{ id: newId('asset'), product: true, components: [part] }] : [])],
        outputs: [...(outputs ?? []), candidate.id],
        picked: candidate.id,
        ...(part ? { target: part.id } : {}),
        through: { target: { bytes: hash } },
      }
    },
    { timeLimit: 300 },
  ),
} satisfies Script<Props, 'generate', Refs, 'pixellab'>
```

The image types of the example have only the field `bytes`. When both image types get another field with the same name and type, add it to `Refs` and to `through`.

## The view

The view is a view of the target `workbench`. It shows the prompt, the button `Generate`, the status of the task, the picked image, and the number of candidates.

```tsx
import { useCallback } from 'react'
import { Button, TaskStatus, TextInput, Thumbnail } from '@thrashplay/wishem-ui'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

const IMAGE = 'ct_00000000-0000-4000-8000-000000000002' // componentType of call 2
const IMAGE_BYTES = 'fld_00000000-0000-4000-8000-000000000021' // fields.0 of call 2

interface Values {
  prompt: string
}

interface Props {
  prompt: string | undefined
  outputs: readonly string[] | undefined
  picked: string | undefined
  wishem: ViewTools<Values>
}

const Generator = ({ prompt, outputs, picked, wishem }: Props) => {
  const hash = wishem.assetComponent(picked, IMAGE)?.fields[IMAGE_BYTES]
  const bytesUrl = useCallback((value: string) => wishem.bytesUrl(value) ?? '', [wishem.bytesUrl])
  return (
    <div>
      <TextInput
        key={prompt}
        aria-label='Prompt'
        defaultValue={prompt}
        onBlur={(event) => {
          void wishem.setField('prompt', event.currentTarget.value)
        }}
      />
      <Button
        onClick={() => {
          void wishem.send('generate')
        }}
      >
        Generate
      </Button>
      <TaskStatus task={wishem.task} onStop={wishem.stopTask} />
      <Thumbnail hash={typeof hash === 'string' ? hash : undefined} bytesUrl={bytesUrl} />
      <p>{outputs?.length ?? 0} candidates</p>
    </div>
  )
}

export default Generator
```

## The wish argument

In a wish from the wish box, give the argument `wish` of `writeScript` only when the script of the type `Generator` has no stored wish of the designer. The argument is the whole description of what the script does after the write, in the words of the designer. A wish from the panel of the type `Generator` gives no `wish`. See the topic `workbench-and-product`.

## A change of a generator

- Call `readScript` and `readView` first. Keep each hand edit that the wish does not change.
- For a new setting, add a field to the type `Generator` with `addField`. Add the field to the prop map (see the topic `sidecars`), and add the key of the request to `settings` in the script.
- In the topic `sidecars`, "the generator" is the generator of the prop map, not a generator of images.
- Keep the fields `outputs` and `picked`, and keep each candidate.
- Write the script and the view again. See "The wish argument".
