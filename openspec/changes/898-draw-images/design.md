# Design

## Context

The plan builds on the plan of #897 (`openspec/changes/897-serve-bytes/`, branch `897-serve-bytes`), not on its partial code. From #897: `RemotePort.bytesUrl(hash)` (throws when the link has no address; valid after the end of the link), `connectLink` with `onLink(ports: readonly RemotePort[])`, the route `/bytes/<hash>` of each process and page server, `/constructs/<id>/bytes/<hash>` of the workbench, `startSampleConstruct({ modelFolder })` of `three-renderers`, `createModelBytesReader` of `host-nodejs`, and `ProductConstructOptions.readBytes`.

On `main`:

- `core`: `assetComponent(model, asset, componentType)` gives the first enabled component of the type of an enabled asset; `isBytesHash`; `ByteEntry`, `ByteIndexPart`. Two component types with one label give a warning line.
- `renderer-react`: `Renderer.tsx` (`PortReader = Pick<Port, 'read' | 'subscribe'>`, `ViewHost` with a `useMemo` of `createViewTools`), `view-tools.ts` (`ViewTools`, `ViewToolsTarget`, `createViewTools`, `stubViewTools`). No code makes a URL.
- `renderer-pixi`: `renderer.ts` (`sync` returns when the part `store` is the same object; a view that throws hides its object; `stop`), `types.ts` (`PixiView.update(display, props, viewport)`). A page makes one renderer for each link.
- A field of the type `asset` has the ID of an asset as its value. A view gets this ID as its prop.
- The pages give the port object itself to a renderer, so `bytesUrl` of #897 arrives with no change of page code.
- The store over a link gives a new part object, with new lists, at each event of the store. A port in the process keeps the lists that did not change.

## Goals / Non-Goals

Goals: a React view and a PixiJS view draw an image of an asset; the image follows each change, rewind, and new link; bytes that a person or an agent made cannot exhaust the page without a limit; the sample product proves it on the stage, the React page, the PixiJS page, and the product page.

