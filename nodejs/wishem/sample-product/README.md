# @thrashplay/wishem-sample-product

The sample product of Wishem. It is a small authored model with a color and a count, and two scripts. Each tick of the clock adds 1 to the count and sets the next color. The workbench, the construct manager, and the renderers use it as the one product to mount, run, and draw.

The package is private. The root entry uses no Node.js API.

## The model

The folder `model/` is a model folder. It holds four files in `definitions/` and `state.json`.

| Name                    | ID                                         | Constant             |
| ----------------------- | ------------------------------------------ | -------------------- |
| `Color`                 | `ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`  | `COLOR_TYPE`         |
| `color`                 | `fld_694d6cb2-97e8-444e-961e-aa76744837fb` | `COLOR_FIELD`        |
| `Counter`               | `ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d`  | `COUNTER_TYPE`       |
| `count`                 | `fld_ef085a2e-22ef-4409-bac4-9cd5648d0705` | `COUNT_FIELD`        |
| `Image`                 | `ct_2835dcbe-2648-4881-90d5-75a8893d41c2`  | `IMAGE_TYPE`         |
| `bytes`                 | `fld_88820135-b958-4773-8066-73a2691fafa5` | `IMAGE_BYTES_FIELD`  |
| `Sprite`                | `ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93`  | `SPRITE_TYPE`        |
| `image`                 | `fld_f2d89e57-4d4d-40a1-83b6-872b605cb182` | `SPRITE_IMAGE_FIELD` |
| The entity              | `e_99969ed3-f499-4dbb-bf6d-958db4542884`   | `SAMPLE_ENTITY`      |
| The `Counter` component | `c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`   | `COUNTER_COMPONENT`  |
| The `Color` component   | `c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94`   | `COLOR_COMPONENT`    |

`Image` has the field `bytes` of the type `bytes`, which accepts `image/*`. `Sprite` has the field `image` of the type `asset`, which requires `Image`. The model has no asset and no `Sprite` component, so `Image` and `Sprite` change nothing at the start. A product that adds an asset with an `Image` component uses these two types, and defines no type with the label `Image` or `Sprite`.

The one entity has the color `#1d4ed8` and the count `0` at the start. The color is a string. The count is a number. The `components` list of the entity holds the `Counter` component first and the `Color` component second, the order of the definitions. Each component and the entity have `"enabled": true`.

The path of the model folder is `nodejs/wishem/sample-product/model`. To start it alone, run this command from the root of the repository:

```sh
pnpm --filter @thrashplay/wishem-workbench exec wishem start "$PWD/nodejs/wishem/sample-product/model"
```

The count and the color depend only on the recorded ticks. A replay or a rewind gives the same values.

Put the `time` subsystem before the update subsystem in the list of subsystems.

## The scripts

The folder `scripts/` holds the scripts of the product: `Count` and `Color`. Each script has a code file (`Count.ts`), a sidecar with a prop map (`Count.script.json`), and a generated file with the types of the props (`Count.script.gen.ts`).

| Script  | Component type | Handler of `time/advance`                                                             |
| ------- | -------------- | ------------------------------------------------------------------------------------- |
| `Count` | `Counter`      | Adds 1 to `count` when the value is a number. Other values stay.                      |
| `Color` | `Color`        | Sets `color` to the color at the position `ticks` modulo 4 of the colors of `COLORS`. |

The colors are `#1d4ed8`, `#b91c1c`, `#15803d`, and `#a16207`. Tick 1 gives `#b91c1c`. Tick 4 gives `#1d4ed8`. A color that a person sets stays until the next tick. A disabled component keeps its value.

The sidecar of `Count` maps `count` to the field `count`. The sidecar of `Color` maps `color` to the field `color`. The root entry imports no script. A product construct loads the folder with `loadScripts` of `@thrashplay/wishem-scripts/node`.

To write the generated files again, run this command from the root of the repository:

```sh
pnpm --filter @thrashplay/wishem-workbench-app generate --model nodejs/wishem/sample-product/model --scripts nodejs/wishem/sample-product/scripts
```

The test `src/scripts.test.ts` checks that the generated files are current.

## The fixture input-map

The folder `fixtures/input-map/` is a second product, for the tests of an input map. It has the folders `model/`, `scripts/`, and `views/`. The tests find it by its path in the repository.

The model has one entity with one `Runner` component. At the start, `x` and `swings` are `0`, and the other fields have no value. The field `pad` is `false` after each event with no gamepad.

| Name                   | ID                                         | Constant           |
| ---------------------- | ------------------------------------------ | ------------------ |
| `Runner`               | `ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14`  | `RUNNER_TYPE`      |
| `moveX` (number)       | `fld_3ae88b11-fbcb-4cea-8af6-892060dd0ce2` | `MOVE_X_FIELD`     |
| `moveY` (number)       | `fld_db3e69cb-6080-4a15-ae70-3dd581f07ada` | `MOVE_Y_FIELD`     |
| `x` (number)           | `fld_94485246-271f-4586-9b0c-f6952f768e70` | `X_FIELD`          |
| `sword` (boolean)      | `fld_c80528cc-281d-45cf-8854-a73977370b26` | `SWORD_FIELD`      |
| `swings` (number)      | `fld_6ae7a66e-eda0-4551-99f3-c32aecc420f0` | `SWINGS_FIELD`     |
| `pad` (boolean)        | `fld_dc0cef85-557d-439e-956d-b7bccbfaa075` | `PAD_FIELD`        |
| The entity             | `e_5f25cd25-8d6d-4ef9-8fa0-0babbaccaae2`   | `RUNNER_ENTITY`    |
| The `Runner` component | `c_0ea59f3b-c758-4a76-b0e5-423f3c4d6195`   | `RUNNER_COMPONENT` |

