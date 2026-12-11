# Tasks

Write each test first and show the failing run. A task with real processes or a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Report each finding outside the task and do not correct it.

## Task 1: The media type and the target of a file

Read: design.md "Context", D1, D2, D3, D6, "Interfaces"; spec `wishem/workbench/import` requirement "The type of an imported asset", requirement "The media type of a file comes from its bytes"

Files: `workbench-app`: `src/tools/import-type.ts`, `src/tools/import-type.test.ts` (new, if it does not exist); `.changeset/1650-workbench-app-import-types.md`
Interfaces: produces `IMPORT_TYPES`, `ImportType`, `mediaTypeOf`, `importTypes`, `importTarget(definitions, mediaType)`, `typesText` (Task 3 consumes them).

- [x] 1.1 Write the tests first: `mediaTypeOf` for the PNG, JPEG, and WebP signatures, for `RIFF` with no `WEBP`, for GIF, for text, and for short heads (a head of fewer than 3 bytes gives `undefined`; a JPEG head of 3 to 11 bytes gives `image/jpeg`; `RIFF` with fewer than 12 bytes gives `undefined`); `importTypes` for `image/*`, for `image/png` only, for `image/jpeg` with `image/png` in two types (the order of D1), for `audio/*`, and for no definition; `importTarget` for each scenario of the requirement; `typesText` for one, two, and three types. Show the failing run, then write the code.
- [x] 1.2 Add the changeset: minor of `@thrashplay/wishem-workbench-app` (a designer imports JPEG and WebP files). Add one patch changeset "same change across packages" for each dependent of `workbench-app` (design.md "Package Impact"; list the set with `withDependents` of `docs/flow-scripts/check-change.mjs`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` for the changed files.

## Task 2: The route accepts the three types

Read: design.md D4, "Failure modes", "Examples"; spec `wishem/workbench/import` requirement "The workbench process takes the bytes of a PNG file", requirement "The import route refuses a request that it does not trust", requirement "The import route checks the body"

Files: `workbench-app`: `scripts/import-bytes.ts`, its tests (the existing test files of the route: find them with `git grep -l createImportHandler`), `src/test/import-http.ts` (only if a helper needs a `Content-Type` option), `README.md` ("Import of a PNG file": the route table and the stem); `.changeset/1650-workbench-app-import-types.md` (the same changeset)
Interfaces: none for other tasks. The route contract of D4 is what Task 3 sends.

- [x] 2.1 Write the tests first for each scenario of the three requirements that this change adds or changes: JPEG and WebP bodies (header bytes from a helper like `jpeg()` and `webp()` of `host-nodejs/src/test/bytes.ts`, copied into the test support of `workbench-app`), the 415 text of a type, a body of a different type than the request, the size limits of a JPEG, and `stemOf`. Show the failing run, then write the code.
- [x] 2.2 Update the README. Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.

## Task 3: The page imports the three types

Read: design.md D1, D3, D5, "Interfaces", "The flow", "UI"; spec `wishem/workbench/import` requirement "The page imports dropped files", requirement "The media type of a file comes from its bytes", requirement "The button Import selects files", requirement "The type of an imported asset", requirement "The results of an import"; spec `wishem/design-system/component-catalog` requirement "The import controls", requirement "The long asset list with a keyboard and a screen reader"; spec `wishem/workbench/product-panel` requirement "The focus when the button of the assets section goes away"

Files: `workbench-app`: `src/tools/upload.ts`, `src/tools/import-queue.ts`, `src/tools/use-import.ts`, `src/components/ImportControls.tsx`, and their tests (`upload.test.ts`, `import-queue.test.ts`, `ImportControls.test.tsx`, `ProductTool.import.test.tsx`, `AssetList.test.tsx`); `src/style-guide/sections/components/AssetSpecimens.tsx`; `tests/style-guide.spec.ts` and each Playwright spec that names `Import PNG` or `Only a PNG file can be imported.` (`git grep -l` them); the screenshots in `tests/__screenshots__/` that show the import controls; `README.md` (the assets section and "Import of PNG files"); `.changeset/1650-workbench-app-import-types.md` (the same changeset)
Interfaces: consumes Task 1. Sends the requests of Task 2.

- [x] 3.1 Write the tests of `upload.test.ts` and `import-queue.test.ts` first: `fileProblem` checks no type; `uploadImage` sends the `Content-Type` of its media type and gives the new 415 text; the queue calls `classify` after `precheck`, a text of `classify` fails the file with no upload, and `upload` and `addAsset` get the media type. Show the failing run, then write the code.
- [x] 3.2 Write the tests of `ProductTool.import.test.tsx` first: a JPEG file named `x.png` goes to the type that accepts `image/jpeg`; a GIF file and a text file get the text of D3 step 3; a product that accepts only `image/png` refuses a JPEG file with `The product imports only image/png files.`; no image field gives the new text of no component type. Show the failing run, then write `useImport`.
- [x] 3.3 Change `ImportControls` (D5) and its test first, then the specimens. Change each test that names `Import PNG` or the old texts. Update the screenshots with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui:update --project=style-guide` for the groups that show the import controls, look at each image, and run `test:ui --project=style-guide` (screenshots and axe, light and dark). This step needs the one UI test run (R-005).
- [x] 3.4 Update the README. Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.

## Task 4: The images on the stage and in a build

Read: design.md D6, D7, "Rules of the tests", "The test guide"; spec `wishem/workbench/import` requirement "An imported JPEG or WebP image shows on the stage and in a build", requirement "The page imports dropped files", requirement "The type of an imported asset"

Files: `workbench-app`: `tests/fixtures/image-types/gold.jpg`, `gold-2.jpg`, and `gold.webp` (new, see "Rules of the tests"), `tests/import-image-types.guide.spec.ts` (new), `tests/import-support.ts` (only for a shared helper); `product-build`: `src/run/asset-product.ts` (an option for the name and the bytes of the asset file), `src/run/main.serve-bytes.test.ts` or a new test file beside it; `renderer-pixi`: `src/image-loader.test.ts`; `.changeset/1650-product-build-renderer-pixi-tests.md` (new)
Interfaces: consumes Tasks 1, 2, and 3.

- [x] 4.1 Make the three fixtures one time with a canvas of Chromium, and record the command in the report. Write `import-image-types.guide.spec.ts`: Step 1 of "The test guide" with a new project made by the launcher code, Step 2 with a second new project whose type `Image` accepts only `image/png` before any import, and Step 3.2 with a copy of the sample product. It checks the thumbnails, the asset files, the entry of `x.png` (bytes of `gold-2.jpg`), the texts of the GIF file and of the PNG-only product (no new file in `assets/` or `.wishem/blobs/`), and the image of the stage (natural size 8 by 8, first pixel within 12 of `#c8a030`). This step needs the one UI test run (R-005). Break the code of Task 3 on purpose (for example, `mediaTypeOf` gives `image/png` for each file), show that the test fails, and restore the code.
- [x] 4.2 Write the build test: a product with the JPEG fixture as `assets/gold.jpg`, a real build and run, and the bytes URL answers 200 with `Content-Type: image/jpeg` and the same bytes (Step 3.3). Break the build on purpose (for example, a wrong media type in the entry), show that the test fails, and restore it.
- [x] 4.3 Write the PixiJS loader test: a response with `image/jpeg` and with `image/webp` gives the bitmap to the decoder. It passes with no new code; show that it fails when the loader refuses `image/jpeg` on purpose, and restore it.
- [x] 4.4 Add a patch changeset for `@thrashplay/wishem-product-build` and `@thrashplay/wishem-renderer-pixi` (tests of JPEG and WebP bytes) and for each of their dependents (design.md "Package Impact"; list the set with `withDependents`). Run typecheck, lint, and test of `@thrashplay/wishem-product-build` and `@thrashplay/wishem-renderer-pixi`.

## Task 5: The docs

Read: design.md D3, D5, D6, "The test guide"; spec `wishem/workbench/import` requirement "The type of an imported asset"

Files: `nodejs/wishem/docs/designer-guide.md` (the import section and its limits), `nodejs/wishem/docs/concepts.md` (the import lines), `nodejs/wishem/docs/glossary.md` (**Import**), `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (a new section "Import a JPEG file and a WebP file" with the three steps of "The test guide", above "What the milestone did not build"); `nodejs/wishem/docs/architecture/README.md` (lines 5, 38, 112, 113, 226, and the alt text at line 196: "PNG files" becomes "PNG, JPEG, and WebP files", and "the body of a PNG file" and "the bytes of a PNG file" name the three types); `nodejs/wishem/docs/architecture/render.mjs` (lines 2302 and 2380: "PNG files" becomes "PNG, JPEG, and WebP files"); the `components-page-*.svg` files that `render.mjs` writes
Interfaces: none.

- [x] 5.1 Write the text in ASD-STE100 style. Give the three import types, the button `Import images`, the new texts of D3, and that the media type comes from the bytes. Do not change `docs/milestones/assets.md` (the record of an earlier milestone).
- [x] 5.2 Run `node nodejs/wishem/docs/architecture/render.mjs` to write the SVG files, then run `node nodejs/wishem/docs/architecture/render.mjs --check`. Run the docs check of the package `docs-check` on the changed files, if it checks them (`git grep -l manual-game-creation-r1 nodejs/wishem/docs-check`). Run Prettier on each changed file.
