# Design

## Context

See proposal.md "Why". The current state on `main`:

- `host-nodejs/src/describe-bytes.ts` gives the entry of bytes. A PNG, JPEG, GIF, WebP, or SVG image gets its media type from its bytes. Other bytes get the media type of the writer, then of the extension (`.wav`, `.ogg`, `.mp3` are known), then `application/octet-stream`. No audio type comes from the bytes.
- `host-nodejs/src/asset-files.ts` already maps `audio/wav`, `audio/ogg`, and `audio/mpeg` to `.wav`, `.ogg`, and `.mp3`. The byte index of `core` keeps any normalized media type and the size. The bytes handler serves `/bytes/<hash>` with the media type of the entry, in the workbench and in a build.
- `workbench-app/src/tools/import-type.ts` holds `IMPORT_TYPES` (`image/png`, `image/jpeg`, `image/webp`) and `mediaTypeOf(head)`. The route `workbench-app/scripts/import-bytes.ts` refuses a body with no picture size. The page (`use-import.ts`, `upload.ts`, `ImportControls.tsx`) has image texts and the button `Import images`.
- A new project (`workbench-archive/src/launcher/new-project.ts`) has the types `Image` and `Position`. The workbench has no editor that adds a component type by hand.
- `agent/prompt/system.md` and `agent/guide/assets.md` say that the import accepts only PNG files.
- The assets section takes the thumbnail hash only from a `bytes` field that accepts an image (`assetImageHash`). An asset with no such field shows the thumbnail text `no image`.

## Goals / Non-Goals

**Goals:**

- An OGG, MP3, or WAV file becomes an asset by the drop and by the button, in the workbench and in a build.
- A designer can import a sound by hand in a new project, with no wish.

**Non-Goals:**

- No sound output, no player of audio in the workbench, and no audio thumbnail or waveform.
- No duration or sample rate in the entry. The entry has the media type and the size only.
- No change to the sample product. Its types stay as they are.
- No editor of component types.

## Decisions

### D1: The audio signatures live in `core`

`core/src/media-types.ts` gets `AUDIO_MEDIA_TYPES` and `audioMediaTypeOf(head)`. Both the byte store (Node.js) and the page (browser) need the same rule, and `core` runs in both. The function reads at most the first 12 bytes:

| Media type   | Signature                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------- |
| `audio/ogg`  | `4F 67 67 53` (`OggS`) at byte 0                                                            |
| `audio/wav`  | `RIFF` at byte 0 and `WAVE` at byte 8                                                       |
| `audio/mpeg` | `ID3` at byte 0, or byte 0 `FF` and byte 1 with the bits `111vv01p`, where `vv` is not `01` |

The MPEG rule accepts only layer III (`01` in bits 2–1), so a JPEG (`FF D8`) never matches. An Ogg file that holds video also gets `audio/ogg`; see "Risks / Trade-offs".

Alternative: two copies of the table, in `host-nodejs` and in `workbench-app`. Rejected: the two copies can disagree, and the route compares the type of the page with the type of the store.

### D2: The entry of audio bytes

`describeBytes` checks, in this order: an image signature (no change), then `audioMediaTypeOf`, then SVG, then the writer, then the extension. An audio signature gives `{ mediaType, size }`. The audio type of the bytes is stronger than the media type of the writer and of the extension. Bytes with no audio signature keep the current rules, so the scenario "Audio" of `wishem/host-nodejs/byte-storage` (bytes that are not an image with `Audio/WAV` from the writer) stays true.

### D3: The import route

`IMPORT_TYPES` becomes the image types followed by `AUDIO_MEDIA_TYPES`. The route:

- Takes each of the six types in `Content-Type`. The 415 text lists the six types: `Use Content-Type image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, or audio/wav`. The route makes this text from `IMPORT_TYPES`.
- After the body: for an image type, it keeps the current check (the media type of the store and the picture limits) and its text. For an audio type, it checks only that `describeBytes(body).mediaType` is the type of the request. Otherwise the answer is 415 with `The body is not an audio file of the type of the request`.
- Removes a last `.ogg`, `.mp3`, or `.wav` from the stem, as for `.png`, `.jpg`, `.jpeg`, and `.webp`.
- Keeps the size limit of 32 MiB, the time limit, and the limit of two imports for each type.

A PNG with the name `x.ogg` and `Content-Type: audio/ogg` gets 415.

