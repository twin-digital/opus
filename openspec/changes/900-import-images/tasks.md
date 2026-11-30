# Tasks

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. The plan builds on `main` after #897 and #898. When a name of `design.md` "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes or a browser that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for `@thrashplay/wishem-workbench-app`, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Exit code 75: each slot is busy; run the same command again, at most 40 times. Exit code 124, or no lock after 40 tries: stop and report it with the output of `lslocks`. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Split a long test run by file (`pnpm --filter @thrashplay/wishem-workbench-app exec vitest run <file>`).
- A child process runs the built code. Before a test that starts one: `heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-construct-manager`.
- An automated test with real processes keeps a margin: each time limit is at least 3 times the expected time, each wait has its own limit that is less than the test timeout, the test timeout is more than the sum of its waits and actions, and the test leaves no process and no open port, on a pass or on a failure. Each `fetch` of a test has `AbortSignal.timeout`. Each test file with real processes or a browser ends in less than 150 seconds: give the measured time in the report.
- A test waits for a known event: the result of a `submit`, an `applied` message whose part holds the new value, `onAssetScan` or `onAssetWrite`, a resolved promise of the test, the `response` event of a request, a line of the output, or an `expect` of Playwright on the page. A delay is not a known event: no `pause()`, and no `setTimeout` as a wait.
- A test of a limit holds the work at a promise of the test, and sets the limit itself. No test sends a signal during a start.
- A test that restores a value uses `RING` (`H1`, 2 by 2) and `RING2` (`H2`, 3 by 1) of `command/src/test/bytes-guide.ts`: each restored value differs from the current value. Copy the constants that a test needs to a helper of `workbench-app` (no import across packages).
- A test that writes a file that the file watch reads writes a temporary file whose name starts with `.` in the same folder, and then renames it.
- Ports: each test server uses port 0, except the Playwright servers: `--bytes` of #897 (4194, shared) and `--import` of Task 5 (4195).
- `scripts/e2e-server.ts` deletes nothing in its folders. A Playwright test does not assume an empty history or an empty `assets/` folder: it compares with the state that it reads first.
- A test that sends a body that the route refuses early uses `http.request`, sends the headers or the exact bytes, and waits for `response`.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree. The report file has the extension `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it.
- Component tests use `act` and `createRoot`, as `EntityList.test.tsx`. Update screenshots with `test:ui:update` only for the files that the task changes (`WISHEM_E2E_SERVERS` selects the servers), look at each changed image, and name it in the report.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not run the hooks. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it. Do not change #1001 and #943.
- Use ASD-STE100 in each document and comment that you write.

A path that does not start with `nodejs/`, `openspec/`, or `.changeset/` is in `nodejs/wishem/workbench-app`.

## Task 1: The select of an asset field

Read: design.md "Context", D1, "Interfaces" (`asset-field.ts`), "UI"; spec `wishem/workbench/product-panel` (each requirement of a field and of its control, and the REMOVED requirement); spec `wishem/design-system/component-catalog` (the field row of an asset field)

Files: `src/components/asset-field.ts` (new), `src/components/asset-field.test.ts` (new), `src/components/FieldRow.tsx`, `FieldRow.test.tsx`, `EntityInspector.tsx`, `EntityInspector.test.tsx`, `ProductPanel.tsx`, `ProductPanel.test.tsx`, `src/tools/ProductTool.test.tsx`, `src/style-guide/sections/components/ProductPanelSpecimens.tsx`, `tests/style-guide.spec.ts`, its screenshots, `README.md` (the sentence of the text field), `.changeset/900-01-asset-select.md`

Interfaces: produces `assetFieldView`, `InspectedComponent.targetFields`

- [ ] 1.1 Write failing tests in `asset-field.test.ts`: each row of D1 (`requires`, no `requires`, a disabled asset, a disabled component, two components, no component, a type with no definition, no value, a value with no asset). Then write `asset-field.ts`. Verify the tests pass.
- [ ] 1.2 Write failing tests in `FieldRow.test.tsx` and `ProductTool.test.tsx` (real hub): each scenario of the asset select: one `product/set-field` with the ID, a rewind, a refusal (`role='alert'`, the value stays), a refusal of a selection whose asset a different client removed (the text of the selected option, `select.selectedOptions[0]`, is the short ID of the removed asset, and the option is disabled; a choice of the first asset then sends one input), a stored string with no asset and one whose asset does not meet `requires` (the text of the selected option), a removed draft with no stored value, the model `Workbench` with no option of a product asset, a `bytes` row with a text field. Then change the branch, rename `componentFields` to `targetFields` (search the package for the old name), and change `ProductPanel`. Verify the tests pass.
- [ ] 1.3 Add the specimens "Field row, asset…" and their checks (names, axe in light and dark, screenshots). Write the README sentence and the changeset (minor). Verify `lint`, `typecheck`, `test` (the files of the task), and `test:ui` of `style-guide.spec.ts` pass.

## Task 2: The components of the assets section

Read: design.md D2, D3, "Interfaces" (`assets.ts`, `Thumbnail`, `AssetList`), "UI"; spec `wishem/workbench/product-panel` (the assets section, the thumbnail); spec `wishem/design-system/component-catalog` (the asset list, the thumbnail, the asset specimens)

Files: `src/components/assets.ts`, `assets.test.ts`, `Thumbnail.tsx`, `Thumbnail.test.tsx`, `AssetList.tsx`, `AssetList.test.tsx` (all new), `src/style-guide/sections/components/AssetSpecimens.tsx` (new), `src/style-guide/sections/Components.tsx`, `Narrow.tsx`, `tests/style-guide.spec.ts`, its screenshots, `.changeset/900-02-assets-section.md`

Interfaces: produces `AssetItem`, `assetUses`, `assetItems`, `Thumbnail`, `AssetList`

- [ ] 2.1 Write failing tests in `assets.test.ts`: uses from an entity, from an asset, from a disabled component, two fields of one component, a value under an unknown field, an ID such as `constructor`, no use; the image hash (the first of two, `*/*`, `image/*`, only `audio/*`, a value that is not a hash, a value that is not a string); the label. Then write `assets.ts`. Verify the tests pass.
- [ ] 2.2 Write failing tests in `Thumbnail.test.tsx`: loading; `load`; `error` → `not shown` with no `img`; a new hash and a new `bytesUrl` each make a new `img`; the same pair in a new render makes none; no hash → `no image` and no call of `bytesUrl`; `bytesUrl` that throws; `draggable` false, empty `alt`. In `AssetList.test.tsx`: each scenario of the asset list, and no focusable element in an item. Then write the two components. Verify the tests pass.
- [ ] 2.3 Add the specimens "Thumbnail" (each state), "Asset list", and "Asset list, empty", also in the narrow section, with `data:` URLs; wait for `load` of each image before a screenshot. Check in the browser that a 3 by 1 image keeps its ratio, that a drag of it gives no `dragstart`, and that the page requests no other host. Write the changeset (minor). Verify `lint`, `typecheck`, `test` (the files of the task), and `test:ui` of `style-guide.spec.ts` pass.

## Task 3: The assets section in the page

Read: design.md D2, D3, "Interfaces" (`hub-client.ts`, `page-port.ts`), "Failure Modes", "Issues of the same files"; spec `wishem/workbench/product-panel` (the requirements that are not of a field); spec `wishem/design-system/component-catalog` (the product panel)

Files: `src/hub-client.ts`, `src/tools/page-port.ts` (new), `src/Page.tsx`, `src/Page.test.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.assets.test.tsx` (new), `src/components/ProductPanel.tsx`, `ProductPanel.test.tsx`, `ProductPanelSpecimens.tsx`, the test helpers that make a port, `tests/product.spec.ts`, `tests/assets.spec.ts` (new), `playwright.config.ts` (the new file in the project of the server 4194), the screenshots

Interfaces: consumes `RemotePort.bytesUrl` (#897), `AssetList`; produces `PagePort`, the prop `bytesUrl` of `ProductPanel`

- [ ] 3.1 Write failing tests in `ProductTool.assets.test.tsx` (real hub, a port with a `bytesUrl` of the test): the section for `product` and for `store`; the zero state; uses that change after a `set-field`, an `add-asset` and a `remove-asset` of a different client; a new port loads a failed image again; the parts `bytes` and `product-bytes` are not read (the port of the test throws on them); the removal of the selected entity with the focus in the section (the focus stays). Then change `ProductTool`, `ProductPanel`, `Page`, and `HubPorts`. Verify the tests pass, with the existing tests of `Page`, `ProductTool`, and `ProductPanel`.
- [ ] 3.2 Change the "Product panel" specimens and the layout checks (288 pixels, below the list, narrow, no horizontal scroll). Write the failing `assets.spec.ts` on the `--bytes` server of #897, which `bytes.guide.spec.ts` and `images.guide.spec.ts` share. The file starts with a write of `RING` over the asset file and waits for the `applied` message whose part `product` has `H1` (no wait when the part has it already). Each locator of an image starts at `[data-assets]`, because the stage can draw the same image. `afterAll`, on a pass and on a failure, writes `RING`, waits for `H1`, and stops `play`. Tests: the thumbnail draws (`naturalWidth` 2); a save of `RING2` over the file draws 3 by 1 with no reload; `GET /bytes/<hash>` of the page address answered with 404 (`page.route` with the exact path, so the route of `play` is not caught) shows `not shown`; axe. Run the three files of the server in both orders. Verify `lint`, `typecheck`, `test` (the files of the task), and `test:ui` of `style-guide.spec.ts`, `product.spec.ts`, and `assets.spec.ts` pass.

## Task 4: The import route

Read: design.md D4, D7, "Interfaces" (`import-bytes.ts`), "Container diagram", "Examples", "Failure Modes", test guide step 9; spec `wishem/workbench/import` (the first four requirements); spec `wishem/architecture/diagrams` (the container diagram, the workbench process)

Files: `scripts/import-bytes.ts` (new), `src/import-bytes.test.ts` (new), `src/import-bytes.limits.test.ts` (new), `scripts/start.ts`, `src/start.import.guide.test.ts` (new), `README.md`, `.changeset/900-03-import-route.md`; `nodejs/wishem/docs/architecture/render.mjs`, the images, `nodejs/wishem/docs/architecture/README.md`

Interfaces: produces `importPlugin`, `createImportHandler`, `ImportLimits`

- [ ] 4.1 Write failing tests in `import-bytes.test.ts` with a real `http` server on port 0 and a `put` of the test that records its calls:
  - each row of D4 with the exact status, body, and headers, and `put` not called for each refusal; a request that fails two checks gets the first status;
  - `Content-Type` with a parameter, with a different case, and missing; `Origin` missing, `null`, foreign, `http://127.0.0.1.example.com`, `http://localhost:1` (permitted);
  - name missing, empty, 255, 256, with a line feed, with a malformed percent form (no throw);
  - a PNG header with a width of 0, 16384, 16385, and 4294967295; 8192 by 8192 and 16384 by 4096 (200), 8193 by 8192 and 16384 by 16384 (415); SVG, JPEG, text, and no byte;
  - the name that `put` gets: `Gold Ring.png`, `../../x/../Gold Ring.png`, `C:\x\Gold Ring.PNG` (each `Gold Ring`), `ring.png.png` (`ring.png`), `ring.jpg` (`ring.jpg`), `.png` and `x/` (no `name`);
  - `/import/x`, `/imports`, and a URL that `URL` refuses (`next` is called);
  - a `put` of the test with `ok: false`, as a stopped hub gives for new bytes (503, one line, no text of the reason in the answer, the next request gets 200); `put` that rejects and `put` that throws (500, one line, no text of the error in the answer, no `unhandledRejection`, the next request gets 200).

  Then write the handler and the plugin. Verify the tests pass.

- [ ] 4.2 Write failing tests in `import-bytes.limits.test.ts` with limits of the test: `Content-Length` over the limit with no body sent; a chunked body of the limit (reaches check 10) and of the limit and 1 byte (413, the connection closes); a body that stops (408 after `bodyMs`, the slot is free); two held bodies and a third request (429), then the end of one (200); two requests held in `put` (429 for a third, also after the client of one closed its connection); a client that closes in the body and during `put` (no `unhandledRejection`, `put` is called 0 times and 1 time). Verify the tests pass.
- [ ] 4.3 Write failing tests in `start.import.guide.test.ts` with a real `startWorkbench` on port 0 and a `connectLink` client: a post gives `H2` and the entry; the part `product-bytes` has it, the part `product` is the same, `.wishem/blobs/` has it; the same post again gives no second `product-bytes/add`; `GET /bytes/<H2>` gives the bytes; `Gold Ring.png`, then `add-asset`: the file is exactly `assets/gold-ring.png`, with no other new file; the same with `../../x/../Gold Ring.png` in a start with its own folders (the same path); a workbench with no product (503); the page, `/list` of the views, and `/bytes/` as before; `add-asset` refused: the state of D7 and the second try. Then add the plugin to `start.ts`. Break the `Origin` check on purpose and show the failing run. Verify the tests pass.
- [ ] 4.4 Change the labels, rows, and alt texts of the container diagram and of the workbench process; run `node nodejs/wishem/docs/architecture/render.mjs`, look at each theme, run `render.mjs --check`. Do not change the label of Bug #943. Write the README part and the changeset (minor). Verify `lint`, `typecheck`, and `test` (the files of the task, and the existing `start` tests) pass.

## Task 5: The drop, the button, and the results

Read: design.md D5, D6, D7, D8, "Interfaces", "Sequence", "UI", "Failure Modes", "Container diagram"; test guide steps 5 to 8; spec `wishem/workbench/import` (from "The page imports dropped files"); spec `wishem/workbench/product-panel` (the changes of the workbench model); spec `wishem/design-system/component-catalog` (the import controls, the asset specimens); spec `wishem/architecture/diagrams` (the page)

Files: `src/tools/import-type.ts`, `upload.ts`, `import-queue.ts`, `use-import.ts`, `use-file-drop.ts`, `src/components/ImportControls.tsx`, `DropOverlay.tsx`, each with a test file (all new); `src/tools/ProductTool.tsx`, `src/tools/ProductTool.import.test.tsx` (new), `src/components/ProductPanel.tsx`, `AssetSpecimens.tsx`, `Narrow.tsx`, `tests/style-guide.spec.ts`, its screenshots, `scripts/e2e-server.ts` (mode `--import`), `tests/fixtures/import/` (a model, and a product with `Sound` and the types `Image` and `Sprite` of the sample with their IDs, one entity with a `Sprite`, and the asset of `RING`; no type label two times), `playwright.config.ts`, `tests/import-support.ts` (new), `tests/import-files.guide.spec.ts` (new), `tests/assets.spec.ts`, `.changeset/900-04-import.md`; `nodejs/wishem/docs/architecture/render.mjs`, the images, `nodejs/wishem/docs/architecture/README.md`

Interfaces: consumes `POST /import` (Task 4); produces `importTarget`, `uploadPng`, `createImportQueue`, `ImportControls`, `DropOverlay`, the e2e mode `--import`

- [ ] 5.1 Write failing tests for `importTarget` (each scenario of "The type of an imported asset", an empty list, a type with two `bytes` fields) and for `uploadPng` with a `fetch` of the test: the URL of a name with a space, `&`, `#`, `%`, and a lone surrogate; the header for a `File` of a different type; each row of D8; a 200 with a hash that is not correct, with no JSON, and with `null`; a rejection; the limit; the abort. Then write the two modules. Verify the tests pass.
- [ ] 5.2 Write failing tests for `createImportQueue`, with uploads held at promises: one at a time, in order; 20 and 21 files (`skipped` 1, the file is not read); files added during a run; a failed file, then a correct one; `upload` that throws and `addAsset` that rejects (the general text, the next file runs); `precheck`; results that go when a new import starts; `clear` during a run keeps the files that wait or run; `close` (abort, no state after it). Then write it. Verify the tests pass.
- [ ] 5.3 Write failing tests for `useFileDrop` with `DragEvent` objects of the test: `Files` and no `Files`; `defaultPrevented` of each of the three events, also with no input port; enter and leave of child elements, `relatedTarget` null, `drop`, `dragend`, `blur`; a drag with `Files` that a `dragstart` of the page began (no `preventDefault`, no overlay, no call), then a drag of files from outside after `dragend`, after `drop`, and after only a `pointermove` (each acts); no listener stays after the unmount. Then write it. Verify the tests pass.
- [ ] 5.4 Write failing tests for `ImportControls` and `DropOverlay` (each state, disabled, `aria-atomic` is `false`, the focus after `Clear results`, the same file two times, the copy of the files before `value = ''`, the file input is not in the tab order, a name with markup). Write failing tests in `ProductTool.import.test.tsx` (real hub, `fetch` of the test): the exact payload of `product/add-asset` and its source; a rewind; the model `Workbench` (`product/add-asset`, the note); no type (no request); no input port; a new input port between the upload and `add-asset`; no input port after the upload (`not-running`); a refusal; a rewind that removes the entry of the hash (refused, then a second try); a link that ends (`unknown`); a drop while a text field has a draft (the draft stays); the unmount. Then connect them. Verify the tests pass.
- [ ] 5.5 Add the specimens of the import with their checks, axe, and screenshots. Add the mode `--import` and write the failing `import-files.guide.spec.ts` for guide steps 5, 6, 6a, 6b, 7, and the drop with a link that is closed (the URL of the page stays): a real `DragEvent` with a `DataTransfer` in the page, and `setInputFiles`. Break the `preventDefault` of `drop` on purpose and show the failing run. Add guide step 7a to `assets.spec.ts`: start `play`, drag the image of the stage with the mouse of Playwright over the panel and release it: no overlay, no request for `/import`, the same URL; the file still ends as step 3.2 says. Verify `test:ui` of `style-guide.spec.ts`, `import-files.guide.spec.ts`, and `assets.spec.ts` passes.
- [ ] 5.6 Change the component diagram of the page (labels, row, alt text). Keep the label "Send inputs, read assets [wishem]" and the text of the scenario "A view draws an image", which #898 made. When the branch has the old label, stop and report it. Then render, look at each theme, `render.mjs --check`. Write the changeset (minor). Verify `lint`, `typecheck`, and `test` (the files of the task) pass.

## Task 6: The joined tests

Read: design.md "The test guide" (all), D7, "Failure Modes", "Limits of the result"; spec `wishem/workbench/import` ("The results of an import", "An imported asset is an ordinary asset")

Files: `tests/import.guide.spec.ts` (new), `tests/import-support.ts`, `playwright.config.ts`, `src/start.import.guide.test.ts`, `src/start.import-restart.guide.test.ts` (new)

Interfaces: consumes the mode `--import` and the route; produces no code of the product. Report a fault of the code, and correct it when a spec of this change decides the result.

- [ ] 6.1 Write `import.guide.spec.ts` with two pages of one context and a link of the test: drop on page 1, the item and the thumbnail on both pages, no result on page 2, the asset file (its name is the slug of the dropped name with no `-png`); a hand edit (`RING2` to `RING`), and the thumbnail on both pages; the selection in the `Sprite` row (`1 use` on both); a rewind to before the drop: no item on both pages, no file; a drop again. Then a drop of the same bytes on both pages at the same time: two assets, one file. Then an import with the model `Workbench` and a `component` field of the workbench on the page.
- [ ] 6.2 Write `start.import-restart.guide.test.ts` with a real `startWorkbench`: import and `add-asset`, close, start again with the same folders: the part `product` has the asset, `GET /bytes/<hash>` gives the bytes, a hand edit changes the value, the same post gives the same hash with no second `add`. Add to `start.import.guide.test.ts`: a rewind to before `product-bytes/add`, then `add-asset` (refused), then a post (the entry is there again) and `add-asset` (added). Task 5.4 tests the link that ends between the upload and `add-asset`.
- [ ] 6.3 Break on purpose, one at a time, and show each failing run: the source port of `add-asset` (the input subsystem is not the page), the key of the thumbnail (no new image after the hand edit), the name of `put` (a different asset file). Restore each. Give the measured time of each file. Verify `lint`, `typecheck`, `test` (the two files), and `test:ui` of the file pass, and that no process and no port stays.

## Task 7: The documents and the test guide

Read: design.md "Blueprint changes", "The test guide", "Package Impact", "Limits of the result"; spec `wishem/architecture/diagrams` (all)

Files: `README.md`; `nodejs/wishem/docs/glossary.md`, `docs/concepts.md`, `docs/designer-guide.md`, `docs/architecture/README.md` of `nodejs/wishem`; `.changeset/`; `openspec/changes/900-import-images/design.md` (7.3)

Interfaces: consumes the behavior of Tasks 1 to 6

- [ ] 7.1 Write the documents of "Blueprint changes". Compare each row of the architecture document and each README section with the code. Run `render.mjs --check`.
- [ ] 7.2 Remove `.changeset/900-plan.md`. Add the combined `patch` changeset of the dependents and the `minor` changeset of `@thrashplay/wishem` (read the dependents again in the `package.json` files of `nodejs/wishem`). Verify `pnpm exec changeset status` gives the bumps of "Package Impact".
- [ ] 7.3 Run the test guide one time with its commands, with the Playwright browser for the steps of the page, and record each result that differs. Correct the guide in `design.md` to the real results, and the code when a result does not agree with a spec (report it).

## Workflow follow-up

- Run the break-test of the new modules of `workbench-app` before the final review (the workbench archive depends on the package).
- For the final review: turbo `build`, `typecheck`, and `test` with the filter `...@thrashplay/wishem-workbench-app`.
- Before the archive, compare each requirement that a delta spec modifies with `openspec/specs/wishem/` of `main` again. #897 and #898 change some of them. The archives of #897 and #898 come first: the MODIFIED text of "The component diagram of the page" has the scenario of #898, and the archive refuses a MODIFIED that drops a scenario of `main`.
- Archive the change after the final review, with the sync of its specs.
