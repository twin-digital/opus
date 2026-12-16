# The image pipeline

The picture of an image asset of the game comes from a pipeline of stages. This topic gives the terms, the tools, and the rules of a pipeline.

An **image asset** is an asset of the product with a component of an image type: a component type with a `bytes` field that accepts an image, and the `number` fields `width` and `height`. Each image asset has one pipeline. An asset that `addAsset` makes, or that the designer imports, also gets one.

## The terms

- **pipeline**: the list of stages of one image asset, and its pipeline component.
- **pipeline component**: the part that gives the result of the pipeline, from the output of the last stage. It holds the size, the color of the blank picture, and the pick. It is not a stage. The name of its pictures is `Result`.
- **stage**: one step of a pipeline. It gets pictures from the stage before it, and gives pictures to the stage after it.
- **stage type**: the kind of a stage, for example `File`. It gives the script and the settings of the stage.
- **active picture**: the picture that the asset has now.
- **label**: the name of one picture, `<stage name> <run>.<number>`, for example `File 1.1`.
- **source hash**: a hash of the settings, the input, and the code of the stage type.
- **out of date**: the source hash is not the hash of the last run.
- **costs money**: the script of the stage type has a secret.

## The page

The designer opens an image asset with `Edit image` (or a double click) and gets a tab of the asset. The tab has the list `Stages`, with the row `Result` for the pipeline component. The menu `Add step` adds a stage. The check box `<name> on` turns a stage off. The buttons `Move <name> up`, `Move <name> down`, and `Remove <name>` change the list. The panel of the stage type `File` has the button `Choose a file...`. The row `Result` has `Width`, `Height`, `Blank color`, and `Use` for each input. A stage that costs money has its run button, and `Keep the output` when it is out of date and has an output. The menu `Add image` has `Add image from file...` and `New image asset...`. Use these names when you tell the designer where a control is.

## The types of Wishem

- The stage type `File`: its output is the picture of its setting `file`. It does not use its input.
- The stage type `Asset`: its output is the picture of the image asset that its setting `asset` follows, or no picture. It does not cost money and does not use its input.
- The stage type `Generate`: it asks PixelLab for pictures. See "The stage Generate".
- The check stage types: `Size check`, `Alpha check`, `Palette check`, `Margin check`, `Body check`, `Set palette check`, `Pair check`, and `Series check`. See "The check stage types".
- The judge stage types: `Judge` and `Set judge`. See "The judge stage types".
- The type `Pipeline`, the type of the pipeline component: it gives the picture of its setting `pick`, or the first picture of its input. With no input, it gives the blank picture, which is magenta when `blank` has no value. It crops or pads the picture to the size. It scales no picture.

No tool changes a type of Wishem. `writeScript`, `editScript`, `writeView`, `editView`, `addField`, `removeField`, and `removeComponentType` refuse them. `readScript` gives their code. When a wish needs a different behaviour, make a derived stage type.

When a wish needs a step, a filter, or a stage that the list of `Add step` does not have, make a stage type in the project. See the topic `stage-types`.

## The check stage types

A check stage type tests pictures. It does not cost money and has the action label `Check`. Add one with `addStage`, and set a number with `setStage`. An empty setting uses the default.

A picture check works on each input picture alone. A picture that passes is an output picture with the note `check` set to `pass`. A picture that fails is dropped with the reason of its check, and `readPipeline` gives the reason in `dropped`. A picture that is not a PNG file is dropped too. The state field `result` holds `<passed> of <count> pictures pass.` A run with `add` checks only the new pictures, and `result` counts the pictures of the whole output.

| Type            | Settings               | Defaults                        |
| --------------- | ---------------------- | ------------------------------- |
| `Size check`    | `width`, `height`      | none: a run with no value fails |
| `Alpha check`   | `opaque` (`boolean`)   | the alpha is 0 or 255           |
| `Palette check` | `colours`              | 24                              |
| `Margin check`  | `margin`, `min`, `max` | 1, 25, and 90                   |
| `Body check`    | `share`                | 80                              |

The settings of the picture checks:

- `width` and `height` (`Size check`): the size in pixels. A picture of a different size fails.
- `opaque` (`Alpha check`): with `true`, each pixel must have the alpha 255. With `false`, each pixel must have the alpha 0 or 255, and the 4 corner pixels must have the alpha 0. With no value, each pixel must have the alpha 0 or 255.
- `colours` (`Palette check`): the maximum number of different RGB colours of the opaque pixels.
- `margin` (`Margin check`): the width in pixels of the frame at the 4 edges of the picture. Each pixel in the frame must have the alpha 0.
- `min` and `max` (`Margin check`): the range of the opaque pixels, in percent of all pixels of the picture.
- `share` (`Body check`): the minimum size of the largest body, in percent of the opaque pixels. A body is a group of opaque pixels that touch at an edge or at a corner. A picture with no opaque pixel fails.

