# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for the packages of the task. Use no port from 4771 to 4773. Commit and push with `--no-verify`. Follow the rules of `@thrashplay/wishem-lint-rules`: each doc comment on more than one line, each inline comment on one line, no fixed wait, and the time limits of each test below its timeout. Each test with a browser or a real process keeps the margin rule of "Tests and fixtures", and the implementer runs it 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command>`) and reports the 5 result lines. Merge `main` before each task and report each conflict. Add one changeset for each task, with each package of the task and each dependent that `check-change.mjs` names. No audio file is committed, and no file is copied from a game of the owner.

Order: Task 1, 2, 3, 4, 5, 6. Task 2 needs Task 1. Task 4 needs Task 2 and Task 3. Task 5 needs Task 1. Task 6 needs nothing in code, and its text needs D3, D4, and D5.

## Task 1: The audio signatures and the entry of audio bytes

Read: design.md "Context", D1, D2, D8, "Interfaces", "Tests and fixtures"; spec `wishem/host-nodejs/byte-storage` "The entry of an audio file comes from its bytes"

Files: `pnpm-workspace.yaml` (catalog: `wasm-media-encoders: 0.7.0`), `pnpm-lock.yaml`; `core`: `src/media-types.ts`, `src/media-types.test.ts`, `src/index.ts`, `README.md` (the audio signatures); `host-nodejs`: `package.json` (dev dependency `wasm-media-encoders: catalog:`), `src/describe-bytes.ts`, `src/describe-bytes.test.ts`, `src/byte-store.test.ts`, `src/model-bytes.test.ts`, `src/test/audio.ts` (a WAV writer and an OGG and MP3 maker for the tests of this package), `README.md` (the entry of audio bytes); `.changeset/1448-01-audio-entry.md`
Interfaces: produces `AUDIO_MEDIA_TYPES`, `AudioMediaType`, `audioMediaTypeOf` in `@thrashplay/wishem-core` (Task 2 and Task 4 use them) and the audio entry of `describeBytes` (Task 2 and Task 5 use it).

