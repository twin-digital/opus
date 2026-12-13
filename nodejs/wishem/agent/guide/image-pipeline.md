# The image pipeline

The picture of an image asset of the game comes from a pipeline of stages. This topic gives the terms, the tools, and the rules of a pipeline.

An **image asset** is an asset of the product with a component of an image type: a component type with a `bytes` field that accepts an image, and the `number` fields `width` and `height`. Each image asset has one pipeline. An asset that `addAsset` makes, or that the designer imports, also gets one.

## The terms

- **pipeline**: the list of stages that makes the picture of one image asset.
- **stage**: one step of a pipeline. It gets pictures from the stage before it, and gives pictures to the stage after it.
- **stage type**: the kind of a stage, for example `File`. It gives the script and the settings of the stage.
- **result stage**: the last stage, of the type `Result`. It writes the picture into the asset.
- **active picture**: the picture that the asset has now.
- **label**: the name of one picture of a stage, `<stage name> <run>.<number>`, for example `File 1.1`.
- **out of date**: the settings or the input of a stage changed after its last run.

## The stage types of Wishem

- `File`: its output is the picture of its setting `file`. It does not use its input.
- `Result`: its output is one picture of its input, or the picture of its setting `pick`. With no input, it gives a magenta picture. It crops or pads the picture to the size of the asset. It scales no picture.

The stage types of Wishem cannot be changed. `writeScript`, `editScript`, `writeView`, `editView`, `addField`, `removeField`, and `removeComponentType` refuse them. `readScript` gives their code. When a wish needs a different behaviour, make a derived stage type.

## When a stage runs

An automatic stage runs by itself when it is out of date. A manual stage runs only with `runStage`. A stage that costs money is always manual.

## Change a picture only through the pipeline

The pipeline is the source of the picture. Do not change the picture of an image asset with `setField` on the asset. Use the tools below.

When a picture changes outside its pipeline, for example after an edit of the asset file, the workbench does one of these:

- A pipeline of only a `File` stage and the result stage takes the new picture into `file` of the `File` stage.
- Each other pipeline writes the result of the pipeline again, so the edit is lost.

## The tools

Each tool takes the ID of the asset in `asset`. `stage` is the name or the component ID of a stage. The values in `<...>` below are placeholders.

`readPipeline` reads a pipeline, with the settings and the pictures of each stage. With no `asset`, it gives one line for each image asset. It changes nothing.

```json
[{ "tool": "readPipeline", "arguments": { "asset": "<asset ID>" } }]
```

`addImageAsset` makes an image asset with its pipeline. With `source` `file`, `file` is the hash of a picture, for example from `putImage`. With `source` `empty`, the asset has only the result stage.

```json
[{ "tool": "addImageAsset", "arguments": { "source": "file", "file": "<hash>", "name": "ship" } }]
```

`setAssetSize` sets the width and the height of the asset, each from 1 to 1024 pixels. With no `width` and no `height`, it clears the size, and the picture keeps the size of the input.

```json
[{ "tool": "setAssetSize", "arguments": { "asset": "<asset ID>", "width": 16, "height": 16 } }]
```

`addStage` adds a stage before the result stage, or at `position` (from 0). `type` is the label or the ID of a stage type.

```json
[{ "tool": "addStage", "arguments": { "asset": "<asset ID>", "type": "File", "position": 0 } }]
```

`setStage` changes the settings of a stage by name, its `name`, or `enabled`. The value `null` clears a setting.

```json
[{ "tool": "setStage", "arguments": { "asset": "<asset ID>", "stage": "File", "settings": { "file": "<hash>" } } }]
```

`moveStage` moves a stage to a new position. The result stage stays last.

```json
[{ "tool": "moveStage", "arguments": { "asset": "<asset ID>", "stage": "File 2", "position": 0 } }]
```

`removeStage` removes a stage. The result stage cannot be removed.

```json
[{ "tool": "removeStage", "arguments": { "asset": "<asset ID>", "stage": "File 2" } }]
```

`runStage` runs a stage. It waits until the pipeline is settled, or until a task of the pipeline fails, and gives the pipeline. Set `wait` to `false` to get no pipeline and no wait. `values` are the values of the event `run`.

```json
[{ "tool": "runStage", "arguments": { "asset": "<asset ID>", "stage": "Result" } }]
```

`stopStage` stops the task of a stage.

```json
[{ "tool": "stopStage", "arguments": { "asset": "<asset ID>", "stage": "Result" } }]
```

`selectOutput` selects the output of a stage from the pictures of its runs, by label or by hash. It starts no run of that stage.

```json
[{ "tool": "selectOutput", "arguments": { "asset": "<asset ID>", "stage": "File", "pictures": ["File 1.1"] } }]
```
