# Stage types

A stage type is one kind of step of an image pipeline, such as a filter or a repair, that a wish makes.

Make a stage type when a wish needs a step, a filter, or a stage of an image, and `Add step` does not have it. See the topic `image-pipeline` for the pipeline and its tools. Do not build a chain of targets for an image asset.

A stage type is a part of the workbench. It is a component type with the standard fields and the settings, a script made with `stage()`, a sidecar with the key `stage`, and an optional view. `addStageType` and `deriveStageType` have no argument `target`. `writeScript` and `writeView` need the target `workbench`. Tag the change "workbench" in the reply.

## The two calls

1. `addStageType` adds the component type: the standard fields, then the `settings` of the wish. A setting has the form of a field of `addComponentType`. It gives the ID of the type, the field IDs by label, and `sidecar`.
2. `writeScript` writes the script of the type. Give `sidecar` of the result as the argument `sidecar`.

`addStageType` refuses a setting with the label of a standard field. It also refuses the `label` of the type when a component type of the workbench has that label, and the `label` `Result`. A type with no script is not a stage type, and `addStage` refuses it with `<label> is not a stage type.` When `writeScript` finds a problem, correct the code and call it again. The values in `<...>` below are placeholders. Give the argument `wish` of `writeScript` only in a wish from the wish box.

```json
[
  { "tool": "addStageType", "arguments": { "label": "Flip", "each": true, "settings": [] } },
  {
    "tool": "writeScript",
    "arguments": {
      "target": "workbench",
      "name": "Flip",
      "code": "<the code of Flip.ts>",
      "sidecar": { "componentType": "<componentType of the result>", "stage": { "each": true } },
      "wish": "Flips each picture left to right."
    }
  }
]
```

The stage type is in `Add step` and in `addStage` after the write. The workbench needs no restart.

## The script

The default export of the script is `stage(make, options?)`. `stage` is a value of `@thrashplay/wishem-scripts`. `Settings` is the generated type of the settings, from `./<Name>.script.gen.js`. Import it with `import type`. `options.timeLimit` is the time limit of a run in seconds. See the topic `tasks`.

`stage()` makes one task that calls `make(request, context)` at each run. `make` gives the pictures of the run, and `stage()` writes the standard fields.

The request:

- `input`: the pictures from the stage before. Each picture is `{ image, notes }`, where `image` is a content hash.
- `settings`: each prop that is not a standard field.
- `values`: the values of the event `run`.
- `runs`: each picture of all runs of this stage, with its `label`, for example `Flip 1.2`.
- `run`: the number of this run.
- `add`: true when this run adds to the output.

The context:

- `bytes`: `bytes.get(hash)` gives the bytes of a picture, or no value.
- `png`: `png.decode(data)` gives `{ width, height, data }` with RGBA `data`. `png.encode(image)` gives the bytes of a PNG picture.
- `fetch`, `secrets`, `signal`, and `progress`: as for a task. See the topic `tasks`. For the names of the secrets, see "A stage that costs money".
- `ref`, `self`, and the lookups of a script, such as `entity` and `component`: see the topic `script-api`.

`make` gives an object with these members:

- `pictures`: the pictures of this run. Each is `{ image, mediaType?, notes? }`. `image` is the bytes of a new picture, or the hash of a picture of `input` or of `runs`. The default media type is `image/png`.
- `dropped`: input pictures that the stage keeps out of its output, each as `{ image, reason }`.
- `failed`: the hashes of the input pictures that this run did not handle.
- `problem`: a text that the panel of the stage shows.
- `spent`: the price of this run in US dollars.
- `write` and `through`: writes of settings of the stage, and of the targets of its `component` props. See the topic `script-api`.

An error that `make` throws fails the run, and no field of the stage changes.

## The standard fields

`addStageType` adds these fields. `stage()` and the pipeline write them. A setting is each other field.

| Field     | Type         | Content                                   |
| --------- | ------------ | ----------------------------------------- |
| `name`    | `string`     | The name of the stage                     |
| `input`   | `image-list` | The pictures from the stage before        |
| `output`  | `image-list` | The pictures for the stage after          |
| `runs`    | `image-list` | Each picture of all runs                  |
| `run`     | `number`     | The number of the last run                |
| `made`    | `string`     | The source hash of the last run           |
| `taken`   | `image-list` | The input pictures that a run has handled |
| `problem` | `string`     | The problem of the last run               |
| `spent`   | `number`     | The price of all runs in US dollars       |

## The reserved notes

A note name in this list has one meaning for each stage type. The pipeline writes `run`, `number`, `picked`, `dropped`, `name`, `follows`, `source`, and `criteria`. A run whose `make` gives one of them fails. `make` can give these:

- `price`: the price of the picture in US dollars.
- `prompt`: the text that made the picture.
- `references`: the names of the reference pictures.
- `from`: the labels of the pictures that made the picture.