Non-goals: Godot (#899), import in the workbench (#900), sprite sheets and animation, sound, a cache between renderers or between links, isolation of view code (#911, deferred), a shared place for the views of the pages (#765).

## Approaches

| Question                                     | Chosen                                            | Not chosen                                                                                                                                                                                                |
| -------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How a React view gets the image              | two functions of `wishem`, the view makes `<img>` | a prop that is the URL (the prop map would need a path through two components); a `Sprite` element of the renderer (the renderer has no look)                                                             |
| How a PixiJS view gets the image             | the renderer holds the textures, the view asks    | `Assets` of PixiJS in the view (a global cache with no limits, no abort, and no release; its SVG path runs a different decoder); a URL for the view (each view would need its own loads)                  |
| How the end of a PixiJS load becomes visible | the renderer sets the display objects again       | a promise for the view (the view would hold state and change objects that are destroyed)                                                                                                                  |
| One change or two                            | one change with six tasks                         | one for each renderer: both change `sample-product/model`, the guide texts, and the diagrams, so a split costs about 14 weighted units more for a second plan, review, and archive (decision of the lead) |
| The types of an image                        | in the sample product                             | in the core (the core knows no meaning of a component type); in each test (the pages could show nothing)                                                                                                  |

## Decisions

### D1 The types of the sample product

`model/definitions/` gets `Image` (field `bytes`, type `bytes`, `accept: ["image/*"]`) and `Sprite` (field `image`, type `asset`, `requires` `Image`):

| ID                                         | Export of `ids.ts`   |
| ------------------------------------------ | -------------------- |
| `ct_2835dcbe-2648-4881-90d5-75a8893d41c2`  | `IMAGE_TYPE`         |
| `fld_88820135-b958-4773-8066-73a2691fafa5` | `IMAGE_BYTES_FIELD`  |
| `ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93`  | `SPRITE_TYPE`        |
| `fld_f2d89e57-4d4d-40a1-83b6-872b605cb182` | `SPRITE_IMAGE_FIELD` |

`state.json` does not change: the product has no asset and no `Sprite` component, so each page of it looks as before. Each line `2 component types, 1 entity` becomes `4 component types, 1 entity`.

**Label collisions.** Tests put their own types on a copy of the sample product. A second `Image` or `Sprite` gives a warning line and a double label. So: `bytes-guide.ts`, `asset-product.ts`, `cli.assets.guide.test.ts`, and `project.guide.test.ts` use the types of the sample and write no definition (their count lines stay when the total stays 4; the text of a problem names `"bytes" of "Image"`). The fixtures `refs` and `refs-write` of `workbench-app/tests` rename their label and view files `Sprite` to `Portrait`, and their count lines `4 component types` become `6`. A view file with the same name would replace the view of the sample.

### D2 The React tools

`createViewTools` gets `assets` and `bytesUrl`. `assetComponent` uses the function of the core on `{ definitions: [], entities: [], assets }`, only for a string. `bytesUrl` of the prop is made one time for each read port (`useMemo([port])` in `Renderer`): it checks `isBytesHash`, then calls `port.bytesUrl` in a `try`, and gives no value for an error, a missing function, or a result that is not a string. The function is the identity of the link for a view.

The memo of the tools gets the keys `assets` (of the drawn part) and `bytesUrl`. `submit`, `setField`, and `send` do not change. `input` stays the only way to send.

### D3 The stub

`stubViewTools(outcome?, images?)` gets `images: { assetComponent?, bytesUrl? }`. The default functions give no value. The calls are not recorded: they are reads.

### D4 The React view Sprite

`views/react/Sprite.tsx` reads `assetComponent(image, IMAGE_TYPE)`, its field `bytes`, and `bytesUrl`. With no URL it draws nothing. Else it draws `<img src alt="" style={{ display: 'block', position: 'relative', maxWidth: '100%' }}>` (D9 gives the look).

A failed load must draw nothing, and not a broken picture. The view holds `useState<{ url, by }>`: `onError` records `event.currentTarget.getAttribute('src')` and the function `wishem.bytesUrl`. The view draws nothing when both agree with the current values. Thus the same URL of a new link gets a new try. No key and no DOM change: the same element gets each new `src`, so the browser keeps the old picture while the new one loads. `event.currentTarget.src` would be the absolute URL, and would not agree.

The view uses the literal IDs. A test compares them with `ids.ts`: a view must import only React and types.

### D5 The PixiJS tools

`update(display, props, viewport, tools)`. The renderer makes one `tools` object for each call of `update`. `assetComponent` is as in React. `texture(hash)`:

- an argument for which `isBytesHash` is false: `failed`, no entry, no error (a model can hold no hash);
- else it records the hash in `asked` of the drawn component, makes an entry when the cache has none, and gives its state;
- after the end of that `update`: throws. The use of a texture could not be counted.

A view with three parameters stays a `PixiView`: TypeScript permits fewer parameters. A caller of `update` in a test gets a required fourth argument, so `stubPixiViewTools(images?)` is exported. `ClearColor.test.ts` uses it.

### D6 The cache

One cache for each renderer, from hash to entry. The renderer counts uses with sets, not with calls:

- `asked`: the hashes that the last `update` of the component asked for;
- `kept`: the hashes that were `ready` in `asked ∪ kept` before this `update`, kept only while one hash of `asked` is `loading`.

A hash is in use when it is in `asked ∪ kept` of a drawn component. When `update` throws, the uses before it stay and the new `asked` are added, so a hidden object never holds a released texture. At the end of each `sync`, each entry with no use is released:

- `queued` or `loading`: abort, and drop the entry;
- `ready`: `texture.source.unload()`, and drop the entry. No `destroy`: a view can still hold the texture in an object that it made, and a destroyed texture breaks the render. `unload()` frees the memory of the graphics card; the garbage collector frees the rest.
- `failed`: drop the entry. A later use loads again.

An entry that is `ready` and whose texture is destroyed (a view called `destroy(true)`) becomes `failed` with one error. It does not load again while it is in use, so there is no loop.

A `failed` entry stays `failed` while it is in use. A new link makes a new renderer, and thus a new cache.

### D7 The load

The end of a load calls `sync` with a force flag, when the renderer runs. The forced `sync` sets each drawn object again from the same part: it makes and removes nothing, and reorders nothing. A load that was aborted, or that ends after `stop()`, changes nothing and closes its bitmap. Loads that end in one turn of the event loop make one forced `sync` each; with at most four loads this needs no batch.

`sync` can start while a `sync` runs only when a view causes an event of the port in `update`; this is not new. The end of a load is always asynchronous: also an early refusal (D8) is set in the call of `texture` itself and needs no forced `sync`.

`stop()` aborts each load, unloads each texture, and then destroys the objects as on `main`. `root.destroy({ children: true })` destroys no texture.

### D8 What each untrusted input is checked against

The loader is a factory with `fetch`, `createImageBitmap`, and the limits as options, so each limit has a test with small numbers.

| Input                      | Checked against                                                                                             | Result                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| the hash of a field        | `isBytesHash`, before each use (`texture`, `bytesUrl`)                                                      | `failed` or no URL; no request              |
| the URL                    | comes only from `port.bytesUrl`; no part of it comes from the model except the checked hash                 | no function or a throw: `failed`, one error |
| the part `bytes`           | an object; own key; entry an object; `width`, `height`, `size` finite numbers — each wrong value is ignored | above a limit: `failed`, no request         |
| the status                 | `response.ok`; `credentials: 'omit'`                                                                        | `failed`                                    |
| the media type             | `Content-Type` starts with `image/`; not `image/svg+xml` (lowercase, without parameters)                    | `failed`; the body is cancelled             |
| the size                   | `Content-Length`, then the bytes that arrive: 33554432 (32 MiB)                                             | `failed`; abort                             |
| the bytes                  | `createImageBitmap` decodes them; a file that is not an image rejects                                       | `failed`                                    |
| the dimensions             | decoded width and height: integers from 1 to 4096                                                           | `failed`; the bitmap is closed              |
| the time                   | 30 seconds for the request, the body, and the decode                                                        | `failed`; a late bitmap is closed           |
| the number of loads        | 4 at one time; the others wait in order                                                                     | `queued`, the view sees `loading`           |
| the number of hashes       | 256 entries of the cache, in each state                                                                     | `failed`, no request                        |
| the memory of the textures | 134217728 decoded pixels of `ready` entries (about 512 MiB with 4 bytes for each pixel)                     | `failed`; the bitmap is closed              |

The hash is not computed again in the browser: the server of #897 checks the bytes of each read, and the address is the address of the link. React: the browser loads and decodes. The limits of the browser apply, with one `<img>` for each component. The response has `Content-Security-Policy: sandbox` and `nosniff`, and an `<img>` runs no script of an SVG image.

`isBytesHash` and `credentials: 'omit'` make the request a public read; the CORS header of #897 is `*`.

Accepted risk: with no entry or a wrong entry of the byte index, the browser decodes up to 32 MiB of compressed bytes before the check of the sides, for at most four images at a time.

A refusal by the 256 limit does not become an entry: it is recorded in a set of refused hashes of the renderer, with one error for each. `retain` removes a hash that is not in use from the set. The set holds only hashes that drawn components ask for, so the model bounds it.

### D9 The look of Sprite

The image has its own size and is at the top left. React: in the flow of the page after the box of `ClearColor`; on the React page, where `ClearColor` is `position: absolute`, the `position: relative` of the image puts it in front. PixiJS: at (0, 0), scale `min(1, viewport.width / width, viewport.height / height)`. The view sets `texture`, `position`, and `scale` in each `update`, because a new texture of a different size changes the size of a sprite. The screenshot tests decode the screenshot and compare exact pixels at scale 1 (tolerance 2 for each channel): `RING` is `#c8a028` and `RING2` is `#2850c8`, and `#1d4ed8` is the base color. `toHaveScreenshot` is not sufficient: its comparison can ignore so few pixels.

### D10 The places that get the view

Each page globs only `../../sample-product/views/<kind>/Sprite.view.json` and `Sprite.tsx` or `Sprite.ts` beside its own views (exact names: the page has its own `ClearColor`). The workbench and the product build get the folder `views/react/` as before. `views/pixi/` is for the PixiJS page only.

`sample-product` gets the development dependencies `@thrashplay/wishem-renderer-pixi` and `pixi.js` (`catalog:`), for the types and the tests. The page must bundle one copy of `pixi.js`: with two copies an object of one is not drawn by the other. The screenshot test proves it; when it fails, set `resolve.dedupe: ['pixi.js']` in the Vite config of the page.

### D11 The documents

`renderers.md`, `view-api.md`, and `model-contract.md` of the guide; `concepts.md` "Assets"; `glossary.md` (texture cache); the READMEs. Three texts say that PixiJS draws no SVG image and React does: the README of `renderer-pixi`, the guide topic `renderers`, and `concepts.md`. `view-api.md` also gets `send`, which it does not name on `main`.

## Interfaces

```ts
// @thrashplay/wishem-renderer-react — Renderer.tsx
export type PortReader = Pick<Port, 'read' | 'subscribe'> & { bytesUrl?: (hash: string) => string }

// @thrashplay/wishem-renderer-react — view-tools.ts
export interface ViewTools<Values extends object = Readonly<Record<string, FieldValue>>> {
  // setField, send, submit: no change
  /** The first enabled component of the type in the enabled asset. */
  assetComponent(asset: FieldValue | undefined, componentType: Id): Component | undefined
  /** The URL of the bytes of a content hash. The function is the same while the link is the same. */
  bytesUrl(hash: FieldValue | undefined): string | undefined
}
export interface ViewToolsTarget {
  // input, component, definition, props: no change
  assets?: readonly Asset[]
  bytesUrl?: ViewTools['bytesUrl']
}
export interface StubImages {
  assetComponent?: ViewTools['assetComponent']
  bytesUrl?: ViewTools['bytesUrl']
}
// stubViewTools(outcome?, images?: StubImages)

// @thrashplay/wishem-renderer-react — bytes-url.ts (internal)
/** Never throws. */
export const bytesUrlOf: (port: PortReader) => ViewTools['bytesUrl']

// @thrashplay/wishem-renderer-pixi — types.ts
export type PortReader = Pick<Port, 'read' | 'subscribe'> & { bytesUrl?: (hash: string) => string }
export type TextureState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly texture: Texture }
  | { readonly status: 'failed' }
export interface PixiViewTools {
  assetComponent(asset: FieldValue | undefined, componentType: Id): Component | undefined
  /** Only in the `update` that got the tools. A call after it throws. */
  texture(hash: FieldValue | undefined): TextureState
}
export interface PixiView<Props = ViewProps, Display extends Container = Container> {
  create(): Display
  update(display: Display, props: Props, viewport: Viewport, tools: PixiViewTools): void
}
// RendererOptions: no new option. `onError` also gets the errors of the textures.

// @thrashplay/wishem-renderer-pixi — stub-tools.ts
export const stubPixiViewTools: (images?: Partial<PixiViewTools>) => PixiViewTools

// @thrashplay/wishem-renderer-pixi — image-loader.ts (internal)
export interface ImageLimits {
  bytes: number
  side: number
  ms: number
}
export interface ImageLoaderOptions {
  fetch?: typeof fetch
  createImageBitmap?: (blob: Blob) => Promise<ImageBitmap>
  limits?: Partial<ImageLimits>
}
/** Rejects with an Error whose message is the reason. Closes a bitmap that it does not give. */
export type ImageLoader = (url: string, signal: AbortSignal) => Promise<ImageBitmap>
export const createImageLoader: (options?: ImageLoaderOptions) => ImageLoader
export class SvgImageError extends Error {}

// @thrashplay/wishem-renderer-pixi — texture-cache.ts (internal)
export interface TextureCacheOptions {
  load: ImageLoader
  bytesUrl: () => ((hash: string) => string) | undefined
  /** The part `bytes` now. Not trusted. */
  index: () => unknown
  /** Called after a load ended and its entry changed. */
  onChange: (hash: string) => void
  onError: (error: unknown) => void
  limits?: Partial<{ loads: number; hashes: number; pixels: number; bytes: number; side: number }>
}
export interface TextureCache {
  get(hash: string): TextureState
  /** Releases each entry that is not in the set. */
  retain(used: ReadonlySet<string>): void
  stop(): void
}
export const createTextureCache: (options: TextureCacheOptions) => TextureCache

// @thrashplay/wishem-sample-product — ids.ts
export const IMAGE_TYPE: Id, IMAGE_BYTES_FIELD: Id, SPRITE_TYPE: Id, SPRITE_IMAGE_FIELD: Id

// @thrashplay/wishem-command — src/test/bytes-guide.ts (test code)
/** With `second`, the product also has the asset `ASSET_2` with that value. */
export const writeProduct: (product: string, value: string, second?: string) => void
```

`startRenderer` makes the loader with the functions of the browser. The tests of `renderer.ts` replace the loader with `startRendererWith(options, { load })`, an internal export of `renderer.ts` that `index.ts` does not export; `exports` of the package has `./*`, so a test of the same package imports it relative.

## Data Model

No part, schema, file, or message changes. The states of an entry of the texture cache:

```mermaid
stateDiagram-v2
  [*] --> failed: no URL, an index entry above a limit
  [*] --> queued: first use
  queued --> loading: one of 4 loads is free
  queued --> [*]: no use, stop
  loading --> ready: decoded, in the limits
  loading --> failed: refused, rejected, 30 s
  loading --> [*]: no use, stop (abort)
  ready --> [*]: no use, stop (unload)
  ready --> failed: a view destroyed the texture
  failed --> [*]: no use, stop
```

```mermaid
classDiagram
  class Sprite { image: asset }
  class Asset { id, enabled }
  class Image { bytes: content hash }
  class ByteEntry { mediaType, size, width, height }
  class TextureEntry { state, abort, texture }
  class DrawnComponent { asked, kept }
  Sprite --> Asset : names
  Asset *-- Image
  Image --> ByteEntry : hash
  DrawnComponent --> TextureEntry : uses by hash
```

## Sequence

A new version of an image in PixiJS:

```mermaid
sequenceDiagram
  participant H as Hub
  participant R as PixiJS renderer
  participant V as View Sprite
  participant C as Texture cache
  participant S as /bytes/
  H->>R: applied (hash of the asset is H2)
  R->>V: update(display, props, viewport, tools)
  V->>C: texture(H2)
  C-->>V: loading
  Note over V: keeps the texture of H1 (kept)
  C->>S: GET /bytes/H2 (signal, no credentials)
  alt 200, image, in the limits
    S-->>C: bytes
    C->>C: createImageBitmap, check sides and pixels
    C->>R: onChange(H2)
    R->>V: update (forced, same part)
    V->>C: texture(H2)
    C-->>V: ready
    R->>C: retain({H2}): unload H1
  else refused, 404, SVG, timeout
    C->>R: onError (one time), onChange(H2)
    R->>V: update (forced)
    C-->>V: failed
    Note over V: draws nothing
    R->>C: retain({H2}): unload H1
  else hash becomes H1 again
    H->>R: applied
    R->>V: update
    C-->>V: texture(H1) is ready
    R->>C: retain({H1}): abort H2
  else the page stops the renderer, or a new link
    R->>C: stop(): abort H2, unload H1
  end
```

React: `applied` → `useSyncExternalStore` → new tools (new `assets`) → the view draws `<img>` with the URL of `H2` → the browser keeps the picture of `H1` until `H2` loads, or fires `error` → the view draws nothing for this URL of this link.

## Container diagram

The set of containers does not change, and no relation changes: the labels "Gets page code and bytes [HTTP]" are of #897, and this change makes their first requests. The **component diagram of the page** changes one label: the view tools to the hub link "Send inputs [wishem]" becomes "Send inputs, read assets [wishem]". The package view gets the arrow `sample-product` → `renderer-pixi` (development). Task 6 runs `render.mjs` and looks at each theme.

## Examples

A React view:

```tsx
const Sprite = ({ image, wishem }: { image?: string; wishem: ViewTools }) => {
  const hash = wishem.assetComponent(image, 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2')?.fields[
    'fld_88820135-b958-4773-8066-73a2691fafa5'
  ]
  const url = wishem.bytesUrl(hash)
  const by = wishem.bytesUrl
  const [failed, setFailed] = useState<{ url: string | null; by: unknown }>()
  if (url === undefined || (failed?.url === url && failed.by === by)) return null
  return (
    <img
      src={url}
      alt=''
      style={{ display: 'block', position: 'relative', maxWidth: '100%' }}
      onError={(event) => {
        setFailed({ url: event.currentTarget.getAttribute('src'), by })
      }}
    />
  )
}
```

A PixiJS view:

```ts
update: (sprite, { image }, viewport, tools) => {
  const component = tools.assetComponent(image, IMAGE_TYPE)
  const state = tools.texture(component?.fields[IMAGE_BYTES_FIELD])
  if (state.status === 'loading') return
  sprite.visible = state.status === 'ready'
  sprite.texture = state.status === 'ready' ? state.texture : Texture.EMPTY
  sprite.position.set(0, 0)
  sprite.scale.set(
    state.status === 'ready' ?
      Math.min(1, viewport.width / state.texture.width, viewport.height / state.texture.height)
    : 1,
  )
}
```

`create` gives a sprite with `visible: false`. While the first texture loads, the sprite stays not visible. The renderer sets `visible = true` again after a failed update, so the view sets `visible` before a return in each state: in `loading`, `sprite.visible = sprite.texture !== Texture.EMPTY`.

Errors for `onError` (`console.error` by default): `The image sha256-… is not drawn: PixiJS cannot draw an SVG image. The React renderer can draw it.`; `The image sha256-… is not drawn: the status is 404`; `…: the image is 4097 pixels wide, and the limit is 4096`.

## UI

The look: an image at the top left of the product, with its own size, smaller when it does not fit. Options: (a) own size at the top left; (b) fill the viewport; (c) a position in the model. Chosen (a): the product has no component for a position, (b) makes a 2 by 2 image a wall of color, and (c) is a feature of its own.

```text
 React page / PixiJS page (640 x 360)     Stage / product page
 +-----------------------------+          +----------------+
 |[img]                        |          | color 320x180  |
 |       color                 |          +----------------+
 |                             |          Count 3
 +-----------------------------+          [img]
```

States: no asset, no image, or a disabled asset — nothing; first load — nothing (PixiJS) or the empty box of the browser (React); new version — the old picture until the new one is ready; failed — nothing, and a line in the console (the browser for React); link down — the last picture; `play` stopped — the zero state of the stage. Narrow: the image is at most as wide as its container. Keyboard: nothing to focus. The image is decorative (`alt=""`), because the model has no text for it. No UI of the workbench and no page of the style guide change.

## Failure Modes

Each load is a read and idempotent: a later use can load again.

| Failure                                             | Result                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| the field has no value, or the asset does not exist | nothing is drawn; no request; no error                                                      |
| the hash has no bytes (404)                         | React: nothing for this URL; PixiJS: `failed`, one error; a new link or use loads again     |
| the server answers 503 or 502                       | as for 404; no retry while the hash is in use                                               |
| the bytes are no image, or are too large            | D8                                                                                          |
| the link ends during a load                         | the request goes to the server, not through the link; it ends by itself                     |
| the server ends during a load                       | `failed`; the new link makes a new renderer and loads again                                 |
| the port of the new link                            | a new `bytesUrl`; React tries a failed URL again                                            |
| a view throws in `update`                           | the object is hidden; its uses stay; the next `update` tries again                          |
| a view calls `texture` later                        | it throws in the code of the view; no load                                                  |
| a view destroys a texture of the cache              | `failed`, one error, no loop; another view that used it draws nothing after its next update |
| the WebGL context is lost                           | PixiJS uploads the resources again: the bitmap stays in the source                          |
| two loads end in the opposite order                 | each entry has its own hash, so no result can replace a different one                       |
| a rewind removes the entry of a hash                | the hash that the state names is loaded; #897 gives the limits of old bytes                 |
| `stop` two times, `stop` in a load                  | nothing; abort                                                                              |

## Package Impact

| Package                                                                               | Change                                                                            | Public surface                                                                                                                       |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `sample-product`                                                                      | two types, IDs, `views/react/Sprite`, `views/pixi/Sprite`, dev dependencies       | four new IDs                                                                                                                         |
| `renderer-react`                                                                      | `bytes-url.ts`; `Renderer.tsx`, `view-tools.ts`                                   | two tools, stub argument, optional `bytesUrl` of the port; `ViewTools` has two more members: a hand-made object in a test needs them |
| `renderer-pixi`                                                                       | `image-loader.ts`, `texture-cache.ts`, `stub-tools.ts`; `renderer.ts`, `types.ts` | fourth argument; three types; stub                                                                                                   |
| `pixi-page`                                                                           | `views.ts`; `tests/sample-construct.ts`; specs                                    | none                                                                                                                                 |
| `three-renderers`                                                                     | `main.tsx`; tests                                                                 | none                                                                                                                                 |
| `agent`                                                                               | guide texts; query tests                                                          | guide text                                                                                                                           |
| `command`, `product-build`, `workbench-app`, `workbench-archive`, `construct-manager` | tests, READMEs, comments with counts                                              | none                                                                                                                                 |
| `workbench`, `workbench-app` (code)                                                   | none: the port of #897 arrives in the renderer                                    | none                                                                                                                                 |

Changesets: one for each distinct change (types of the sample; React tools; React view; texture cache; PixiJS tools; PixiJS view), and one combined patch for the packages that only depend on them. Find the dependents with `grep -l` in the `package.json` files.

## Issues of the same files

- **#900** (built after this change): reads the count lines, the guide texts, and the guide tests of `workbench-app`; uses the type `Image`. This change alters no workbench UI and no style guide.
- **#899** (Godot): uses the same types; `renderer-godot` has no view `Sprite`, and ignores the component type.
- **#911** is deferred: nothing is shaped around it. **#832, #945, #765, #775**: not done.
- **#943**: the label "Starts [child process, detached]" of `render.mjs` is not moved or corrected. **#979**: no shared behavior. **#1001** (a sidecar lost at the workbench start): no test of this change writes a sidecar during a start of the workbench.
- **#894**: this change answers its question 4 (the cache of a renderer): one cache for each PixiJS renderer, for the hashes in use; React uses the cache of the browser.

## The test guide

The results are the results after the change. On the base branch no page shows an image.

Setup, from the root of the worktree after a build of `@thrashplay/wishem-command`, `@thrashplay/wishem-workbench-app`, and `@thrashplay/wishem-product-build`:

```sh
R=$PWD; RAW=$R/nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
G=$(node -e "import('$R/nodejs/wishem/command/src/test/bytes-guide.ts').then(g=>{const f=g.makeFolders();g.writeProduct(f.product,g.H1,g.H2);g.writeMap(f.product);g.save(f.product+'/assets/ring.png',g.bytesOf(g.RING));g.writeBlob(f.product,g.H2,g.RING2);console.log(f.folder)})")
put() { node -e "import('$R/nodejs/wishem/command/src/test/bytes-guide.ts').then(g=>g.save('$G/product/assets/ring.png',g.bytesOf(g.$1)))"; }
VALUE() { echo "{\"type\":\"store/set-field\",\"payload\":{\"component\":\"c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a\",\"field\":\"fld_88820135-b958-4773-8066-73a2691fafa5\",\"value\":\"$1\"}}"; }
H1=sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228
H2=sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0
# A product folder whose asset has the bytes of a file, with no asset file. Prints the folder.
mk() { node -e "const b=require('fs').readFileSync('$1');const h='sha256-'+require('crypto').createHash('sha256').update(b).digest('hex');import('$R/nodejs/wishem/command/src/test/bytes-guide.ts').then(g=>{const f=g.makeFolders();g.writeProduct(f.product,h);g.writeBlob(f.product,h,b.toString('base64'));console.log(f.product)})"; }
construct() { node -e "import('$R/nodejs/wishem/three-renderers/src/sample-construct.ts').then(m=>m.startSampleConstruct({port:4750,paused:true,modelFolder:'$1'}))"; }
```

`RING` is 2 by 2, `RING2` is 3 by 1. In the steps, "2x2" is the `naturalWidth` and `naturalHeight` of the `img` in the developer tools, or the size of the picture of PixiJS.

1. `node nodejs/wishem/command/dist/cli.js start nodejs/wishem/sample-product/model --port 0` → `wishem: 4 component types, 1 entity`, no `warning`. Stop it.
2. Stage: `pnpm --filter @thrashplay/wishem-workbench-app start --model "$G/model" --product "$G/product" --product-scripts $R/nodejs/wishem/sample-product/scripts --product-views $R/nodejs/wishem/sample-product/views/react`. Open the page, press Run, then Pause. The stage shows the color, the count, and an image 2x2 whose `src` ends with `/constructs/play/bytes/<H1>`.
3. Keep the page open and `play` as it is. `node $RAW --once` and note `seq` as `SEQ`. `put RING2` → the stage shows 3x1 with no reload. The network tool shows one request for `H2`.
4. Undo: `node $RAW --once --send '{"type":"hub/rewind","payload":{"seq":SEQ}}'` → 2x2; `assets/ring.png` holds `RING` again.
5. Press Step, then `put RING2` (3x1), then press Step back → the count is the count before the tick, and the image is still 3x1 (a step back keeps the authored changes).
6. Press Stop → zero state. Press Run → 3x1.
7. Restart: stop the workbench with `Ctrl+C`, start it with the same command, and keep the page open. The page connects; start `play` → 3x1 with no reload.
8. Failed load: in the page, block the URL of `H1` in the network tool, then `put RING` → no image and no broken picture. Remove the block, `put RING2` → 3x1, `put RING` → no image (the same URL on the same link). Press Stop, Run → 2x2. Stop the workbench.
9. `construct "$G/product"`, then `pnpm --filter @thrashplay/wishem-three-renderers react-page` and `pnpm --filter @thrashplay/wishem-pixi-page start`. Both pages show 2x2 (`#c8a028`) at the top left of the color.
10. `node $RAW --url ws://127.0.0.1:4750/link --once --send "$(VALUE $H2)"` → both pages show 3x1 (`#2850c8`) with no reload. With `VALUE $H1` → 2x2, and with `VALUE $H2` → 3x1.
11. Stop the sample construct → both pages keep 3x1. Start it again → both connect and show 2x2 (the model folder holds `H1`).
12. SVG: `printf '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><style>rect{fill:#0a0}</style><rect width="20" height="20"/><script>alert(1)</script></svg>' > $G/a.svg`, and `construct "$(mk $G/a.svg)"` in place of the construct of step 9. The React page shows a green square and no alert. The PixiJS page shows no image, and its console has one line `PixiJS cannot draw an SVG image`; the color stays.
13. Limit: `node -e "import('$R/nodejs/wishem/command/src/test/bytes-guide.ts').then(g=>{const b=g.bytesOf(g.RING);b.writeUInt32BE(4097,16);require('fs').writeFileSync('$G/wide.png',b)})"`, and `construct "$(mk $G/wide.png)"`. The PixiJS page has one console line `the image is 4097 pixels wide, and the limit is 4096`, sends no request for the hash, and the color stays. The React page shows no image.
14. Product build: `pnpm --filter @thrashplay/wishem-workbench exec wishem build --product "$G/product" --out "$G/out" --product-views $R/nodejs/wishem/sample-product/views/react`, `node "$G/out/run.mjs" --port 4760`; the page shows 2x2 (after step 8 the file is `RING`). Stop it, start it again → 2x2 with no reload.

Automated:

| Steps        | Test file                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1            | `command/src/cli.test.ts`, `sample-product/src/root-entry.test.ts`                                                                                       |
| 2–6          | `workbench-app/tests/images.guide.spec.ts` (browser; the server `--bytes` of #897)                                                                       |
| 7            | `workbench-app/src/start.images.guide.test.ts` (two starts on one port; a `connectLink` client of the stage link draws with the React renderer in jsdom) |
| 8            | `sample-product/views/react/Sprite.test.tsx`, `workbench-app/tests/images.guide.spec.ts` (a blocked route)                                               |
| 9–12, React  | `three-renderers/tests/images.guide.ui.test.ts`                                                                                                          |
| 9–13, PixiJS | `pixi-page/tests/images.guide.spec.ts` (pixels: first, new version, rewind, construct stopped, new link, SVG, wide image)                                |
| 13           | `renderer-pixi/src/image-loader.test.ts`, `texture-cache.test.ts` (each limit)                                                                           |
| 14           | `product-build/tests/images.page.ui.test.ts`                                                                                                             |

Only a person checks that a change shows no empty frame (steps 3 and 10); the PixiJS part of it is tested with a load that the test holds.

## Limits of the result

- PixiJS draws no SVG image, and no image above 32 MiB, 4096 pixels of a side, or the total of D8.
- A failed image stays failed while it is in use on one link. A change of the hash, or a new link, loads again.
- After a new link, PixiJS shows no image until the first load ends. The HTTP cache of #897 makes this short.
- A person gets an image in a product only with a file, a tool, or an agent until #900.
- Over a link, each event of the store gives each view new tools, as on `main` for `assets` of the part; a `memo` of a view that depends on `wishem` does not save work there.
- A view with an image gets no text alternative.
- A view can hide its own objects after `failed`; the renderer does not force it.

## Risks / Trade-offs

- A view that keeps a texture object after its use: the texture is unloaded, not destroyed, so PixiJS uploads it again. The limits do not count it. Views are trusted code (#911).
- The count of uses by set is correct only when a view asks in each `update`. A view that asks one time and keeps the texture gets it released at the next `sync`. The guide says it.
- The forced `sync` runs each view. With many components a load costs one full update, as each store event does.
- Counts in tests and documents: a missed place fails a test or stays wrong in a document. Task 1 searches with `grep`.

## Migration Plan

None. A product with no `Sprite` looks as before. A PixiJS view with three parameters works with no change.

## Blueprint changes

`docs/architecture/README.md`: the rows Page, PixiJS page, React page, Product page (draw images, load bytes), the component rows Renderer and Stage, the package row `sample-product`. `components-page-*.svg` and `packages-*.svg` again. `nodejs/wishem/CLAUDE.md` line 14 and `docs/concepts.md`, `docs/glossary.md`.

## Open Questions

None.

## Follow-up

- Comment on #894: the answer to question 4. Comment on #899: the types and the four IDs. Comment on #900: `Image` of the sample, the changed count lines, and that the stage shows an import at once.
- Comment on #765: two pages use one exact glob of the sample product.

## Probes

Run with Node 26, pixi.js 8.23.0, React 19 and jsdom:

- React memo: same `assets` and port → 1 draw; a new `assets` list → 2; a new port → 3.
- `<img>` hidden by a DOM change in `onError` stays hidden after a new URL (a bug); the state with the URL and the port does not: failure of `/2` → nothing, `/1` → drawn in a new `img`, `/2` with the same function → nothing, `/2` with a new function → drawn. With no failure a new `src` keeps the same element.
- PixiJS: `source.unload()` emits `unload` one time, empties the data of the graphics card, keeps the resource, and destroys neither source nor texture. `destroy({ children: true })` of a container destroys no texture; `destroy(true)` destroys texture and source. A destroyed sprite leaves a second sprite with the same texture correct. A new texture changes the size of a sprite that has a set size. A source of 0 by 0 throws nothing, so the side check needs the lower limit 1.

**Not probed**, because they need a real WebGL context or a browser: that `unload()` frees the texture of the graphics card and that a later use uploads it again; that `createImageBitmap` rejects bytes that are no image and what it does with SVG; that Vite bundles one copy of `pixi.js`; that an image with transparency has the colors that `Assets.load` gives. They are step 6.1 of the tasks, in the Playwright image. When one differs, stop and report it.
