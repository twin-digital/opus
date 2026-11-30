# Tasks

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. The plan builds on `main` at cdbdc124. When a name of `design.md` "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Exit code 75: each slot is busy; run the same command again, at most 40 times. Exit code 124, or no lock after 40 tries: stop and report it with the output of `lslocks`. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file (`pnpm --filter <package> exec vitest run <file>`).
- An automated test with real processes keeps a margin: each time limit is at least 3 times the expected time, each wait has its own limit that is less than the test timeout, the test timeout is more than the sum of its waits and actions, and the test leaves no process and no open port, on a pass or on a failure. Each `fetch` of a test has `AbortSignal.timeout`. Each test file with real processes or a browser ends in less than 150 seconds: when a new test makes a file take more, put it in a new file, and give the measured time in the report.
- A test waits for a known event: the result of a `submit`, an `applied` message whose part holds the new value, `onAssetScan` or `onAssetWrite`, a resolved promise of the test, or a line of the output of a command. A delay or a poll is not a known event: a new test uses no `eventually()`, no `pause()`, and no `setTimeout` as a wait.
- A test of a read that is not complete, or of a limit, holds the read at a promise of the test (the function `readBytes` is the hold point), and sets `answerMs` itself. No test sends a signal during a start.
- The children of `childProcessLauncher` run `dist/product-construct-process.js`. A task with such a test (4.3, 4.4, 5.1, 5.2, 7.3, 8.1, 8.2) builds before the first failing run and after each change of a source: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-construct-manager` (it builds the dependencies too). A test that runs `dist/cli.js` uses the filter `@thrashplay/wishem-command`, and a test of a product build uses `@thrashplay/wishem-product-build`.
- A test that writes a file that the file watch reads writes a temporary file whose name starts with `.` in the same folder, and then renames it.
- A test that restores a value uses `RING` (`H1`, 2 by 2) and `RING2` (`H2`, 3 by 1): each restored value differs from the current value.
- Ports: each test server uses port 0, except the Playwright server of Task 5 (4194), and a second start at the port that the first start got from port 0 (guide steps 9c and 13a).
- Write scripts, notes, and the report only in `.superpowers/` of the worktree. The report file has the extension `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not run the hooks. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The bytes handler, and the bytes of startConstruct

Read: design.md D1, D2, D3, D4, D7, D15, "Interfaces" (host-nodejs: `bytes-handler.ts`, `content-hash.ts`), "Examples", "Failure Modes"; spec `wishem/host-nodejs/bytes-server` (all)

Files: `host-nodejs`: `src/content-hash.ts` (new), `src/describe-bytes.ts`, `src/byte-store.ts`, `src/model-bytes.ts`, `src/bytes-handler.ts` (new), `src/bytes-handler.test.ts` (new), `src/start-construct.ts`, `src/start-construct.bytes.test.ts` (new, or the test file of `main` for bytes), `src/index.ts`, `README.md`

Interfaces: produces `contentHash` (moved), `BytesSource`, `RequestHandler`, `createBytesHandler`, `withBytes`

