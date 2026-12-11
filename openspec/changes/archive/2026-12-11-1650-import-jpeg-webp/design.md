# Design

## Context

The import of `workbench-app` has two halves:

- The page: `ImportControls` (the button and the results), `useFileDrop`, `createImportQueue` (`src/tools/import-queue.ts`), `useImport` (`src/tools/use-import.ts`), `fileProblem` and `uploadPng` (`src/tools/upload.ts`), and `importTarget` (`src/tools/import-type.ts`). The page checks `file.type === 'image/png'`, which the browser takes from the file name. It finds the first `bytes` field that accepts `image/png`.
- The route: `createImportHandler` (`scripts/import-bytes.ts`) answers `POST /import`. It accepts only `Content-Type: image/png`, and only a body that `describeBytes` of `host-nodejs` gives as `image/png`.

`describeBytes` already gives `image/jpeg` and `image/webp` from the bytes, with the width and the height. `extensionOf` of `host-nodejs` already gives `.jpg` and `.webp`. The bytes server sends the media type of the entry as `Content-Type`. The static server of a build already serves `.jpg`, `.jpeg`, and `.webp`. The image loader of `renderer-pixi` accepts each `image/*` type except SVG. The type `Image` of a new project (`workbench-archive/src/launcher/new-project.ts`) accepts `image/*`. The store refuses a `bytes` value whose media type the field does not accept (`core/src/byte-index.ts`).

## Goals / Non-Goals

Goals:

- Import a PNG, a JPEG, and a WebP file. The media type comes from the bytes.
- Put the file in a field that accepts its media type. A refusal names the import types that the product accepts.
- Keep each limit of the size, of the count, and of the time.

Non-goals:

- GIF, SVG, audio (#1448), and sprite sheets.
- A change of the type `Image` of a new project, or of the sample product.
- The Godot application (new Godot features are paused).

## Decisions

### D1: The import types and the media type of a file

The import types are `image/png`, `image/jpeg`, and `image/webp`, in this order. The page reads the first 12 bytes of each file (`file.slice(0, 12).arrayBuffer()`) and finds the media type from the signature:

| Media type   | Signature                                                    |
| ------------ | ------------------------------------------------------------ |
| `image/png`  | `89 50 4E 47 0D 0A 1A 0A`                                    |
| `image/jpeg` | `FF D8 FF`                                                   |
| `image/webp` | `52 49 46 46` (`RIFF`), 4 bytes, then `57 45 42 50` (`WEBP`) |

Other bytes have no import type. A head shorter than a signature does not match that signature: a head of fewer than 3 bytes gives `undefined`, a JPEG head of 3 to 11 bytes gives `image/jpeg`, and a head of fewer than 12 bytes gives no `image/webp`. The page ignores `file.type` and the name. A read that throws gives the result `The workbench did not import the file.`

### D2: The target of a file

`importTypes(definitions)` gives the import types, in the order of D1, that at least one `bytes` field of the definitions accepts (`acceptsMediaType`). `importTarget(definitions, mediaType)` gives the first definition, in the order of the definitions, with a `bytes` field that accepts `mediaType`, and its first such field. A product with `image/*` accepts all three types. A product whose only image field accepts `image/png` accepts only `image/png`.

### D3: The checks of the page and their texts

The page checks each file in this order. The first failure is the result, and the page sends no request:

1. `fileProblem(file)`: an empty file (`The file is empty.`) or more than 32 MiB (`The file has more than 32 MiB.`). It does not check the type.
2. `precheck()`: `importTypes` is empty: `The product has no component type for images. Make the wish "Add an image type for PNG, JPEG, and WebP files", and then import the file again.` No input port: the text of `not-running`.
3. The media type of D1 is missing, or `importTarget` gives no target: `The product imports only <list> files.` The list is `importTypes` of the product, joined as `image/png`, `image/png and image/webp`, or `image/png, image/jpeg, and image/webp`.

The page then posts the file with `Content-Type: <media type>`. A 415 answer gives `The file is not a PNG, JPEG, or WebP image, or the image is too large.`

### D4: The route accepts the three types

`createImportHandler` accepts a `Content-Type` that is one of the import types, with no parameter. Each other value gets 415 with `{ "error": "Use Content-Type image/png, image/jpeg, or image/webp" }`. The body is correct when `describeBytes(body).mediaType` is equal to the `Content-Type` of the request, and the width and the height are in the limits of today (1 to 16384 on a side, at most 67108864 pixels). Each other body gets 415 with `{ "error": "The body is not an image of the type of the request" }`. The order of the checks before the body does not change. `stemOf` removes one last `.png`, `.jpg`, `.jpeg`, or `.webp` in any case, and nothing else.

A body of `image/webp` that `image-size` reads has a width and a height. `describeBytes` checks no signature for WebP, but the page sends `image/webp` only after the `RIFF....WEBP` signature of D1, and the route compares the media type with the request.

### D5: The controls

The button `Import PNG` becomes `Import images`. The file input gets `accept='image/png,image/jpeg,image/webp'`. The overlay text, the result states, and the roles do not change. `uploadPng` becomes `uploadImage(file, mediaType, options)`.

### D6: The type `Image` of a new project stays

`accept: ["image/*"]` already accepts the three import types, so acceptance criteria 1 and 2 need no change of the template. The limit to three types comes from the import (D1), so a GIF file gets the text of D3 step 3 with the list of the three types (criterion 4). A product with a field that accepts only `image/png` gets `The product imports only image/png files.` for a JPEG file (criterion 5).

### D7: The renderers need no code

The stage of the workbench and the page of a build draw an asset with an `img` element whose URL is a bytes URL. The bytes server and the static server of a build send `image/jpeg` and `image/webp`. The browser draws them. `renderer-react` has no code that reads a media type. The image loader of `renderer-pixi` accepts each `image/*` type except SVG. The change adds tests, not code: a Playwright guide test of the stage, a test of the bytes of a build, and a test of the PixiJS loader.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private). The exports are internal to the package.