- The script `Runner` writes `moveX`, `moveY`, and `sword` from the values of the event `player-input`. It writes `pad` as `true` only when the value `gamepad` is `true`. It adds 1 to `swings` when `sword` changes to `true`. At each `time/advance`, it adds `70 × moveX × ms / 1000` to `x`.
- The view `Runner` shows the fields, for example `x 0.0 · move 0,0 · sword false · swings 0`. It adds ` · Controller ready` when `pad` is `true`.
- The input map `views/Runner.input.json` has the direction `move` (the arrow keys; the D-pad and the left stick with the dead zone `0.25`) and the button `sword` (`Space`; `FaceDown` and `FaceLeft`).
- The file `expected-fields.json` holds `moveX`, `moveY`, `sword`, `swings`, and `pad` (`false`) after these steps: press the sword key, release it, press it, release it, hold the up key and the right key, release the up key.
- The file `expected-fields-gamepad.json` holds the same fields after these steps: connect a gamepad, push the left stick to `(0.6, 0)`, press `DpadLeft`, release it, press `FaceDown`, release it, press `FaceLeft`, release it, push the stick to `(0, 0)`. `pad` is `true`.

To write the generated file again, run this command from the root of the repository:

```sh
pnpm --filter @thrashplay/wishem-workbench-app generate --model nodejs/wishem/sample-product/fixtures/input-map/model --scripts nodejs/wishem/sample-product/fixtures/input-map/scripts
```

## The color cases

A view of the sample product draws the field `color` with this rule. A color is text that matches `#rrggbb`: a hash sign and six hexadecimal digits. The view draws it in lower case. For no value, and for each other value, the view draws the fallback color `#ff00ff`. No view is hidden.

The subpath `@thrashplay/wishem-sample-product/color-cases` exports the table `COLOR_CASES` and the constant `FALLBACK_COLOR`. Each case has a unique `name`, an optional `value`, and the `color` that a view draws. The root entry does not export them. The tests of the three `ClearColor` views check the table.

## Example

```ts
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { attachScripts, createUpdate } from '@thrashplay/wishem-update'

const scripts = await loadScripts('nodejs/wishem/sample-product/scripts')
const hub = createHub({
  subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts })],
})
hub.start()
attachScripts(hub)
const controls = hub.attach({ id: 'controls', kind: 'input' })
await controls.submit(timeInputs.advance(100))
// The count of the sample entity is now 1. The color is now `#b91c1c`.
```

`model` is the model of the folder `model/`.

## The React views

The folder `views/react/` holds three React views with their sidecars. The root entry does not import them. The build of the package does not include them.

| View         | Component type | Props                                             | Draws                                                                                           |
| ------------ | -------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `ClearColor` | `Color`        | `color: string \| undefined`, `wishem: ViewTools` | An element with `role="img"`, the name `Color <value>`, and a 320 by 180 pixel box of the color |
| `Count`      | `Counter`      | `count: number \| undefined`, `wishem: ViewTools` | A paragraph with the text `Count <value>`                                                       |
| `Sprite`     | `Sprite`       | `image: string \| undefined`, `wishem: ViewTools` | An `img` of the image of the asset, at most as wide as its container, or nothing                |

A view with no value draws nothing.

The folder `views/pixi/` holds one PixiJS view with its sidecar: `Sprite` for the component type `Sprite`. It draws the image of the asset that its prop `image` names at the point (0, 0) of the viewport, with its own size, smaller in proportion when it does not fit. It keeps its picture while a new texture loads, and draws nothing for a texture that failed. PixiJS draws no SVG image. The view uses the IDs of `Image` as literals, and imports only PixiJS and types. The package has `renderer-pixi` and `pixi.js` as development dependencies, for the types and the tests. Only the PixiJS page loads this folder.

The React view `Sprite` (`views/react/`) reads the `Image` component of the asset that its prop `image` names, with `wishem.assetComponent`. It gets the URL of the bytes with `wishem.bytesUrl`. It draws nothing for a URL that failed to load. It draws the image of a different URL, and of each URL of a new link. It uses the IDs of `Image` as literals, and imports only React and types.

Each sidecar holds a prop map. `ClearColor.view.json` maps `color` to the field `color`. `Count.view.json` maps `count` to the field `count`. Each `Sprite.view.json` maps `image` to the field `image` of `Sprite`. A new label of a field does not change the props of a view.

The workbench loads the views with the option `--product-views`. Give it the path of the folder:

```sh
pnpm --filter @thrashplay/wishem-workbench-app start --product-views nodejs/wishem/sample-product/views/react
```