- [x] 1.1 Move `contentHash` to `content-hash.ts`, and change each import (`grep -rn contentHash nodejs/wishem --include=*.ts`). Write a test that `bytes-handler.ts` and `content-hash.ts` import `image-size` through no module (bundle or walk the imports, as the module check of `product-build` does). Verify the tests of `host-nodejs` that use bytes pass.
- [x] 1.2 Write failing tests in `bytes-handler.test.ts` with a real `http` server on port 0 for each scenario of the first five requirements of the spec that needs no browser: the exact status, body, and headers of D2 and D3 (`Vary: Origin` on each status); `HEAD` with each status; a path with a query; `--path-as-is` forms (send the raw path with `http.request`); a hash in a percent-encoded form; a key of `Object.prototype` (`/bytes/constructor`); two sources (order, the media type of the source that gave the bytes, a first source with an entry and no bytes, a first source whose `entries()` throws and a second with bytes → 200, and with no bytes → 503); entries of an untrusted source (`entries()` gives `null`, a text, or an object whose value of the hash is `null`, `{ mediaType: 5 }`, or `{ mediaType: 'image/png\r\nx: y' }` → 404 with no call of `read`, and the next request of a correct hash gets 200); a client that closes the connection while the read waits at a promise of the test, and then the end of the read (no error, the next request gets 200); `withBytes` with `next` and with no `next`. Then write the handler. Verify the tests pass.
- [x] 1.3 Write failing tests for each scenario of "startConstruct serves the bytes of its stores", with `startConstruct` on a `mkdtemp` folder with a mounted product: `H1` with the bytes and headers, a new version (wait for the part `product-bytes` with `H2`), the old hash, `/snapshot`, and a construct with no product (the bytes of the store `store`). Then change the two calls of `serveHub`. Verify the tests pass.
- [x] 1.4 Write the README part (the path, the statuses, the headers, `createBytesHandler`). Verify `lint`, `typecheck`, `test` (split by file), and `build` pass for `@thrashplay/wishem-host-nodejs`, and `typecheck` passes for `@thrashplay/wishem-product-build`.

## Task 2: bytesUrl in the TypeScript remote port

Read: design.md D1, D5, "Interfaces" (hub), "Examples" (the first table); spec `wishem/hub/link` (all)

Files: `hub`: `src/types.ts`, `src/link/bytes-url.ts` (new), `src/link/bytes-url.test.ts` (new), `src/link/open-link.ts`, `src/link/connect-link.ts`, the test files of the two, `src/index.ts`, `LINK.md`, `README.md`

Interfaces: produces `RemotePort`, `RemoteLink.ports` of `RemotePort`, `OpenLinkOptions.url`, `ConnectLinkOptions.onLink(ports: readonly RemotePort[])`