```ts
// src/tools/import-type.ts
export const IMPORT_TYPES: readonly ['image/png', 'image/jpeg', 'image/webp']
export type ImportType = (typeof IMPORT_TYPES)[number]
export const mediaTypeOf: (head: Uint8Array) => ImportType | undefined
export const importTypes: (definitions: readonly ComponentTypeDefinition[]) => ImportType[]
export const importTarget: (
  definitions: readonly ComponentTypeDefinition[],
  mediaType: ImportType,
) => ImportTarget | undefined
export const typesText: (types: readonly ImportType[]) => string // 'image/png, image/jpeg, and image/webp'

// src/tools/upload.ts
export const fileProblem: (file: File) => string | undefined // empty and size only
export const uploadImage: (file: File, mediaType: ImportType, options?: UploadOptions) => Promise<UploadResult>

// src/tools/import-queue.ts
export interface ImportQueueOptions {
  precheck: () => string | undefined
  /** The media type of the file, or a text: the file fails with no upload. */
  classify: (file: File) => Promise<{ ok: true; mediaType: ImportType } | { ok: false; text: string }>
  upload: (file: File, mediaType: ImportType, signal: AbortSignal) => Promise<UploadResult>
  addAsset: (hash: string, mediaType: ImportType) => Promise<{ ok: true } | { ok: false; text: string }>
  onState: (state: ImportState) => void
}

// scripts/import-bytes.ts
export const stemOf: (name: string) => string | undefined // exported for its test
```

`classify` of `useImport` reads the head of the file (D1), then finds the target (D2), and keeps the target for `addAsset`.

## The flow