Decision (the reading of acceptance test 2 of #1448, "A PNG file with the name x.ogg is refused"): only the route refuses this file. The page finds the type of a file from its bytes and never from its name (D4). It sends the PNG as `image/png`, and a product with an image type imports it as an image asset `x`. This is the current rule of `main`: `x.png` with the bytes of a JPEG is imported as a JPEG. The page refuses the file when the product has only a sound type (the message of the list). The route test and step 8 of the test guide cover the refusal. No owner rule is broken, so no Question issue is made.

### D4: The page

- `mediaTypeOf(head)` returns an image type or `audioMediaTypeOf(head)`.
- `ImportControls`: the button is `Import files`. The file input has `accept` equal to `IMPORT_TYPES.join(',')`.
- `upload.ts`: `uploadImage` becomes `uploadFile`. The 415 text is `The file is not a PNG, JPEG, WebP, OGG, MP3, or WAV file of its type, or the image is too large.` The limit and its text `The file has more than 32 MiB.` do not change.
- `use-import.ts`: the precheck gives the message of no type when no `bytes` field accepts an import type. The `classify` step gives, in this order: the message of no image type for an image file when no field accepts an image import type; the message of no sound type for an audio file when no field accepts an audio import type; else the text `The product imports only <list> files.` when no field accepts the media type. `import-type.ts` holds the three texts and a function that selects one (see "Interfaces"). The texts are in the spec requirement "The messages of a missing type". The `<list>` holds each import type that a field of the product accepts, in the order of `IMPORT_TYPES`, for all fields of all types, and not only the kind (image or audio) of the file. A new project (`Image` with `image/*`, `Sound` with `audio/*`) gives the six types. A product with `Image` (`image/*`) and `Sound` (`audio/wav`) gives `image/png, image/jpeg, image/webp, and audio/wav`.

### D5: The type `Sound` of a new project

`new-project.ts` writes a definition file next to `Image` and `Position`:

```json
{
  "id": "ct_3f09edcf-81a0-4b72-b545-db40349ef241",
  "label": "Sound",
  "fields": [
    { "id": "fld_9c718d76-616e-439c-bb2a-199e9b2bfef6", "label": "bytes", "type": "bytes", "accept": ["audio/*"] }
  ]
}
```

Reason: the owner wants each feature to work by hand and by a wish. The workbench has no editor of types, so with no default type a designer needs a wish before the first sound. The type `Image` of a new project is the model. The wish path stays: the message of no sound type names a wish, and the agent knows how to make the type (D7).

Alternative: the import adds a type `Sound` by itself when no type accepts the file. Rejected: an import that changes the definitions is a surprise, and the image import does not do it.

### D6: The assets section and the build

No code change. An asset of the type `Sound` has no field that accepts an image, so `assetImageHash` gives no hash, and the list shows the label from the asset file name (`theme` for `assets/theme.ogg`) and the thumbnail text `no image`. A build copies `model/` with the asset files, writes `bytes/<hash>` for each other hash, and serves `/bytes/<hash>` with the media type of the entry. The tests of Task 5 and Task 4 prove both.

### D7: The agent

`agent/prompt/system.md` (the import line) and the section "Files of the designer" of `agent/guide/assets.md` say:

- The import accepts `image/png`, `image/jpeg`, `image/webp`, `audio/ogg`, `audio/mpeg`, and `audio/wav`. Other files (for example FLAC or a video) cannot be imported: say so, do not tell the designer to import them, and add no type for them.
- An imported file becomes an asset of the first component type with a `bytes` field that accepts its media type. A new project has the type `Sound` (`audio/*`). When the product has no such type and the wish needs a sound of the designer, add a component type with a `bytes` field that accepts `audio/*`, and tell the designer to import the file with the drop or the button `Import files`.

The test of the agent reads both files: no text says "only PNG", and each media type of the import part is one of the six or `audio/*`.

### D8: The audio fixtures

Each audio file of a test is new. A test makes it at run time; no audio file is committed.

- WAV: a 16-bit PCM file with a header of 44 bytes and a sine tone, written by test code.
- OGG Vorbis and MP3: the dev dependency `wasm-media-encoders` (0.7.0, MIT, WebAssembly, no install script; its `wasm/mp3.wasm` holds the LAME encoder under the LGPL; the package is a dev dependency of tests, and no build or archive ships it; it adds the transitive dependency `@swc/helpers`) encodes a generated signal. A probe on Node.js 26 made a 60-second stereo noise OGG of 3.16 MB in 2.3 s, and an MP3 of 2.4 MB in 3 s.
- The size of an OGG file comes from its length: the helper encodes one-second blocks of seeded noise and stops at the first size at or above the target. The 1.6 MB and 3.5 MB files of the issue use the targets `1_600_000` and `3_500_000`.

The helpers `makeAudioFile(kind, minBytes)` and `writeAudioFiles(folder)` are in `workbench-app/src/test/audio-files.ts`. `host-nodejs` and `product-build` tests make their own small files with `wasm-media-encoders` and the WAV writer. The version goes into the catalog of `pnpm-workspace.yaml`.

## Interfaces

`core` (`src/media-types.ts`, exported from `src/index.ts`):

```ts
export const AUDIO_MEDIA_TYPES: readonly ['audio/ogg', 'audio/mpeg', 'audio/wav']
export type AudioMediaType = (typeof AUDIO_MEDIA_TYPES)[number]
/** The audio media type of the first bytes of a file (12 bytes are enough), or `undefined`. */
export const audioMediaTypeOf: (head: Uint8Array) => AudioMediaType | undefined
```

`workbench-app` (`src/tools/import-type.ts`, `src/tools/upload.ts`, `src/test/audio-files.ts`):

```ts
export const IMPORT_TYPES: readonly ['image/png', 'image/jpeg', 'image/webp', 'audio/ogg', 'audio/mpeg', 'audio/wav']
export type ImportType = (typeof IMPORT_TYPES)[number]
export const isAudioImport: (mediaType: ImportType) => boolean
/** The text of a file that no field accepts (D4), or `undefined` when a field accepts it. */
export const refusalText: (
  definitions: readonly ComponentTypeDefinition[],
  mediaType: ImportType | undefined,
) => string | undefined
export const NO_TYPE_TEXT: string
export const uploadFile: (file: File, mediaType: ImportType, options?: UploadOptions) => Promise<UploadResult>
export const makeAudioFile: (kind: 'ogg' | 'mp3' | 'wav', minBytes: number) => Promise<Uint8Array>
/** Writes theme.ogg (1 600 000 bytes or more), battle.ogg (3 500 000 or more), step.mp3, coin.wav, and x.ogg (a PNG) into `folder`. */
export const writeAudioFiles: (folder: string) => Promise<void>
```

`describeBytes`, `createImportHandler`, and `importTarget` keep their signatures.

## The flow of an audio import

```mermaid
sequenceDiagram
  participant D as Designer
  participant P as Page
  participant R as POST /import
  participant S as Byte store
  participant H as Hub
  D->>P: drop theme.ogg
  P->>P: first 12 bytes give audio/ogg; a Sound type accepts it
  alt no field accepts audio
    P-->>D: message of no sound type (no request)
  end
  P->>R: bytes, Content-Type audio/ogg, name=theme.ogg
  R->>R: describeBytes gives audio/ogg?
  alt other type
    R-->>P: 415 The body is not an audio file of the type of the request
  end
  R->>S: put(bytes, name "theme")
  S->>H: product-bytes/add {hash, audio/ogg, size}
  R-->>P: 200 {hash, entry}
  P->>H: product/add-asset (Sound, bytes = hash)
  H-->>P: ok; assets section shows "theme", no image
```

## Failure Modes

| Failure                                    | Behavior                                                      | Recovery                          |
| ------------------------------------------ | ------------------------------------------------------------- | --------------------------------- |
| Bytes of a different type than the request | 415, nothing stored                                           | The page shows the 415 text       |
| Body above 32 MiB                          | Page: no request. Route: 413                                  | The designer makes a smaller file |
| Upload stops or the process ends           | 408, or the text of the ended connection, as for images       | Import again                      |
| Store refuses `product/add-asset`          | Result `The asset is not added.`; the blob and the entry stay | Import again: same hash, no add   |
| The same audio file two times              | Same hash, no second `product-bytes/add`, a second asset      | None needed                       |

`put` is idempotent for each hash. `product/add-asset` is not: each import adds one asset, as for images.

## Examples

A request and its answer:

```
POST /import?name=theme.ogg
Content-Type: audio/ogg
Origin: http://127.0.0.1:4797
(1 612 345 bytes of an OGG Vorbis file)

200 {"hash":"sha256-6f1c…","entry":{"mediaType":"audio/ogg","size":1612345}}
```

An error:

```
POST /import?name=x.ogg
Content-Type: audio/ogg
(the 75 bytes of RING, a PNG)

415 {"error":"The body is not an audio file of the type of the request"}
```

## UI

The look does not change. Two texts change: the button `Import images` becomes `Import files`, and the 415 text of the page names the six file types. The file input offers the six types. No new component, token, or state. The style guide specimens of the assets section (`AssetSpecimens.tsx`, `Narrow.tsx`) show the new button text, and `tests/style-guide.spec.ts` reads it. The screenshot baselines with the button change; the task takes them from the CI run of its pull request. Keyboard, focus, and narrow width do not change.

## Package Impact

| Package             | Published | Bump  | Why                                                                   |
| ------------------- | --------- | ----- | --------------------------------------------------------------------- |
| `core`              | private   | minor | `AUDIO_MEDIA_TYPES` and `audioMediaTypeOf`.                           |
| `host-nodejs`       | private   | minor | The entry of OGG, MP3, and WAV bytes comes from the bytes.            |
| `workbench-app`     | private   | minor | The route and the page import audio files; the button `Import files`. |
| `workbench-archive` | private   | minor | A new project has the type `Sound`.                                   |
| `agent`             | private   | patch | The prompt and the topic `assets` name the six import types.          |
| `product-build`     | private   | none  | A test only.                                                          |

The gate runner adds each dependent that `check-change.mjs` names. No breaking change.

## Architecture

No new package, process, store, or dependency between packages. A dev dependency is not an edge of the package view. The C4 levels do not change. `docs/concepts.md`, `docs/glossary.md`, `docs/designer-guide.md` (the text `1 component type, 0 entities` at line 125 and the button text at line 272), `docs/milestones/assets.md` (the button text), `docs/milestones/manual-game-creation-r1.md` (lines 352 and 357: the same texts as lines 170 and 196 of `import-image-types.guide.spec.ts`), and the README of `workbench-app` name the six import types and the type `Sound` of a new project.

## Tests and fixtures

Each test with a browser or a real process keeps the margin rule: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, the `finally` block stops each process. The implementer runs each new or changed test of this kind 5 times (3 plain, 2 with `under-load.mjs`) and reports the 5 result lines.

- `core/src/media-types.test.ts`: each row of D1, the near misses of the spec (`RIFF….AVI `, `FF FE`, `FF EA`, `Ogg`), a JPEG head, and an empty head.
- `host-nodejs/src/describe-bytes.test.ts`, `byte-store.test.ts`, `model-bytes.test.ts`: the scenarios of the requirement "The entry of an audio file comes from its bytes", with real OGG, MP3, and WAV files.
- `workbench-app/src/import-bytes.test.ts` and `import-bytes.limits.test.ts`: the audio scenarios of the route, with the files of 1.6 MB and 3.5 MB.
- `workbench-app/src/tools/import-type.test.ts`, `upload.test.ts`, `ProductTool.import.test.tsx`, `ImportControls.test.tsx`: the page scenarios.
- `workbench-app/tests/import-audio.guide.spec.ts`: a new project (the pattern of `import-image-types.guide.spec.ts`), two OGG files and a PNG by the drop, an MP3 and a WAV by `Import files`, the assets section, the asset files.
- `workbench-archive/tests/project.guide.test.ts` and the unit tests of `new-project.ts`: three definition files.
- `product-build/src/build/build-product.audio.test.ts` and `src/run/main.serve-audio.test.ts` (the pattern of `main.serve-bytes.test.ts`): the build scenario.
- `agent/src/guide-topics.test.ts` and `agent/src/system-prompt.test.ts`: the agent scenarios.

## The test guide

Each result is the result after the change. Port 4797 is an example: use a free port that the table of `docs/flow/ports.md` does not hold, and no port from 4771 to 4773. `$WORK` is a new empty folder. `$AUDIO` is `$WORK/audio`, made by step 1. `$WISHEM` is `node $PWD/nodejs/wishem/workbench-archive/bin/wishem.js`; run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm build --filter ./nodejs/wishem/workbench-archive...` first.

1. (`audio-files.ts` must load with plain Node.js: no relative `.js` import of a `.ts` file and no import that needs the `source` condition.) `node --input-type=module -e "import { writeAudioFiles } from './nodejs/wishem/workbench-app/src/test/audio-files.ts'; await writeAudioFiles(process.argv[1])" "$WORK/audio"`. Result: `$AUDIO` holds `theme.ogg` (at least 1 600 000 bytes), `battle.ogg` (at least 3 500 000 bytes), `step.mp3`, `coin.wav`, and `x.ogg` (the bytes of a PNG).
2. `$WISHEM new "$WORK/game"`. Result: `$WORK/game/product/model/definitions/` holds the files of `Image`, `Sound`, and `Position`.
3. `cd "$WORK/game" && $WISHEM workbench --port 4797 --hub-port 0`. Result: the line `wishem: product: 3 component types, 0 entities`, and the address of the workbench.
4. Open the address. Drop `theme.ogg` and `battle.ogg` on the page. Result: two results `Imported`; the assets section shows `theme` and `battle`, each with the thumbnail text `no image`; `$WORK/game/product/assets/` holds `theme.ogg` and `battle.ogg`.
5. Press `Import files`, and select `step.mp3` and `coin.wav`. Result: two results `Imported`, the assets `step` and `coin`, and the files `assets/step.mp3` and `assets/coin.wav`.
6. Select `theme` in the assets section. Result: the asset panel shows a component `Sound` with its field `bytes`.
7. Drop `x.ogg`. Result: `Imported` as an image: the asset `x` shows a picture, and `assets/x.png` exists.
8. `curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Origin: http://127.0.0.1:4797' -H 'Content-Type: audio/ogg' --data-binary @"$AUDIO/x.ogg" 'http://127.0.0.1:4797/import?name=x.ogg'`. Result: `415`.
9. In an editor, open `$WORK/game/product/model/definitions/ct_3f09edcf-81a0-4b72-b545-db40349ef241.json`, change `"audio/*"` to `"audio/wav"`, and save. Drop `theme.ogg` again. Result: `The product imports only image/png, image/jpeg, image/webp, and audio/wav files.` Restore `"audio/*"` and save.
10. Remove the file of `Sound` in the editor. Drop `coin.wav`. Result: the message of no sound type, and no new file in `assets/`. Put the file back.
11. Stop the workbench with Ctrl+C. Start it again as in step 3. Result: the four audio assets are in the list with their names.
12. Build: a new project holds no React view, so `$WISHEM build --product "$WORK/game/product/model" --product-scripts "$WORK/game/product/scripts" --product-views "$WORK/game/product/views/react" --out "$WORK/out"` stops with exit code 1 and `holds no React view`. Run the tests of Task 5: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/product-build exec vitest run src/build/build-product.audio.test.ts src/run/main.serve-audio.test.ts --coverage.enabled=false`. Result: exit code 0 and 3 passed tests. They build a product with `assets/theme.ogg` and `assets/coin.wav`, start `run.mjs` on port 0, and check that `/bytes/H` answers `200` with `Content-Type: audio/ogg` or `audio/wav`.
13. Programs: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/import-audio.guide.spec.ts`; then `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-core --filter @thrashplay/wishem-host-nodejs --filter @thrashplay/wishem-agent --filter @thrashplay/wishem-product-build --filter @thrashplay/wishem-workbench-app --filter @thrashplay/wishem-workbench-archive`. Result: each run ends with exit code 0 and no failed test.

Steps 2–7, 9, 10, and 11 are the Playwright test of step 13 (steps 9 and 10 write and remove the definition file of `Sound` in the running workbench, and wait with a poll that has its own limit). Step 8 is the route test. Step 12 is the build test of Task 5. The sound of each file is a step of the test guide of the milestone, after the sound output.

## Open work in the same files

- Related open Bugs: #1690 (asset files of host-nodejs, same-bytes rule #1691) and #1647 (the Ctrl+C message of step 11). This change does not fix them.
- No open pull request on `main` of 2026-12-12 changes `import-bytes.ts`, `import-type.ts`, `use-import.ts`, or `describe-bytes.ts`. Each task merges `main` before it starts and reports each conflict.

## Risks / Trade-offs

- [An Ogg video file gets `audio/ogg`] → A designer seldom has one. A later change can read the codec header at byte 28 (`\x01vorbis`, `OpusHead`).
- [An MP3 with no ID3 tag and a false frame sync] → The rule needs layer III and a valid version, and an image signature wins first.
- [The button text change moves screenshot baselines] → The task takes the baselines from its CI run.
- [Fixture encoding costs time] → About 1 s for each 1.6 MB of OGG. A test file makes each file once in `beforeAll`.
- [The agent text and `IMPORT_TYPES` can drift] → The agent test lists the six types; a change of `IMPORT_TYPES` must change it too.

## Migration Plan

No data migration. A project made before this change has no type `Sound`; the message of no sound type names the wish that adds it. By hand, the designer copies the file of `Sound` (D5) to `product/model/definitions/`. Rollback: revert the change; audio assets stay valid assets with their media type.