- [x] 2.1 Write failing tests in `bytes-url.test.ts` for the five rows of the table of "Examples", and for a hash with a space and a `/`. Then write the function (D5). Verify the tests pass.
- [x] 2.2 Write failing tests for each scenario of "A remote port gives the URL of bytes" and "The URL of bytes needs no open link": `openLink` with `url` and with no `url` (the exact error on the call, and the link works), after the end of the link, `connectLink` (its address, before and after a new connection), a local port has no `bytesUrl`. Then change the code. Verify the tests pass.
- [x] 2.3 Write the section of the bytes in `LINK.md` after "The address" (path, derivation, statuses, headers), and the README. Verify `lint`, `typecheck`, `test`, and `build` pass for `@thrashplay/wishem-hub`, and `typecheck` passes with no change in `@thrashplay/wishem-construct-manager`, `@thrashplay/wishem-renderer-react`, `@thrashplay/wishem-workbench-app`, `@thrashplay/wishem-pixi-page`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-renderer-godot`.

## Task 3: bytes_url in the Godot remote port

Read: design.md D6, "Examples" (the first table); spec `wishem/renderer-godot/remote-port`

Files: `renderer-godot`: `godot/wishem/remote_port.gd`, `godot/wishem/link_client.gd`, `godot/tests/test_remote_port.gd`, `godot/tests/test_link_client.gd`, `README.md`

Interfaces: produces `RemotePort.bytes_url(hash: String) -> String`

- [x] 3.1 Write failing tests in `test_remote_port.gd` (a base, an empty base, a hash with a space and a `/`, the default of the parameter) and in `test_link_client.gd` (the five rows of the table of "Examples", with the URL of each port that the client gives). Then change the two files (D6). Verify `pnpm --filter @thrashplay/wishem-renderer-godot test:godot` passes.
- [x] 3.2 Write the README part, with the sentence that the relay of the runner carries one TCP connection (design.md "Follow-up"). Verify `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-renderer-godot`.

## Task 4: The bytes of a product construct

Read: design.md D2, D8, D9, "Interfaces" (construct-manager), "Sequence", "Container diagram", "Examples" (IPC), "Failure Modes"; spec `wishem/workbench/construct-manager` (all), spec `wishem/architecture/diagrams` (scenarios "A product construct runs in a process of its own", "The wishem command runs the product constructs", and "The construct manager runs the product constructs")

Files: `construct-manager`: `src/product-construct.ts`, `src/product-construct-process.ts`, `src/process-bytes.ts` (new: the pending requests of the child), `src/process-bytes.test.ts` (new), `src/launchers.ts`, `src/launchers.bytes.test.ts` (new), `src/product-construct.test.ts`, `README.md`; `command`: `src/cli.ts`; `workbench-app`: `scripts/start.ts` (only the option of the launcher); Docs: `nodejs/wishem/docs/architecture/render.mjs`, the images, `README.md`

Interfaces: consumes `withBytes` (Task 1); produces `ReadBytes`, `readBytes` of `ProductConstructOptions`, `ChildProcessLauncherOptions`, and `InProcessLauncherOptions`, and the messages `bytes` and `bytes-answer`

- [x] 4.1 Write failing tests in `product-construct.test.ts` for both scenarios of the MODIFIED requirement, for a construct with `bytes` and `readBytes` on port 0 (`H1` 200; a hash with no entry 404 and no call of `readBytes`), with a `handleRequest` beside it, with `readBytes` and no `bytes` (404 with `Cache-Control: no-store`), and with no `readBytes` (404). Then change `product-construct.ts` and `inProcessLauncher`. Verify the tests pass, and the module check tests of `product-build` pass.
- [x] 4.2 Write failing tests in `process-bytes.test.ts` for the pending requests of the child with a fake channel: two requests with the answers in the other order, no bytes, `error`, the limit (`answerMs` of the test), a late answer, an answer with an unknown `request`, a send that fails (rejects). Then write `process-bytes.ts`. Verify the tests pass.
- [x] 4.3 Write failing tests in `launchers.bytes.test.ts` with real child processes for each scenario of "The product construct process gets bytes through its IPC channel", "The parent limits the requests for bytes", and "A hash that play does not have": `readBytes` of the test is the hold point. For "The permission model stays", compare `spawnargs` of the two starts. For "A stop during a read", request, wait for the call of `readBytes`, close the construct, wait for the exit, then resolve the read: no `unhandledRejection`, and `ended` of the construct does not resolve with an error. For "Many requests at the same time" and "A read that does not end", a script of the product sends the requests with `process.send`, and writes one line for each answer; each read is held. After the line of the answer of request 261 (`error`), `readBytes` was called 4 times; the end of one read gives the fifth call. With `answerMs` of the test, the line of a read that does not end has `error`, the next request gets the slot, and the later end of the read gives no line. After the `close` of the child, the end of a held read gives no call of a waiting request. Send a `bytes` message with a text that is not a hash from a script of the product (`process.send`): `readBytes` is not called and the construct runs. Then change `launchers.ts` and `product-construct-process.ts` (D9). Verify the tests pass.
- [x] 4.4 Give `readBytes` in `command/src/cli.ts` and `workbench-app/scripts/start.ts`. Write a failing test in a test file of `command` with a real start for "The bytes of play" first. Verify it passes after a `build` of `@thrashplay/wishem-command`.
- [x] 4.5 Change the IPC labels and the rows of the architecture document (design.md "Container diagram"); run `node nodejs/wishem/docs/architecture/render.mjs`, look at the rendered image in each theme, and run `render.mjs --check`. Do not change the label of Bug #943. Write the README part. Verify `lint`, `typecheck`, and `test` (split by file) pass for `@thrashplay/wishem-construct-manager` and `@thrashplay/wishem-command`.

## Task 5: The bytes at the address of the workbench page

Read: design.md D2, D10, D3 (the probes), D4, "Interfaces" (host-nodejs), "Container diagram", "Failure Modes", "Limits of the result", test guide steps 9 to 11 (with 9a, 9b, and 9c); spec `wishem/workbench/stage`, spec `wishem/workbench/start` ("The page address also carries the link"), spec `wishem/host-nodejs/bytes-server` ("A response with bytes permits a cache with no limit"), spec `wishem/architecture/diagrams` (scenarios "A page that gets bytes" and "The page connects through the Vite development server")

Files: `workbench-app`: `scripts/start.ts`, `scripts/product-bytes.ts` (new: the plugin), `src/product-bytes.test.ts` (new), `src/start.bytes.guide.test.ts` (new), `scripts/e2e-server.ts` (mode `--bytes`), `playwright.config.ts`, `tests/bytes.guide.spec.ts` (new), `README.md`; Docs: `nodejs/wishem/docs/architecture/render.mjs`, the images, `README.md`

Interfaces: consumes `createBytesHandler` (Task 1), `bytesUrl` (Task 2), `LaunchedConstruct.reader`, `ConstructManager.running`, `Construct.bytes.product.read`

- [x] 5.1 Write failing tests in `start.bytes.guide.test.ts` with a real `startWorkbench` on port 0 for each scenario of the spec, with `bytesUrl` of a `connectLink` at `/link` and at `/constructs/play/link`; a page file and `/list` of the product views as before; `POST` 405 and a foreign `Origin` 403 at both routes; one `fetch` of `/bytes/<H1>` at the port of `play` itself (it fails when `readBytes` is removed from the launcher of `start.ts`); `Vary` with one value at both routes; `play` after a stop (404) and a new start (200). Write the guide steps 9a, 9b, and 9c in the same file, each with a `connectLink` client that stays open and waits for an `applied` event: 9b also reads `assets/ring.png` after `onAssetWrite`; 9c closes `startWorkbench`, starts it again at the same ports, and waits for the next `onLink` of the client. Write failing tests in `product-bytes.test.ts` with the plugin, a real `http` server, and a manager with a fake reader: the media type of `product-bytes` wins over the one of `play`; a part `bytes` that is `null` or a text, or whose value of the hash is `null`, `{ mediaType: 5 }`, or has a media type with a line break, gets 404 and the next request 200; a reader that throws gets 503; a handler that rejects gets 503, with no `unhandledRejection`. On `main` each of these requests gets the page or 404. Then write the plugin and the proxy key (D10). Verify the tests pass.
- [x] 5.2 Add the mode `--bytes` (port 4194) to `e2e-server.ts`, a Playwright project and web server for it (as for `refs.guide.spec.ts`), and failing tests in `bytes.guide.spec.ts`: an `<img>` of each route draws `RING` (2 by 2, its pixels through a canvas); guide step 9a (the open page waits for the `applied` event of `H2`, and an `<img>` of each route draws 3 by 1); an SVG with a `<style>` draws its colour; an SVG with a `<script>` opened as a page does not run it (the script sets an attribute of the root element; the test reads it after the `load` event); a second page of the same context reads the URL, and the test sees `transferSize` 0 and no request at the server (count the requests with a middleware of the `--bytes` server). Break one time the `Cache-Control` and one time the `Content-Security-Policy` of the handler, show that the tests fail, and restore them. Verify `pnpm --filter @thrashplay/wishem-workbench-app test:ui` passes for the project (`WISHEM_E2E_SERVERS` selects it).
- [x] 5.3 Change the labels, the components of the workbench process, the alt texts, and the rows; render, look at each theme, `render.mjs --check`. Write the README part. Verify `lint`, `typecheck`, and `test` (the files of the task, and the test files of `main` for the server) pass for `@thrashplay/wishem-workbench-app`.

## Task 6: The page servers and the sample construct

Read: design.md D11, D12, D13, "Interfaces" (`model-files.ts`, three-renderers), "Container diagram", test guide step 12; specs `wishem/renderer-html/react-page`, `wishem/renderer-pixi/page`, `wishem/renderers/sample-construct`, spec `wishem/architecture/diagrams` (scenarios "The PixiJS process serves the PixiJS page" and "The React page draws the sample construct")

Files: `host-nodejs`: `src/model-files.ts` (new), `src/model-files.test.ts` (new), `README.md`; `browser-server`: `src/link-page.ts`, `src/link-page.bytes.test.ts` (new), `README.md`; `three-renderers`: `src/sample-construct.ts`, `src/sample-construct.bytes.test.ts` (new), `README.md`; `pixi-page`: `README.md`; Docs: `nodejs/wishem/docs/architecture/render.mjs`, the images, `README.md`

Interfaces: consumes `createBytesHandler` through `startProductConstruct` (Task 4); produces `assetFilesByHash`, `readVerified`, `createModelBytesReader`, `SampleConstructOptions.modelFolder`

- [x] 6.1 Write failing tests in `model-files.test.ts`: a hash with an asset file, two files of one hash (the first is changed, the second is correct), a changed file, no file, no map, a map that is not correct, `bytesFolder` with and without the file, a wrong file in `bytesFolder`, and a folder in place of a file (rejects). Check that the module imports no `image-size`. Then write it (D13). Verify the tests pass.
- [x] 6.2 Write failing tests in `link-page.bytes.test.ts` with a real page server and a construct with bytes on port 0, for each scenario of the two page specs (status, headers, body, `HEAD`; after the construct closes: 502, at most one line, and the page works; a file of the page as before). Then change the proxy key (D11). Verify the tests pass.
- [x] 6.3 Write failing tests in `sample-construct.bytes.test.ts` for each scenario of "The sample construct serves the bytes of its model folder", for the part `bytes` in the `welcome` of a client, for an entity hash that only the hidden store has, and for a model folder that the start rejects with a message: a model that `validateModel` refuses, a problem, an edit, and a restore of `readModelBytes` (no file changes, and no port stays open). Then change `sample-construct.ts` (D12). Verify the tests pass.
- [x] 6.4 Change the labels and rows; render, look at each theme, `render.mjs --check`. Write the README parts. Verify `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-host-nodejs` (the new file), `@thrashplay/wishem-browser-server`, `@thrashplay/wishem-three-renderers`, and `test` for `@thrashplay/wishem-pixi-page`.

## Task 7: The bytes of a product build

Read: design.md D8, D13, D14, "Container diagram", "Failure Modes", test guide steps 13 and 13a; specs `wishem/distribution/product-build`, `wishem/distribution/product-process`, spec `wishem/architecture/diagrams` (scenario "The wishem command builds a product")

Files: `product-build`: `src/build/build-product.ts`, `src/build/build-product.bytes.test.ts` (new), `src/run/product-process.ts`, `src/run/product-process.test.ts`, `src/run/main.serve-bytes.test.ts` (new), `src/build/readme.txt` when it lists the files of a build, `README.md`; Docs: `nodejs/wishem/docs/architecture/render.mjs`, the images, `README.md`; `nodejs/wishem/docs/glossary.md` (**Product build**)

Interfaces: consumes `createModelBytesReader` (Task 6), `ProductConstructOptions.readBytes` (Task 4)

- [ ] 7.1 Write failing tests in `build-product.bytes.test.ts` with a real build for each scenario of the spec `product-build`: the exact list of `bytes/`, the archive holds the same files, no `image-size` in the bundles and notices; and an entity hash with no bytes in the hidden store (the `BuildError` and its line, and no build). Then change `build-product.ts` (D14). Verify the tests pass.
- [ ] 7.2 Write failing tests in `product-process.test.ts` for each scenario of the spec `product-process`, and for the MODIFIED requirement (each scenario, with the page handler beside the bytes). Then change `product-process.ts`, and rename its local function `readBytes` to `readByteEntries`. Verify the tests pass.
- [ ] 7.3 Write `main.serve-bytes.test.ts` with the real `run.mjs` (`makeRunBuild`, `--port 0`): `H1` from `model/assets/`, `H2` from `bytes/`, with the page and with no page, the flags of the permission model, a changed asset file (404) and its restore (200), and guide step 13a with a `connectLink` client that stays open (the second start uses the port of the first start). Break the verify of the hash on purpose and show the failing run. Verify the test passes, and that no process stays.
- [ ] 7.4 Change the label, the rows, and the alt text; render, look at each theme, `render.mjs --check`. Write the README and the glossary entry. Verify `lint`, `typecheck`, and `test` (split by file) pass for `@thrashplay/wishem-product-build`.

## Task 8: The test guide, the documents, and the changesets

Read: design.md "The test guide", "Limits of the result", "Package Impact", "Blueprint changes", "Examples"; spec `wishem/host-nodejs/bytes-server` (the last requirement); spec `wishem/workbench/construct-manager` ("A product construct serves the bytes of the product")

Files: `command`: `src/cli.serve-bytes.guide.test.ts` (new), `src/cli.serve-bytes-play.guide.test.ts` (new), `README.md`; `workbench-archive`: `tests/project.guide.test.ts` (one check); Docs: `nodejs/wishem/docs/concepts.md`, `docs/glossary.md`, `docs/architecture/README.md` (a last compare with the code); `.changeset/`; `openspec/changes/897-serve-bytes/design.md` (8.5)

Interfaces: consumes the behavior of Tasks 1 to 7 and the helpers of `command/src/test/bytes-guide.ts`

- [ ] 8.1 Write `cli.serve-bytes.guide.test.ts` for steps 1 to 4 and 8, and `cli.serve-bytes-play.guide.test.ts` for steps 5 to 7, with the real `dist/cli.js` on port 0, the exact statuses, bodies, and headers of the guide, and the waits of the rules. Break the handler of `start-construct.ts` and the answer of `launchers.ts` on purpose, and show the failing runs. Verify `build` for `@thrashplay/wishem-command`, and `test` for each file; give the measured times.
- [ ] 8.2 Add to the step of `project.guide.test.ts` that saves `RING2`: `fetch` of `/bytes/<H2>` at the address of the page of `wishem workbench` gives 200 and the bytes. Give the time of the file before and after. Verify `test:ui` passes for the file.
- [ ] 8.3 Write `concepts.md` and `glossary.md` (design.md "Blueprint changes"). Compare each README and each row of the architecture document with the code of Tasks 4 to 7.
- [ ] 8.4 Remove `.changeset/897-plan.md`. Add one changeset for each distinct change of "Package Impact" (`897-01-…md` and more), and one combined `patch` changeset for the dependents. Read the dependents with `grep -l` on the `package.json` files of `nodejs/wishem`. Verify `pnpm exec changeset status` names no package without a changeset.
- [ ] 8.5 Run the test guide by hand one time with its commands, and record each result that differs. Correct the guide in `design.md` to the real results, and the code when a result does not agree with a spec (report it).

## Workflow follow-up

- Run the break-test of each package that the change changes and that other packages depend on (`hub`, `host-nodejs`, `construct-manager`, `browser-server`) before the final review.
- The final review runs `build typecheck test` with the turbo filters `...@thrashplay/wishem-hub` and `...@thrashplay/wishem-host-nodejs`.
- Before the archive, compare each requirement that a delta spec modifies with `openspec/specs/wishem/` of `main` again.
- Archive the change after the final review, with the sync of its specs.
- Do the comments of "Follow-up" in `design.md` (#899, #916), and give the section "Meets #911" to #911.