Each check but `Alpha check` counts a pixel with an alpha above 0 as opaque.

A set check reads named pictures from the reference setting `set`. Write `set` with `setReferences`, and give each item a `name`. A set check does not change the pictures of its pipeline: its output is its input. It writes `result` as `pass` or `fail: <reason>`, and a fail also writes the reason in `problem`. A set with the wrong number of items fails the run. A stage that follows a pipeline in `set` runs again when that pipeline gets a new result. A set check can be in any pipeline, for example in the pipeline of a sheet asset.

| Type                | Settings                                       | Defaults           | Items of `set` |
| ------------------- | ---------------------------------------------- | ------------------ | -------------- |
| `Set palette check` | `colours`                                      | 24                 | any number     |
| `Pair check`        | `differ`                                       | 8                  | 2              |
| `Series check`      | `keep2Min`, `keep2Max`, `keep3Min`, `keep3Max` | 65, 85, 30, and 50 | 3              |

The settings of the set checks:

- `colours` (`Set palette check`): the maximum number of different RGB colours of the opaque pixels of all pictures of `set` together.
- `differ` (`Pair check`): the minimum share of the pixels that are different in the two pictures, in percent of all pixels. A pixel is different when its red, green, blue, or alpha value is different. The two pictures must also have the same opaque colours.
- `keep2Min` and `keep2Max` (`Series check`): the range of the opaque pixels of the second picture, in percent of the opaque pixels of the first picture.
- `keep3Min` and `keep3Max` (`Series check`): the range of the opaque pixels of the third picture, in percent of the opaque pixels of the first picture.

`Series check` reads the pictures in the order of `set`. The second picture must have no opaque pixel that the first picture does not have at the same position with the same colour. The third picture has the same rule against the second picture. The pictures of `Pair check` and of `Series check` must have the same size.

## The judge stage types

`Judge` and `Set judge` ask a model for a score and notes. Their sidecars have the field `model: true`, so the script gets the model service of its task. They have no secret and cost money. Each has the action label `Judge`, and the settings `samples` (1 to 5, default 3), `model`, and `checkModel`. An empty setting uses the default.

A judge runs only from an action of a person: the person presses `Judge`, or the agent runs the stage with `runStage` after the person approved the cost. A change to the pipeline makes the stage out of date, and it does not start a run.

The host of the workbench holds the criteria. The stage, the agent, and this topic never see them. The designer sets the criteria file of the host when the workbench starts.

- `Judge` scores each input picture. A picture is an output picture with the notes `score` (0 to 100), `spread`, `notes` (at most 3 notes, or `The notes were held back.`), `tokens`, `refused`, and `judge`. A picture with too few valid samples has the note `problem` and no `score`.
- `Set judge` scores a set of pictures together. It has the reference setting `set`. See "References". Its output is one picture, the contact sheet of the set, with the same notes. `readPipeline` gives the notes with each picture.

A run can take minutes. A stop keeps the pictures that are judged so far.

## The stage Generate

`Generate` makes pictures from a prompt, with reference pictures, and refines a result with new instructions. It costs money: its script has the secret `pixellab`. The designer adds the key in `Settings`. With no key, the panel shows the callout and the run button is disabled. The topic `pixellab` gives the requests of the service.

The settings of `Generate`:

| Setting       | Meaning                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| `prompt`      | The description of the picture. A run that is not a refine fails with `The prompt is empty.` without it. |
| `width`       | The width in pixels. With no value, 64.                                                                  |
| `height`      | The height in pixels. With no value, 64.                                                                 |
| `count`       | The number of pictures, from 1 to 8. With no value, 1.                                                   |
| `references`  | The reference pictures, at most 4. Use `setReferences` to change them.                                   |
| `transparent` | `true` gives a transparent background. With no value, `true`.                                            |
| `service`     | The address of the service. With no value, the PixelLab service.                                         |

A run with no reference uses `create-image-pixen`. A run with one reference or more uses `generate-image-v2`, and each reference holds its picture, its size, and its name. A run that fails after at least one picture ends with the pictures that it has and the `problem` of the stage.

`runStage` gives the values of a run in `values`:

