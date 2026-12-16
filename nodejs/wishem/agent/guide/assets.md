# Assets

An asset is a thing that an entity uses, such as an image. This topic gives the collection `assets`, the field types, the three layers, the tool `putImage`, and an example of the calls that make an image and use it.

## The collection and the field types

The collection `assets` of a model holds the assets. An asset has the form of an entity: an ID that starts with `a_`, the flag `enabled`, and a list of components. An asset is not live. It gets no event.

Three field types connect the layers.

- A `bytes` value is a content hash: `sha256-` and 64 lowercase hexadecimal digits. The field has `accept`, a list of media types.
- An `asset` value is the ID of an asset. The field can have `requires`, the ID of a component type that the asset must have.
- An `asset-list` value is a list of the IDs of assets, in order, with no ID two times. The field can have `requires`, which applies to each asset in the list.
- An `image-list` value is a list of items. An item is `{ "image": "sha256-…", "candidate": "a_…", "notes": { "changed": 12 } }`. The `image` is the hash of an image with an entry in the byte index of the model. The `candidate` is optional and is the ID of an asset of the same model: an item that names it is a use of that asset. `notes` is required and can be `{}`. Each note is a string, a number, or a boolean. An item image has no asset file, and `add-reference` does not apply to a list of images. Set the value with `setField` after `putImage`.

The model of the workbench and the model of the product each have `assets`. `putImage` and `addAsset` with the target `workbench` keep an asset of the workbench with its bytes. A value names only an asset of its own model.

## The name of an asset

The name of an asset is the value of its `Name` field. `query` gives it as the key `name` of the asset. An asset with no name has no key `name`.

Call `setAssetName` with the ID of the asset and the name. When the asset has no `Name` field, the tool adds a `Name` component. An empty name clears the name.

In the result of `query`, a `bytes` value of an asset has the key `file`: the path of its asset file, for example `assets/gold-ring.png`. The name of an imported asset comes from the name of the imported file, so `Gold Ring.png` gives `gold-ring`. Use `name` or `file` to find the asset that the designer names. Each `bytes` value has its own file, so assets with the same bytes have different `file` values.

## The three layers

An image has three layers. Each layer holds different data.

| Layer | What it is                              | What it holds                                                                          |
| ----- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| Bytes | The content of the file, such as a PNG  | Only the data. The model holds the hash, never the bytes.                              |
| Asset | An item of `assets`                     | Settings that are true in each use: its components, with the `bytes` field of the hash |
| Use   | A component of an entity or of an asset | The settings of one use. Its `asset` field names the asset.                            |

The bytes hold only the data. The asset holds settings that are true in each use. A component of an entity holds the settings of one use. An entity that draws an image has a component with an `asset` field. The value is the ID of the asset.

## The picture of an image asset

An image asset of the game gets its picture from a pipeline: the stages, and then the pipeline component, which gives the result and holds the size. Change that picture and its size only with the tools of the pipeline, not with `setField`. Read the topic `image-pipeline`. It also gives the earlier states of an image and the removal of pictures.

## Files of the designer

The import of the workbench accepts only PNG files. No tool reads a file of the designer. An audio file cannot be imported. When a wish needs a file of the designer that is not a PNG, say in the reply that it cannot be imported. Do not tell the designer to import it, and do not add a component type for it.

## The tool putImage

`putImage` keeps an image in the byte storage of the target and gives its hash. It changes no model. Use the hash as the value of a `bytes` field.

With the target `workbench`, `putImage` also keeps the bytes in the byte storage of the product. Thus a script of the workbench can write the hash into a product asset.

Give exactly one of two forms.

- `pixels` is `{ palette, rows, scale? }`. It gives a PNG.
  - `palette` maps one character to a color. It has 1 to 64 keys. A key is one character that is not white space. A color is `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, or `transparent`.
  - `rows` is a list of 1 to 128 strings from the top. Each string has 1 to 128 characters, and all strings have the same length. Each character is a key of the palette.
  - `scale` repeats each pixel. It is an integer from 1 to 16. The default is 1. Each side of the PNG has at most 1024 pixels.
- `svg` is SVG text of 1 to 262144 bytes. It gives an SVG image. The tool refuses a script, a style, an image, a link, and each element or attribute that is not in its allow list.

`name` is optional. It has 1 to 64 characters. It names each new asset file of the image. A second file gets `-2`, `-3`, and so on.

The React renderer draws a PNG and an SVG image. PixiJS and Godot draw no SVG image. A sprite always uses `pixels`. Use `svg` only for an image that only a React view draws.

## Make an image and use it

These steps make an image asset and one use of it.

1. Call `query` to read the component types. Find the type of the asset, with a `bytes` field that accepts the image (for example `image/*`). Use the type `Image` when the product has it. When no type has a `bytes` field that accepts the image, add a type like `Image` before you call `putImage`. That type has one field `bytes` of the type `bytes` that accepts `["image/*"]`. Find the type of the use, with an `asset` field. When no type has an `asset` field, add a type with `addComponentType`. Give it a field of the type `asset` that `requires` the ID of the image type. Then write a React view for that type with `writeView` (see the topic `view-api`).
2. Call `putImage`. Read the hash in the result.
3. Call `addAsset` with one component of the asset type. Set the `bytes` field to the hash. Read the ID of the asset in the result.
4. Call `addEntity` (or `addComponent`) with a component of the use type. Set the `asset` field to the ID of the asset.

The calls below show the three tools. A call cannot hold the result of an earlier call. A text such as `<hash of call 1>` marks a value that you read from the result of a call. Replace each such text with the real value.

```json
[
  {
    "tool": "putImage",
    "arguments": {
      "target": "product",
      "name": "iron-ring",
      "pixels": {
        "palette": { ".": "transparent", "#": "#888888" },
        "rows": ["..##..", ".#..#.", ".#..#.", "..##.."],
        "scale": 4
      }
    }
  },
  {
    "tool": "addAsset",
    "arguments": {
      "target": "product",
      "components": [
        { "type": "<ID of the type Image>", "fields": { "<ID of the bytes field of Image>": "<hash of call 1>" } }
      ]
    }
  },
  {
    "tool": "addEntity",
    "arguments": {
      "target": "product",
      "components": [
        {
          "type": "<ID of the type Sprite>",
          "fields": { "<ID of the image field of Sprite>": "<ID of the asset of call 2>" }
        }
      ]
    }
  }
]
```

## Replace the picture of an asset

To give an asset a new picture, keep the new image and change the hash of the asset.

1. Call `putImage`. Read the new hash in the result.
2. Call `setField` with the new hash on the `bytes` field of the component of the asset.

The asset keeps its ID and its uses. Each use shows the new picture. Do not add a new asset and do not change each use.

## Remove an asset

`removeAsset` refuses an asset while a use names it. A use is an `asset` value, an `asset-list` item, or the `candidate` of an `image-list` item, in an entity or in a different asset.

With `clear: true`, `removeAsset` clears each use and removes the asset in one change. An `image-list` item keeps its image and its notes. It loses only its `candidate`.

Use `clear: true` only when the wish removes the asset and each use. Otherwise, change or remove each use first.