- [x] 1.1 Add the catalog entry and the dev dependency, and run `pnpm install`. Verify: `node -e "import('wasm-media-encoders').then(m => console.log(typeof m.createOggEncoder))"` in `nodejs/wishem/host-nodejs` prints `function`.
- [x] 1.2 Write the tests first: each row of D1 and each near miss of the scenario "Bytes that are almost a signature" for `audioMediaTypeOf`, a JPEG head, and an empty head; each scenario of the requirement for `describeBytes`, `put`, and the start that reads an asset file (`assets/theme.wav` with OGG bytes); the scenario "Audio" of "The entry of other bytes" still passes. Show the failing run.
- [x] 1.3 Write `audioMediaTypeOf` and the order of D2 in `describeBytes`. Verify: the tests of 1.2 and each existing test of `describe-bytes.test.ts` pass.
- [x] 1.4 Write the README texts and the changeset (minor of `@thrashplay/wishem-core` and `@thrashplay/wishem-host-nodejs`, and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of the two packages pass.

## Task 2: The import route takes audio files

Read: design.md "Context", D3, D8, "Interfaces", "Failure Modes", "Examples", "Tests and fixtures"; spec `wishem/workbench/import` "The workbench process takes the bytes of a PNG file", "The import route refuses a request that it does not trust", "The import route checks the body"

Files: `workbench-app`: `package.json` (dev dependency `wasm-media-encoders: catalog:`), `src/test/audio-files.ts` (`makeAudioFile`, `writeAudioFiles`), `src/test/audio-files.test.ts`, `src/tools/import-type.ts` (`IMPORT_TYPES`, `isAudioImport`), `scripts/import-bytes.ts`, `src/import-bytes.test.ts`, `src/import-bytes.limits.test.ts`, `README.md` (the route); `.changeset/1448-02-import-route-audio.md`
Interfaces: consumes `AUDIO_MEDIA_TYPES` and the audio entry of Task 1. Produces `IMPORT_TYPES` with six types, `isAudioImport`, `makeAudioFile`, `writeAudioFiles` (Task 4 and the test guide use them).

- [x] 2.1 Write `makeAudioFile` and `writeAudioFiles` (D8) with their test: the OGG files of the targets `1_600_000` and `3_500_000` are at or above the target and start with `OggS`; the MP3 starts with a layer III frame or `ID3`; the WAV has `RIFF` and `WAVE`; two calls with the same arguments give the same bytes. Verify: the test passes.
- [x] 2.2 Write the route tests first: each audio scenario of the three requirements (the four files, the stems, `.ogg` with no stem, the 415 text of the six types, `audio/flac` and `audio/mp3`, a PNG with `name=x.ogg` and `Content-Type: audio/ogg`, a WAV as `audio/mpeg`, a text as `audio/wav`, an OGG with a `Content-Length` of 32 MiB and 1 byte). Show the failing run.
- [x] 2.3 Write D3 in `import-type.ts` and `import-bytes.ts`. Verify: the tests of 2.2 and each existing test of `import-bytes*.test.ts` pass.
- [x] 2.4 Write the README text and the changeset (minor of `@thrashplay/wishem-workbench-app` and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` pass.

## Task 3: A new project has the type Sound

Read: design.md "Context", D5, "Tests and fixtures"; spec `wishem/distribution/project` "A new project has the component types Image, Sound, and Position and no entity"

Files: `workbench-archive`: `src/launcher/new-project.ts`, `src/launcher/new-project.test.ts`, `tests/project.guide.test.ts` (the line `wishem: product: 3 component types, 0 entities` and the two definition files), each other test of the package that counts the definitions of a new project, `README.md` (the files of a new project); `.changeset/1448-03-new-project-sound.md`
Interfaces: produces the definition file `ct_3f09edcf-81a0-4b72-b545-db40349ef241.json` of a new project (Task 4 and the test guide use it).

- [x] 3.1 Write the unit tests first: each scenario of the requirement that a unit test can check (the two files, the text of `Sound`, `state.json`). Show the failing run.
- [x] 3.2 Write the second file in `new-project.ts`, in the staging folder with the file of `Image`. Verify: the tests of 3.1 pass, and `grep -rn "1 component type" nodejs/wishem/workbench-archive` finds no test of a new project.
- [x] 3.3 Change `tests/project.guide.test.ts` to the scenario "The product of a new project in the workbench". Verify: build the package, then run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-archive exec node --test tests/project.guide.test.ts`, and it ends with exit code 0.
- [x] 3.4 Write the README text and the changeset (minor of `@thrashplay/wishem-workbench-archive`). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-workbench-archive` pass.

## Task 4: The page imports audio files

Read: design.md "Context", D4, D6, "Interfaces", "The flow of an audio import", "UI", "Tests and fixtures", "The test guide"; spec `wishem/workbench/import` "The button Import selects files", "The type of an imported asset", "The messages of a missing type", "The results of an import", "The media type of a file comes from its bytes", "An imported audio file is an asset with no picture"

Files: `workbench-app`: `src/tools/import-type.ts` (`mediaTypeOf`, `refusalText`, `NO_TYPE_TEXT` and the two other texts), `src/tools/import-type.test.ts`, `src/tools/upload.ts` (`uploadFile`), `src/tools/upload.test.ts`, `src/tools/use-import.ts`, `src/components/ImportControls.tsx`, `src/components/ImportControls.test.tsx`, `src/tools/ProductTool.import.test.tsx`, `src/tools/ProductTool.assets.test.tsx`, `src/components/AssetList.test.tsx` (the text `Import images`), `src/style-guide/sections/components/AssetSpecimens.tsx`, `src/style-guide/sections/components/Narrow.tsx`, `tests/style-guide.spec.ts`, each Playwright spec that names `Import images` (`asset-select`, `import`, `import-image-types`, `import-files`, `names`, `assets-section.limit`, `product`), `tests/import-audio.guide.spec.ts` (new), `README.md` (the import, the button, `ImportControls`); `docs/concepts.md`, `docs/glossary.md` (the six import types and the type `Sound`), `docs/designer-guide.md` (also the line `wishem: product: 3 component types, 0 entities` and the button text), `docs/milestones/assets.md` (the button text), `docs/milestones/manual-game-creation-r1.md` (line 352: the list of six types `image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, and audio/wav`; line 357: `The product imports only image/png, audio/ogg, audio/mpeg, and audio/wav files.`); `.changeset/1448-04-page-imports-audio.md`
Interfaces: consumes `audioMediaTypeOf` (Task 1), `IMPORT_TYPES`, `isAudioImport`, `writeAudioFiles` (Task 2), and the type `Sound` of a new project (Task 3).

- [x] 4.1 Write the unit tests first: the audio signatures and the PNG with the name `x.ogg` for `mediaTypeOf`; each case of `refusalText` (the three messages, the list of `image/*` and `audio/*`, a product with only `Sound`, a product with only `Image` and an OGG file; a product with `Image` (`image/*`) and `Sound` (`audio/wav`) and an OGG file, which gives `The product imports only image/png, image/jpeg, image/webp, and audio/wav files.`; a product with only one field of `image/png` and a JPEG file, which gives `The product imports only image/png files.`); a dropped audio file above 32 MiB, which gives `The file has more than 32 MiB.` and sends no request; the 415 text of `uploadFile`; the button `Import files` and its `accept` list; the results of a dropped OGG file in a product with `Sound`; the asset item of a `Sound` asset with the label from its asset file and no thumbnail hash. Show the failing run.
- [x] 4.2 Write D4. Verify: the tests of 4.1 and each existing test of `workbench-app` pass.
- [x] 4.3 Change the style guide specimens and each spec that names `Import images`. Change the two checks of `tests/import-image-types.guide.spec.ts` for a new project with the type `Sound`: line 170 (step 1) expects the list `image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, and audio/wav`, and line 196 (step 2, `Image` set to `image/png`) expects `The product imports only image/png, audio/ogg, audio/mpeg, and audio/wav files.`. Verify: `grep -rn "Import images" nodejs/wishem/workbench-app/src nodejs/wishem/workbench-app/tests nodejs/wishem/workbench-app/README.md` finds nothing, and `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/style-guide.spec.ts` passes with no accessibility fault. The screenshot baselines come from the CI run of the pull request.
- [x] 4.4 Write `tests/import-audio.guide.spec.ts` (the pattern of `import-image-types.guide.spec.ts`): steps 2–7, 9, 10, and 11 of "The test guide" against a new project, with the files of `writeAudioFiles`. Steps 9 and 10 write and remove the definition file of `Sound` in the running workbench, wait for the part `product` of the link with a poll that has its own limit, and then drop `theme.ogg` and `coin.wav`; each step restores the file in a `finally` block. Remove the audio branch of `mediaTypeOf` for a moment, show the failing run, and restore it. Verify: the spec passes 5 times (3 plain, 2 with `under-load.mjs`), and each changed spec of 4.3 passes one time.
- [x] 4.5 Write the README and docs texts and the changeset (minor of `@thrashplay/wishem-workbench-app` and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` pass.

## Task 5: A build serves audio bytes

Read: design.md D6, D8, "Tests and fixtures"; spec `wishem/workbench/import` "An imported audio file is an asset with no picture"

Files: `product-build`: `package.json` (dev dependency `wasm-media-encoders: catalog:`), `src/build/build-product.audio.test.ts` (new), `src/run/main.serve-audio.test.ts` (new); a changeset only when `check-change.mjs` asks for one
Interfaces: consumes the audio entry of `describeBytes` (Task 1).

- [x] 5.1 Write the tests: a product model with a type `Sound`, an asset with `assets/theme.ogg`, and an asset with `assets/coin.wav` builds; the build folder holds the bytes of the two files; `run.mjs` on port 0 answers `/bytes/<hash>` of each with 200, `Content-Type: audio/ogg` or `audio/wav`, and the same bytes. Change the audio branch of `describeBytes` for a moment so that it gives `application/octet-stream`, show the failing run, and restore it. Verify: the tests pass 5 times (3 plain, 2 with `under-load.mjs`).
- [x] 5.2 Verify: build, typecheck, lint, and test of `@thrashplay/wishem-product-build` pass.

## Task 6: The agent knows the import types

Read: design.md "Context", D7; spec `wishem/agent/guide` "The guide and the system prompt say which files the designer can import", "The guide and the system prompt give the type of an imported file"

Files: `agent`: `prompt/system.md` (the import line), `guide/assets.md` (section "Files of the designer"), `src/guide-topics.test.ts` and `src/system-prompt.test.ts` (they hold the current scenario "A wish for music from a file"); `.changeset/1448-06-agent-import-types.md`

- [x] 6.1 Change the tests first: each scenario of the two requirements; no text of the two files says that only PNG files can be imported. Show the failing run.
- [x] 6.2 Write the texts of D7 in STE. Verify: the tests of 6.1 and each guide test of `agent` pass.
- [x] 6.3 Write the changeset (patch of `@thrashplay/wishem-agent` and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-agent` pass.

## Workflow follow-up

- Run the break-test of `core` and `host-nodejs` (other packages depend on them) before the final review.
- Run the test guide, then archive the change after the review.