## When a stage runs

A stage has a source hash: a hash of its settings, of its input, and of the code of its stage type. A stage is out of date when its source hash is not the hash of its last run. A stage that is out of date and does not cost money runs by itself. A stage has no automatic kind and no manual kind. A run that failed or stopped waits for a change of its sources, or for `runStage`.

## A stage that costs money

A stage costs money when its script has a secret. Give the names of the secrets in `sidecar.secrets` of `writeScript`. No argument makes such a stage free. It never runs by itself: only an action of a person starts its run, such as its run button. `runStage` asks the designer first.

A stage reads the value of a secret as `secrets.<name>` of its context. Declare each name two times: in `sidecar.secrets` of `writeScript`, and in the third type parameter of `stage()`. With no third type parameter, the check refuses the name. The second type parameter is the type of the references. For a stage type with no `component` field, it is `Record<string, never>`.

This script of a stage type `Upscale` sends each picture to a service. The URL is a placeholder. Its sidecar has `"stage": { "each": true }` and `"secrets": ["upscaler"]`.

```ts
import { stage } from '@thrashplay/wishem-scripts'
import type { Settings } from './Upscale.script.gen.js'

export default stage<Settings, Record<string, never>, 'upscaler'>(async ({ input }, { bytes, fetch, secrets }) => {
  const pictures = []
  for (const picture of input) {
    const data = await bytes.get(picture.image)
    if (data === undefined) {
      throw new Error(`The bytes of the picture ${picture.label ?? picture.image} are not in the store.`)
    }
    const response = await fetch('https://upscaler.example/upscale', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secrets.upscaler}`, 'Content-Type': 'image/png' },
      body: data,
    })
    if (!response.ok) {
      throw new Error(`The service gave the status ${response.status}.`)
    }
    pictures.push({ image: new Uint8Array(await response.arrayBuffer()) })
  }
  return { pictures }
})
```

`cost` of `addStageType` is the price of one run in US dollars, which the run button shows. It does not make a stage cost money. `action` in the key `stage` of the sidecar is the label of the run button, at most 24 characters. Give the price of each run as `spent`.

## A stage that works on each picture alone

Set `each` for a repair or a filter. When only new pictures arrive, `input` holds the new pictures, `add` is true, and the new output follows the old output. After a change of a setting or of the code, or when a picture leaves the input, `input` holds each picture and the output is replaced. A stage with no `each` gets the full input at each run, and its `add` is true when the event value `add` is true.

A filter gives each picture that passes in `pictures` by its hash. It gives each other input picture in `dropped` with the reason. The picture then has the note `dropped` with the reason, and it is not in the output. Do not give the note `dropped` in `notes`.

A run that cannot handle an input picture gives its hash in `failed` and the reason in `problem`. The next run of a stage with `each` gives the picture to `make` again.

## The view of a stage type

A stage type with no view shows one row for each setting. Below a view, the panel shows one row for each setting that the `props` of the view do not map. A reference setting has no row. A view is a React view of the workbench. See the topic `view-api`. With no `props` in its sidecar, it gets a prop for each field of the stage type, and the prop `wishem`. `wishem.setField` changes a setting. `wishem.send('run', values)` starts a run. For a stage that costs money, call it only from a click.

```json
[
  {
    "tool": "writeView",
    "arguments": {
      "target": "workbench",
      "name": "Flip",
      "code": "<the code of the view>",
      "sidecar": { "componentType": "<componentType of the result>" }
    }
  }
]
```

## A derived stage type

No tool changes a stage type that comes with Wishem. When a wish needs a different behaviour of one, `deriveStageType` copies it into the project: the component type, the script, and the view, with new IDs. The sidecar of the copy has `stage.from` with the label of the original. The copy keeps the secrets of the original. Change the copy with `editScript` and `editView`. `Pipeline` is not a stage type, so it has no derived stage type.

```json
[{ "tool": "deriveStageType", "arguments": { "from": "File", "label": "My file" } }]
```

## The example Flip

The stage type `Flip` mirrors each picture left to right. It has `each` and no setting.

```ts
import { stage } from '@thrashplay/wishem-scripts'
import type { Settings } from './Flip.script.gen.js'

export default stage<Settings>(async ({ input }, { bytes, png }) => {
  const pictures = []
  for (const picture of input) {
    const data = await bytes.get(picture.image)
    if (data === undefined) {
      throw new Error(`The bytes of the picture ${picture.label ?? picture.image} are not in the store.`)
    }
    const image = png.decode(data)
    const flipped = new Uint8Array(image.data.length)
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const from = (y * image.width + x) * 4
        const to = (y * image.width + (image.width - 1 - x)) * 4
        flipped.set(image.data.subarray(from, from + 4), to)
      }
    }
    pictures.push({ image: png.encode({ ...image, data: flipped }) })
  }
  return { pictures }
})
```