```mermaid
sequenceDiagram
  participant D as Designer
  participant P as Page (useImport)
  participant R as Route POST /import
  participant B as Byte storage
  participant H as Hub (store)
  D->>P: drops gold.jpg
  P->>P: fileProblem, precheck
  P->>P: read 12 bytes: image/jpeg, importTarget
  alt no type or no target
    P-->>D: The product imports only <list> files.
  else
    P->>R: POST /import?name=gold.jpg, Content-Type image/jpeg
    R->>R: describeBytes: image/jpeg, 8 by 8
    alt other type or too large
      R-->>P: 415
      P-->>D: The file is not a PNG, JPEG, or WebP image, ...
    else
      R->>B: put(bytes, name gold)
      R-->>P: 200 { hash, entry }
      P->>H: product/add-asset (target type, field: hash)
      H-->>P: outcome
      P-->>D: Imported
    end
  end
```

## Failure modes

| Failure                                                  | Behavior                                                               | Recovery                   |
| -------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------- |
| The read of the head throws                              | Result `The workbench did not import the file.`; no request            | The designer imports again |
| The name says `.png`, the bytes are JPEG                 | The page posts `image/jpeg`; the asset holds `image/jpeg`              | None needed                |
| A client posts JPEG bytes with `Content-Type: image/png` | 415; nothing stored                                                    | The page never does this   |
| The definitions change between the check and `add-asset` | The store refuses the value; `The asset is not added.` and the problem | Import again               |
| The same file two times                                  | Two assets, one blob, one asset file (as for PNG)                      | Idempotent route           |

## Examples

Each result is the result after the change.

```text
# A new project: drop gold.jpg, gold.webp, and photo.png (JPEG bytes)
gold.jpg     Imported
gold.webp    Imported
photo.png    Imported          # entry: image/jpeg, asset file assets/photo.jpg

# A new project: drop ring.gif
ring.gif     The product imports only image/png, image/jpeg, and image/webp files.

# A product whose type Icon accepts only image/png: drop gold.jpg
gold.jpg     The product imports only image/png files.
```

```text
POST /import?name=gold.jpg  Content-Type: image/jpeg  Origin: <page>   (8 by 8 JPEG)
200 {"hash":"sha256-…","entry":{"mediaType":"image/jpeg","size":<size>,"width":8,"height":8}}

POST /import?name=gold.jpg  Content-Type: image/png   (the same JPEG bytes)
415 {"error":"The body is not an image of the type of the request"}

POST /import?name=x.gif  Content-Type: image/gif
415 {"error":"Use Content-Type image/png, image/jpeg, or image/webp"}
```

## UI

The look does not change. The only visible change is text: the button `Import images` (maker variant), and the new result texts of D3 in `danger-text`. No new component and no new token.

```text
Assets (2)
[ Import images ]
gold.jpg   Imported
ring.gif   The product imports only image/png, image/jpeg, and image/webp files.
[ Clear results ]
```

The style guide specimens of the import controls show the new button text and a failed result with the new text. The screenshots of the groups that show the import controls change. Keyboard, focus, narrow viewport, and the `status` element do not change. After `Clear results`, the focus goes to `Import images`.

## Package Impact

| Package                              | Published | Bump  | Why                                                           |
| ------------------------------------ | --------- | ----- | ------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | private   | minor | The route and the page import JPEG and WebP; the button text  |
| `@thrashplay/wishem-product-build`   | private   | patch | Tests of JPEG and WebP bytes, and the test helper of an asset |
| `@thrashplay/wishem-renderer-pixi`   | private   | patch | Tests of JPEG and WebP bytes                                  |
| Each dependent of the three packages | private   | patch | The same change across packages                               |

The gate (`checkChangesets` of `docs/flow-scripts/review-gate.mjs`) requires a changeset for each package with a changed file that is not `.md`, and for each package that depends on one. Find the set with `withDependents` of `docs/flow-scripts/check-change.mjs`. At the base of the plan, the dependents of `workbench-app` are `@thrashplay/wishem`, `wishem-docs-check`, and `wishem-three-renderers`. The dependents of `product-build` and `renderer-pixi` are `@thrashplay/wishem`, `wishem-agent`, `wishem-bench`, `wishem-command`, `wishem-construct-manager`, `wishem-docs-check`, `wishem-pixi-page`, `wishem-renderer-godot`, `wishem-sample-product`, `wishem-three-renderers`, `wishem-workbench`, and `wishem-workbench-app`.