- `refine`: the labels of pictures of the runs of the stage, with commas. A run with `refine` is a refine: it sends the selected pictures and `instructions` to `edit-images-v2`. A refine sends no reference.
- `instructions`: the text of a refine. It is the description of the edit.
- `add`: `true` adds the new pictures to the output of the stage. With no `add`, the new pictures replace it.

```json
[
  {
    "tool": "runStage",
    "arguments": {
      "asset": "<asset ID>",
      "stage": "Generate",
      "values": { "refine": "Generate 1.2", "instructions": "make the wings longer" }
    }
  }
]
```

Each new picture has the notes `prompt`, `references`, `from`, and `price`. `readPipeline` gives them with each picture, and it gives `spent` (the dollars of the stage) and `cost` (the dollars of the pipeline, the sum of `spent` of its stages). A price is the `usage.usd` of an answer, divided by the pictures that the run keeps from it. A run keeps at most `count` pictures. An answer with no price in dollars gives no `price`.

`runStage` of a stage that costs money asks the designer, and the question gives the price. The designer can refuse, and then the run does not start and the result is an error. Each run asks. This includes a second run of the same stage.

## References

A reference setting is a setting of the type `image-list` that the stage type names as a reference setting. `Generate` has `references`, and `Asset` has `asset`. `setReferences` writes the whole list of one reference setting. Do not use `setStage` for it. Each item has a `name` (from 1 to 32 characters, one time in the list) and one of three forms:

- `asset`: the item follows the result of the pipeline of that image asset, so the picture changes when that result changes. With `stage`, it follows that stage of the pipeline.
- `picture`: the label or the hash of a picture of this pipeline, which stays fixed.
- `keep`: the name of an item of the list now. The item stays as it is. Use it for each item that you do not change, also for an item whose asset is gone.

```json
[
  {
    "tool": "setReferences",
    "arguments": {
      "asset": "<asset ID>",
      "stage": "Generate",
      "references": [
        { "name": "hero", "asset": "<ID of the asset hero>" },
        { "name": "first try", "picture": "Generate 1.2" }
      ]
    }
  }
]
```

`setReferences` refuses a reference that closes a loop of assets, and it refuses a name that is not unique. A change of a reference makes the stage out of date, and it makes each stage that follows it run again.

## When a stage runs

A stage, or the pipeline component, that is out of date and does not cost money runs by itself. A stage that costs money runs only when `runStage` or the designer starts it. `runStage` asks the designer before a run that costs money. The question gives the price. A run that failed or that a person stopped waits for a change of its sources, or for `runStage`.

## Change a picture only through the pipeline

The pipeline is the source of the picture. Do not change the picture of an image asset with `setField` on the asset. Use the tools below.

When a picture changes outside its pipeline, for example after an edit of the asset file, the workbench does one of these:

- A pipeline with exactly one `File` stage takes the new picture into `file` of the `File` stage.
- Each other pipeline writes the result of the pipeline again, so the edit is lost.

## The tools

Each tool takes the ID of the asset in `asset`. `stage` is the name or the component ID of a stage. The values in `<...>` below are placeholders.

`readPipeline` reads a pipeline, with the settings, the state fields (`state`, for example `result` of a check), and the pictures of each stage and of the result. With no `asset`, it gives one line for each image asset. It changes nothing. With `wait`, it gives the pipeline when it is settled, or after `timeout` seconds (60 when not given, at most 900). Call it with `wait` after a change.

```json
[{ "tool": "readPipeline", "arguments": { "asset": "<asset ID>", "wait": true } }]
```

`addImageAsset` makes an image asset with its pipeline. With `source` `file`, `file` is the hash of a picture, for example from `putImage`. With `source` `empty`, the pipeline has no stage. `width` and `height` set the size of the result (each from 1 to 1024 pixels, always together). With no size, an empty asset gives a picture of 32 by 32 pixels.

```json
[{ "tool": "addImageAsset", "arguments": { "source": "file", "file": "<hash>", "name": "ship" } }]
```

```json
[{ "tool": "addImageAsset", "arguments": { "source": "empty", "name": "block", "width": 16, "height": 16 } }]
```

`setResult` sets the result of the pipeline: `width` and `height` (each from 1 to 1024 pixels, always together), `blank` (a color `#rrggbb`), and `pick` (the label or the hash of a picture of the input of the pipeline component). The value `null` clears a value. With no size, the picture keeps the size of the input.

```json
[{ "tool": "setResult", "arguments": { "asset": "<asset ID>", "width": 16, "height": 16 } }]
```

`addStage` adds a stage at the end, or at `position` (from 0). `type` is the label or the ID of a stage type.