## Rules of the tests

- Each test with real processes or a browser keeps each time limit at 3 times the expected time.
- Each wait has its own time limit, and that limit is less than the time limit of the test.
- No process stays after a pass or a failure. An `afterEach` or a `finally` stops the workbench of each new project and of the copy of the sample product, and each build that the test runs.
- The test runs 5 times, and the report has the result line of each run.
- The byte fixtures of Task 4 are real images, made one time with a canvas of Chromium (`toBlob` with `image/jpeg` quality 1 and `image/webp` quality 1): `tests/fixtures/image-types/gold.jpg` and `gold.webp`, 8 by 8 pixels of one colour (`#c8a030`), and `gold-2.jpg`, 16 by 16 pixels of one colour (`#3080c8`). `gold-2.jpg` has bytes that no other fixture has. A pixel check of a JPEG accepts a difference of 12 in each channel.
- A unit test of the media type uses header bytes; it needs no real image.
- A server that a test starts uses port 0.

## The test guide

Each result is the result after the change.

### Step 1: a JPEG and a WebP file in a new project

1. Run `wishem new` in an empty folder, and start `wishem workbench` in it (see "What you need" of the milestone guide).
2. Open the page. Drop `nodejs/wishem/workbench-app/tests/fixtures/image-types/gold.jpg` and `gold.webp` on the page.
3. Result: two results `Imported`. The assets section shows two assets with a gold thumbnail. `product/model/assets/` holds `gold.jpg` and `gold.webp`.
4. Copy `gold-2.jpg` (bytes that no earlier step imported) to `/tmp/x.png` and drop `/tmp/x.png`. Result: `Imported`, and the folder holds `assets/x.jpg`.
5. Drop a GIF file (`printf 'GIF89a\001\000\001\000\000\000\000;' > /tmp/ring.gif`). Result: `The product imports only image/png, image/jpeg, and image/webp files.`

### Step 2: a product that accepts only PNG

1. Run `wishem new` in a second empty folder. Before you import a file, change `"accept": ["image/*"]` of the type `Image` to `["image/png"]` and save. Start `wishem workbench` in the folder and open the page.
2. Drop `gold.jpg`. Result: `The product imports only image/png files.`, and `product/model/assets/` and `.wishem/blobs/` have no new file.

### Step 3: the stage and a build

1. Copy `nodejs/wishem/sample-product` to a temporary folder. Add the entity of `nodejs/wishem/workbench-app/tests/fixtures/type-panel/entity.json` (a `Sprite` component with no value) to `entities` of `model/state.json` in the copy, because the sample product has no entity with a `Sprite` component. Start the workbench on the copy.
2. Drop `gold.jpg`. Select the new asset in the field `image` of the `Sprite` component of the new entity in the inspector. Press `Run`. Result: the stage draws a gold square.
3. Build the copy with `wishem build`, run the build, and open its page. Result: the page draws the gold square, and `curl -sI <url of the bytes>` gives `Content-Type: image/jpeg`.

Steps 1, 2, and 3.2 are the Playwright guide test of Task 4. Step 3.3 is the build test of Task 4 (with no browser). The build test checks the `Content-Type` and the bytes. The check "the page draws the gold square" of Step 3.3 is a manual step of the gate runner. The reason: the page of a build draws the asset with the same `img` element and a bytes URL as the stage, and Step 3.2 automates that drawing.

## Risks / Trade-offs

- A JPEG is lossy, so a pixel check needs a margin (see "Rules of the tests").
- `describeBytes` checks no signature for WebP. The route compares the type with the request, and the page checks the signature first.

## Migration Plan

None. Existing projects keep their types. An asset of a PNG file does not change.

## Follow-up

None.