```json
[{ "tool": "addStage", "arguments": { "asset": "<asset ID>", "type": "File", "position": 0 } }]
```

`setStage` changes the settings of a stage by name, its `name`, or `enabled`. The value `null` clears a setting. A stage cannot have the name `Result`.

```json
[{ "tool": "setStage", "arguments": { "asset": "<asset ID>", "stage": "File", "settings": { "file": "<hash>" } } }]
```

`moveStage` moves a stage to a new position.

```json
[{ "tool": "moveStage", "arguments": { "asset": "<asset ID>", "stage": "File 2", "position": 0 } }]
```

`removeStage` removes a stage. With no stage, the pipeline gives the blank picture.

```json
[{ "tool": "removeStage", "arguments": { "asset": "<asset ID>", "stage": "File 2" } }]
```

`runStage` runs a stage, or with no `stage` the pipeline component. It waits until the pipeline is settled, or until a task of the pipeline fails, and gives the pipeline. Set `wait` to `false` to get no pipeline and no wait. `values` are the values of the event `run`.

```json
[{ "tool": "runStage", "arguments": { "asset": "<asset ID>", "stage": "File" } }]
```

`stopStage` stops the task of a stage, or with no `stage` that of the pipeline component.

```json
[{ "tool": "stopStage", "arguments": { "asset": "<asset ID>", "stage": "File" } }]
```

`selectOutput` selects the output of a stage from the pictures of its runs, by label or by hash. It starts no run of that stage.

```json
[{ "tool": "selectOutput", "arguments": { "asset": "<asset ID>", "stage": "File", "pictures": ["File 1.1"] } }]
```

`keepOutput` starts no run. Call it only when the wish asks to keep the output of a stage. The stage is then not out of date, and keeps its pictures. It refuses a stage that is not out of date, and a stage with no output.

```json
[{ "tool": "keepOutput", "arguments": { "asset": "<asset ID>", "stage": "File" } }]
```

## The earlier states and the pictures

The workbench keeps the earlier states of each image asset. A state holds the active picture, the size, the stages, and their settings. Each change of the pipeline that settles adds a state. The history keeps at most 50 states for each asset. The earlier states are local to the computer: a clone of the project has none.

`listPipelineStates` gives the states of an asset, newest first. Each state has `key`, `at`, `current`, `active`, and `changes` (what differs from the state before it). A state has `missing` when its bytes are gone. It changes nothing.

```json
[{ "tool": "listPipelineStates", "arguments": { "asset": "<asset ID>" } }]
```

`restorePipelineState` gives the pipeline the stages, the settings, the size, and the picture of a state. Give the `key` as `state`. It starts no run. It refuses the state now and a state with `missing`. The undo of the wish brings the pipeline back. When a wish asks for an earlier picture, call `listPipelineStates`, find the state, and restore it.

```json
[{ "tool": "restorePipelineState", "arguments": { "asset": "<asset ID>", "state": "<key>" } }]
```

A picture of the runs of a stage has the note `picked` when it was selected as the output, or when it was the active picture. `selectOutput` sets `picked`. A picked picture is not removed with the other pictures.

`removePictures` removes pictures from the runs of one stage, by label or by hash. It refuses a picture of the output and a picture that a reference holds. It refuses a picked picture and a picture of an earlier state, unless `force` is `true`. The error names the argument, for example `pictures.0`. The undo of the wish brings the pictures back.

```json
[
  {
    "tool": "removePictures",
    "arguments": { "asset": "<asset ID>", "stage": "Generate", "pictures": ["Generate 2.1"] }
  }
]
```

`collectGarbage` finds the pictures that nothing needs, in one asset or in each image asset. The garbage collect keeps a picture when it is in the input or the output of a stage or of the pipeline component, when it is picked, when a reference holds it, when a state of the history holds it, or when a kept picture names it in the note `from`. With no `confirm`, the tool gives the `count` and the labels and changes nothing. Call `collectGarbage` with `confirm` only when the wish asks for the removal. The bytes stay in the hidden store, so the undo of the wish brings the pictures back.

```json
[{ "tool": "collectGarbage", "arguments": { "asset": "<asset ID>" } }]
```

```json
[{ "tool": "collectGarbage", "arguments": { "asset": "<asset ID>", "confirm": true } }]
```

`promotePicture` makes a new image asset of one picture of the runs of a stage. `name` is the name of the new asset.

```json
[
  {
    "tool": "promotePicture",
    "arguments": { "asset": "<asset ID>", "stage": "Generate", "picture": "Generate 1.2", "name": "spare" }
  }
]
```
