# @thrashplay/wishem-product-build

The product build of Wishem. The builder reads `src/` of its own package, so it runs from a checkout of the repository and from an installed workbench. This package holds the product process and the construct process (the programs that an end user runs with `node run.mjs` in a product build), the product page, and the builder that `wishem build` calls.

## The product process and the construct process

A product build has two processes.

- `run.mjs` is the product process (`src/run/main.ts`). It checks the version of Node.js and the options, starts the construct process, starts the Godot application with `--godot`, and starts the task process at the first task. It loads no script and no module of the hub.
- `construct.mjs` is the construct process (`src/run/construct.ts`). It reads `product.json`, `model/`, and `bytes.json` (when it exists) of the build folder. It starts the product construct (a hub with the parts `time`, `update`, and `store`, and the part `bytes` when the build holds `bytes.json` or a script has a task, the scripts of the build, a clock, and the link at `/link`). It serves the files of `page/` on the same port, and listens only on `127.0.0.1`. It writes its lines to the terminal of `run.mjs`. With `--tasks`, it is the task process (see Tasks). When it serves the link, it sends the IPC message `{ type: 'listening', linkUrl }`.

```
$ node run.mjs
wishem: product sample-product
wishem: 4 component types, 1 entity
wishem: the game waits for Start on the page
wishem: page at http://127.0.0.1:4770/
wishem: link at ws://127.0.0.1:4770/link
```

| Option                                    | Effect                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `--port <number>`                         | Listen on this port. Default 4770. Use `0` to let the system select a port.                |
| `--paused`                                | Start with the time stopped, in each mode. A build with a page also prints the start line. |
| `--godot <path> [-- <godot argument>...]` | Start the Godot application with `godot/product.pck`. Arguments after `--` go to Godot.    |

`run.mjs` starts `construct.mjs` with the arguments `[--port <n>] [--paused] [--godot]`. `--godot` tells the construct process that the Godot application draws the run. `run.mjs` does not read `page/`.

The start mode of the construct process (`startProductProcess`):

| Build and options                     | `running` at the start | Start line                                      | Pause when the last page closes |
| ------------------------------------- | ---------------------- | ----------------------------------------------- | ------------------------------- |
| Page, no `--godot`                    | `false`                | `wishem: the game waits for Start on the page`  | Yes                             |
| No page, or `--godot`                 | `true`                 | None                                            | No                              |
| Page, no `--godot`, with `--paused`   | `false`                | The paused line, then the start line            | Yes                             |
| No page or `--godot`, with `--paused` | `false`                | `wishem: the time of the product starts paused` | No                              |

A page is a link whose subsystems are `product-page-<16 hexadecimal digits>-view` and `product-page-<16 hexadecimal digits>-input` (`src/link-ids.ts`). When a run that waits for the player has no page link left and `running` is `true`, the construct process submits `time/set-running` with `running` `false` from its input subsystem `product-process`. A link of a different client does not count as a page.

When a handler of a script throws, the construct process writes `wishem: the script <name> failed at the event <event>: <message>`, the time pauses, and the link stays up.

When the prop map of a script names a field that its component type does not have, the script waits. The construct process writes `wishem: the script <name> waits for the field <field> of the prop "<prop>"`, and the time does not pause.

When script code makes an asynchronous error (an unhandled rejection, an event `error` with no listener, or a callback that throws), the construct process writes `wishem: the script <name> has an asynchronous error: <message>` one time for each script and load, and it runs on. An error of the top-level code has the name of its script. A file that more than one script imports has the name of the script that loads first, in the order of the names. The construct process imports the scripts one after the other in that order. An error that no script made ends the construct process with exit code 1 and its text.

On `SIGINT` or `SIGTERM`, `run.mjs` sends `SIGTERM` to the construct process, stops the Godot application, and ends with exit code 0 when the construct process ends. The construct process stops the clock and the hub, closes each link, and releases the port. When the construct process ends for a different reason, `run.mjs` stops the Godot application and ends with its exit code (1 for a signal). A port in use gives exit code 1. A build with no Godot application refuses `--godot` with exit code 2.

The limits of the two processes:

- The stop: when the construct process does not end in 5 seconds after `run.mjs` sends it `SIGTERM`, `run.mjs` sends `SIGKILL`, prints `wishem: the construct process did not stop in 5 seconds`, and ends with exit code 1.
- The start: when the construct process does not send `listening` in 20 seconds, `run.mjs` sends `SIGKILL`, prints `wishem: the construct process did not start in 20 seconds`, and ends with exit code 1. When the construct process ends before `listening`, `run.mjs` ends with its exit code (1 for a signal).
- The end of `run.mjs`: the construct process stops when its IPC channel closes. A reaper (`startReaper` of `construct-manager`, file `src/reaper.ts`) also ends it. The reaper is a small detached Node.js process with no permission model. It checks `run.mjs` and the construct process about each 500 milliseconds, and sends `SIGKILL` to the construct process when `run.mjs` is gone. It ends the construct process also when a handler of a script blocks the event loop.
- A Godot application that `run.mjs` is starting when the construct process ends gets the stop in the same way as a Godot application that runs.

### Tasks

A task is a handler that a product script marks with `task` of `@thrashplay/wishem-scripts`. A task runs in a task process, never in the construct process. The task process has the flags of the construct process: `--permission`, `--allow-fs-read` for the build folder, and `--allow-net` on Node.js 25 or later. On Node.js 24, the permission model does not limit the network.

- `run.mjs` starts the task process (`node construct.mjs --tasks`) at the first task, and kills it when `run.mjs` ends. A build with no task starts no such process. The reaper of `startTaskProcess` kills it also when `run.mjs` is killed.
- The construct process attaches the task runner before `update/start`, only when a script has a task. It sends `task-run` and `task-stop` to `run.mjs` over IPC, and `run.mjs` (`src/run/task-relay.ts`) passes them to the task process and passes `progress` and `done` back.
- `construct.mjs --tasks` serves the tasks of the one set of scripts that `construct.mjs` bundles. It starts no product construct, serves no link, and listens on no port.
- A product script can import `task` from `@thrashplay/wishem-scripts`, also when `product/package.json` has no such dependency. The bundle holds one copy of the root entry of the package of the builder. A product package that imports `@thrashplay/wishem-scripts` stops the build.
- `bytes.put` of a task goes to the construct process as `task-bytes-put`. The construct process (`src/run/task-bytes.ts`) keeps the bytes in memory for the life of the process, adds the entry to the byte index, and answers with the hash. `bytes.get` reads the memory first, then the files of the build. `/bytes/<hash>` serves the bytes from memory. No file of the build holds them.
- The entry of a put has the size of the bytes and the media type of the task (normalized, or `application/octet-stream`). It has no width and no height, because the bundles hold no image reader.
- A build with a task and no `bytes.json` starts its construct with an empty byte index, so a put can add its entry. A build with no task and no `bytes.json` has no part `bytes`.
- The construct process prints a line `wishem: the script <name> runs a task at each tick of time/advance` at the start for each script that has a task on `time/advance`.

### Secrets

A task of a script that declares `secrets` in its sidecar reads the values in `context.secrets`. `run.mjs` reads the secret store of the user who runs it: `main.ts` gives `userSecretReader()` of `@thrashplay/wishem-host-nodejs/secret-store` to `relayTasks` as the option `readSecrets`. `relayTasks` with no `readSecrets` fails each task that declares a secret.

- The store is the file that `WISHEM_SECRETS_FILE` names (an absolute path). With no value, it is `%APPDATA%\wishem\secrets.json` on Windows, else `$XDG_CONFIG_HOME/wishem/secrets.json` or `~/.config/wishem/secrets.json`.
- `run.mjs` reads the store at each run of a task that declares a secret. It prints no line of the store at the start. The build holds no value.
- A missing secret fails the task with `The secret "<name>" is not in the secret store.`
- A relative `WISHEM_SECRETS_FILE` and a store that is not correct fail the task with the text of the error. The text of a store error holds the path of the store file, and the task status shows it.
- The parent of the task process applies the secret guard to each result, error, progress message, line, put, and get of the task process.
- A script of a build can get each secret of the store by its name. Run only builds that you trust.

### What a script can reach

A script is trusted code. `run.mjs` starts `construct.mjs` with `constructProcessOptions(buildFolder)` (`src/run/construct-options.ts`):

| Node.js version | Flags                                                                                   |
| --------------- | --------------------------------------------------------------------------------------- |
| 24              | `--permission` and `--allow-fs-read=<build folder>`                                     |
| 25 or later     | `--permission`, `--allow-fs-read=<build folder>`, and `--allow-net` (the link needs it) |

The environment of the construct process is empty. On Windows it holds only `SystemRoot`.

- A script reads the files of the build folder only (`construct.mjs`, `model/`, `page/`, and the other files of the build). It reads no file outside the folder.
- A script cannot write a file, start a process or a worker thread, or read an environment variable of the shell. A denied action fails with `ERR_ACCESS_DENIED`, and in a handler it is a fault.
- The network is not limited. Node.js 24 has no permission for it. On Node.js 25 or later, the process has `--allow-net`.
- The IPC channel to `run.mjs` stays open. A script can send a message on it.
- The permission model is not a boundary against code that is written to attack. Run only builds that you trust.

The tests set three variables that no end user sets. `WISHEM_TEST_CONSTRUCT_PRELOAD` gives the path of a preload for the construct process (`constructProcessOptions` adds `--import=<path>` and `--allow-fs-read=<path>`). `WISHEM_TEST_START_LIMIT_MS` gives the limit of the start in milliseconds (a positive integer). `WISHEM_TEST_GODOT_KILL_MS` gives the time in milliseconds between SIGTERM and SIGKILL for the Godot application (a positive integer, default 5000). The tests give these preloads:

- `src/run/hold-listen.ts` holds the listen call of the construct process until a signal.
- `src/run/hold-early.ts` holds `construct.mjs` before its listeners, so a signal ends it.
- `src/run/block-stop.ts` blocks the event loop at `SIGTERM`, so the construct process does not stop.
- `src/run/end-at-listening.ts` ends the construct process with exit code 5 when it sends `listening`.

## The product page

The product page is a React application. The product process serves its files from `page/` of the build. The page opens one link at `/link` of its own address, with one output subsystem and one input subsystem. It draws the part `store` with the React renderer and the React views of the product. It gives the views the input port. A view can call `wishem.send(name, values)`. The values are optional. The page then submits `update/send` for the component of the view, and the handler of the custom name in the script runs. While the part `update` holds a fault, the hub refuses the input.

The element of the views (`#root-views`) runs the player input subsystem (`usePlayerInput`) with the input maps of the bundle. It sends each `update/send` through the input port of the link. It has the focus after `Start`, so the keys work with no click. The prop `inputMaps` of `ProductPage` gives the maps. With no map, the page takes no key. When the time pauses, `Start` takes the focus, and the page sends the released values one time. While the cover shows, the page takes no key of an input map.

| State      | Status text                                                                                                                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connecting | `Connecting`                                                                                                                                                                                       |
| Linked     | No text                                                                                                                                                                                            |
| Fault      | `The game stopped because a script failed. See the terminal of run.mjs.` With the query parameter `log` (the game window): `The game stopped because a script failed. See the log: <value of log>` |
| Refused    | `The game did not start: <message>`, with the first problem or the reason                                                                                                                          |
| No link    | `No link. The page tries again.`                                                                                                                                                                   |

After a loss of the link, the page keeps the last picture and opens the link again. The page holds no hub.

The page shows the start control when the link is open, the part `time` has `running` `false`, and the part `update` holds no fault. The control is a cover over the views with one button. The button text is `Start` for 0 ticks and `Resume` for more ticks. The button gets the focus, and it is the first stop of the Tab key. A click, Enter, or Space submits `time/set-running` with `running` `true` through the input port, one time. The button is disabled until the result arrives. A refusal shows the refused text and enables the button. While the cover shows, `#root-views` has the attribute `inert`, and the button stops its `keydown` and `keyup` events, so no view gets them. When the cover goes, the focus moves to `#root-views`. A fault, a link that is down, and a state with no part `time` show no cover. The CSS is in `src/page/index.html` and uses system colours.

`#root-views` has `position: relative`. It is the containing block of the box of each entity that has a `Position` (`data-wishem-position`), and its top left corner is the origin of the position. The page draws a placed view at the same offset from that corner as the stage draws it from the corner of its picture. A view with no `Position` stays in the flow.

`pageConfig(views, outDir)` (`src/build/page-config.ts`) gives the Vite settings that build the page. It gives the virtual module `virtual:wishem-product-views`. That module holds the views table of each sidecar of the kind `react` in the folder `views`, with its view file, and no test file. A folder with no React view stops the build with `wishem: the folder <folder> holds no React view`. The build writes no source map.

`pageConfig` also gives the virtual module `virtual:wishem-product-input-maps`. Its default export is the table of `collectInputMaps` for each `<Name>.input.json` of the folder `views` that is a regular file with a code file name (a dot file, a link, and a folder do not count). The bundle holds the maps, and the page reads no map file.

## The part build

The subpath `part` (`@thrashplay/wishem-product-build/part`, file `src/part.ts`) holds the model subsystem `build` of a workbench with a project. It is browser-safe: it imports only types and `InputRefusedError` of `@thrashplay/wishem-hub`, and no `node:` module.

- `createBuildState({ project })` gives the subsystem with the ID `build`. The first part is `{ project, state: { status: 'idle' } }`.
- `buildInputs` makes the inputs `build/start` and `build/report`.
- `build/start` sets the state `running` with the `startSeq` of the input. While a build runs, it is refused.
- `build/report` is accepted only from the source `build-runner`. It sets `done` with a folder, or `failed` with the lines. A report with a `startSeq` that is not the `startSeq` of the running build changes nothing.

## The builder

`buildProduct(options)` (`src/build/build-product.ts`) writes the product build and its archive. It checks the output paths (it refuses a link as `out`; with `replace`, it accepts an earlier build or an empty folder, and follows no link; it refuses an `<out>.tar.gz` that is a folder, an input folder in `out`, and an `out` in an input folder), the model, the bytes of the model (`readModelBytes`), the product scripts (`checkProductScripts`), and the views before it writes a file. It then makes three bundles with Vite (the page, `run.mjs`, and `construct.mjs`) and writes the other files in `<out>.building` and `<out>.building.tar.gz`. When all steps pass, it moves the earlier build to `<out>.earlier` (and `<out>.earlier.tar.gz`), moves the new build to `out`, and removes the earlier build. When a step fails, it removes the staged files, and `out` and `<out>.tar.gz` do not change. When a rename fails, it moves each path back, and its `BuildError` says whether the earlier build is in place or names the path of the earlier build. A crash can leave `<out>.building` (with the marker file `.wishem-staging`, which the archive and the build do not hold) and, between the renames, the earlier build at `<out>.earlier`. Before each other step, the next build moves `<out>.earlier` and `<out>.earlier.tar.gz` back to `out` when `out` or its archive is missing, and then removes `<out>.building` and, when `out` exists, `<out>.earlier`. It removes a staging path only when it made it (the marker, an empty folder, a Wishem build, or an archive of the build); for any other path it stops with the reason `exists`. It stops with the reason `output` for an input folder in `<out>.building` or `<out>.earlier`. With product views, it also checks each input map of the views folder before it writes a file: the problems of `collectInputMaps`, and the component type of each correct map in the model. Each problem gives the line `wishem: the input map <Name> is not correct: <problem>` and the reason `views`. This check runs before the check for a React view. It rejects with a `BuildError`. Its `reason` is one of `exists`, `not-build`, `output`, `replace`, `model`, `product-scripts`, `packages`, `views`, `workbench-module`, `notice`, and `godot`. Its `lines` hold the lines for the terminal. When the product scripts folder is in a project (the side `product`), `construct.mjs` holds the code of each package that a product script imports, and of each package that such a package imports. For each name in `dependencies` of `product/package.json`, `product/node_modules/<name>` must be a link into a slot of `node_modules/.pnpm/` that holds a `package.json` (`isProductPackageFolder`, `src/build/installed.ts`). The builder runs no install. For each name that fails, it prints `wishem: the package <name> of product/package.json is not installed. Start the workbench to install the packages, then build again.`, stops with the reason `packages`, and writes no file. The check runs before `checkProductScripts`. A `package.json` with only `devDependencies`, and a scripts folder outside a project, do not stop the build. Before this check, the builder runs `outsideLinks(root)` and, for each link of the side `product` and each link with no side, prints `wishem: the link <path> leads to <target>, which is outside the project. A build bundles no file outside the project.`, stops with the reason `packages`, and writes no file.

In a project, the bundles hold only the files of the product. `productSources(scriptsFolder)` (`src/build/product-sources.ts`) gives the real paths of the root, the scripts folder, and the product packages (`sidePackageFolders(root, 'product')` of `scripts/node`). The guard `productImportsPlugin` judges each import of a product script and of a file of a product package. The import must resolve to a Node.js module, a virtual module, a file of a product package, or (for a script) a file of the scripts folder. An import with a query (`?`) is refused. A CommonJS `require` that nothing resolves stays a runtime `require`. The builder prints `wishem: the package <name> <version> imports <specifier>, which is not a file of a product package`, or `wishem: the product script <file> imports <specifier>, which is not a file of the product scripts folder or of a product package`, stops with the reason `packages`, and writes no archive. Each line has no ESC sequence and writes each other control character as `\u{<hex>}` (`printable`), and a package with no `version` gives `(no version)`. The page bundle has `viewImportsPlugin`: a view that imports a module of a product package or of `product/node_modules` stops the build with `wishem: the view <file> imports the package <name>; a view cannot use a product package`. After the bundles, `findProjectModule` (`src/build/module-check.ts`) refuses a module below `product/`, `workbench/`, or `node_modules/.pnpm` that is not a script, a view, a module of the dependency closure of the root entry of `@thrashplay/wishem-scripts`, or a file of a product package (the page bundle also refuses a package module and an absolute module outside the project and Wishem), with the line of `findWorkbenchModule`. The closure holds the files of the package of `@thrashplay/wishem-scripts` that its root entry imports, and the packages of the closure of its `dependencies`.

| File                      | Content                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `run.mjs`                 | The product process in one file. It holds no script and no hub.                                                  |
| `construct.mjs`           | The construct process in one file, with each dependency, the scripts, and the product packages that they import. |
| `model/`                  | A copy of the model folder, with no `.wishem/` folder and no `bytes/` folder at its top.                         |
| `bytes.json`              | The entry of each hash of the model that has bytes (only when one or more hashes have bytes).                    |
| `bytes/`                  | One file `<hash>` for each hash of `bytes.json` that no asset file of `model/asset-files.json` holds.            |
| `product.json`            | `name`, `stepMs`, `page`, and `godot`.                                                                           |
| `README.txt`              | How to run the build (`src/build/readme.txt`).                                                                   |
| `NOTICE.txt`              | The notice of the build, with the line `All rights reserved.`.                                                   |
| `THIRD-PARTY-NOTICES.txt` | The name, the version, and the licence text of each third-party package.                                         |
| `page/`                   | The product page, with `--product-views`.                                                                        |
| `godot/product.pck`       | The Godot pack, with `--godot-views`. `exportGodotPack` makes it in Docker.                                      |

- The page bundle uses `pageConfig`. The bundles of `run.mjs` and `construct.mjs` use `runConfig` (`src/build/run-config.ts`) with `entry: 'run'` or `entry: 'construct'`. Each one is an SSR build with `ssr.noExternal: true`, of `src/run/main.ts` or `src/run/construct.ts`. In `construct.mjs`, the module `virtual:wishem-product-scripts` replaces `src/run/product-scripts.ts` with a function `load` that imports the code file of each script of `--product-scripts` with its own dynamic import, in the order of the names, and gives the sidecars (or with a function that gives an empty list). `construct.ts` runs each import in the scope of its script and checks the sources with `checkScripts`. `run.mjs` holds no script.
- The bytes of the model: an asset file that holds bytes that `state.json` does not name, a missing asset file, and a `bytes` value whose hash has no bytes stop the build with a problem that names the file or the hash. An item image with no bytes gives a warning, and `bytes.json` has no entry for it. For each hash of `bytes.json` that no asset file in the map of the copied `model/` holds (`createModelBytesReader`), `buildProduct` writes `bytes/<hash>` from the asset file of an asset value with that hash in the copied `model/` (found with the map or by content), or else from a byte file of the product (`bytes/<hash><extension>`, `readByteFile` of `host-nodejs/model-files`), or else from the hidden store. It uses only bytes that agree with the hash. When it cannot read the bytes of a hash, it stops with the line `wishem: the bytes of <hash> cannot be read`. A build with no such hash has no `bytes/` folder. The bundles of `run.mjs` and `construct.mjs` hold no module of `image-size`: the construct process reads `bytes.json` and does not describe bytes. The entry of a put of a task has no image size.
- `findWorkbenchModule` (`src/build/module-check.ts`) checks the modules of the three bundles. A module of `workbench`, `workbench-app`, `command`, `vite`, or of `construct-manager` refuses the build before the archive. The allowed modules of `construct-manager` are `product-construct`, `ids`, `reaper`, `task-process`, `task-process-child`, `script-process`, `process-bytes`, and `secret-guard`.
- The load check: `checkLoad` (`src/build/load-check.ts`) forks `construct.mjs --check` of the build with `constructProcessOptions`, `cwd` set to the build folder, an IPC channel, and a reaper. It reads and drops all output. It never rejects. It gives `loaded`, `failed` (the text and the stack of the message `load-failed`), `limit` (the limit is 20 seconds, and the check process gets `SIGKILL`), or `exit` (the process ended with no answer). `loadCheckLine` gives the line of `limit` and `exit`. `BuildProductOptions` has `loadCheckMs` and `loadCheckPreload` for tests. `construct.mjs` has the source map `construct.mjs.map` (`sourcemap: 'hidden'`, `sourcemapExcludeSources: true`: no source text). The builder removes a map of an earlier run before it makes the bundle, and removes the map after the load check.
- The package line (`src/build/package-line.ts`): `reasonLine` gives one line of at most 500 characters (it removes ESC sequences, writes each control character as `\u{<hex>}`, and takes the line after `Caused by:`). `packageLine` gives `wishem: the package <name> <version> cannot run in the product construct: <reason>`. `bundleErrorPackage` finds the product package in the text of a bundle error (a relative path resolves against `process.cwd()`). `stackPackage` maps the frames of `construct.mjs` through the source map to a product package. A load failure in no product package gives `wishem: the product scripts cannot be loaded in the build: <reason>` (reason `product-scripts`). A package line has the reason `packages`.
- `node construct.mjs --check` loads and checks the scripts, sends `loaded` or `load-failed` over IPC, prints a line, and ends with exit code 0 or 1. A package can detect `--check`: it is a diagnostic. `node run.mjs` is the way to run a build.
- `writeNotices` (`src/build/notices.ts`) reads the licence file of each third-party package. A package with no licence file stops the build. A product package that a bundle holds gets an entry. A package with no `version` (or no `name`) gets the base name of its folder and `(no version)`. A package with a name that starts with `@thrashplay/wishem-` is not a third party and gets no entry. The option `notice` of `NoticeOptions` gives the text of `NOTICE.txt`. The default is the notice of a product build.
- `writeArchive` (`src/build/archive.ts`) writes the `.tar.gz` archive with the folder under its own name. `tar` extracts it on Linux, macOS, and Windows 10 or later.

## Tests of the test guide

`pnpm test:ui` runs the tests that do the steps of the test guide with real processes. It needs Docker.

| File                              | Runner        | Steps of the guide                                                                                                                                                  |
| --------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/build.guide.test.ts`       | `node --test` | 1, 2, 3, 5, 6, 7, 8, 9, 12: the real `wishem build` command and `node run.mjs` (the start line and 0 ticks with no input)                                           |
| `tests/page.ui.test.ts`           | Playwright    | 4, 6, 7: the page of the extracted build in the browser container (`scripts/browser-server.ts`)                                                                     |
| `tests/images.page.ui.test.ts`    | Playwright    | The page of a build with an image asset: the image, a stop, and a new start                                                                                         |
| `tests/start.page.ui.test.ts`     | Playwright    | 2 to 8: the start control (focus, Enter, two pages, reload, close, `--paused`, fault, click on the cover, axe, 320 px)                                              |
| `tests/input-map.page.ui.test.ts` | Playwright    | Steps 18 and 19 of [the player input guide](../docs/milestones/player-input.md): the keys of the input map on the page of a build, no scroll, Tab, a pause, and axe |
| `tests/godot.ui.test.ts`          | `node --test` | 10, 11: the build with the Godot pack, run in a container of the Godot image                                                                                        |

- Each test uses port 0, or the port of its own run. No fixed port is in use.
- `tests/godot.ui.test.ts` builds a missing Godot image before its test (`ensureImage` of `renderer-godot`). The limits of the test do not include the image build.
- Each test builds the sample product once, extracts the archive in a folder outside the repository, and removes each process group and each container of its own run.
- `scripts/run-in-godot-image.ts <archive> [--paused]` extracts a build in a container of the Godot image and runs `node run.mjs --godot godot` with a virtual display. Run it with `node scripts/run-in-godot-image.ts <archive>`: `pnpm run-in-godot-image` ends by the signal on Ctrl+C, and the shell shows 130. Ctrl+C before the line `connected (link 1)` does nothing.

## Tests of the processes

The construct process cannot run from source under the permission model. Each test file of `run.mjs` makes its real builds in `beforeAll` (`main.secrets.test.ts`: in each test) with `makeRunBuild` (`src/run/run-build.ts`: `buildProduct` with the scripts of the test, no page, and a fake `exportPack` that writes `godot/product.pck`, so no Docker starts). One build takes about 0.2 seconds. Each test runs `node run.mjs` of a build with `runProduct` (`src/run/run-process.ts`) in its own process group, and `afterEach` ends each group.

| File                            | Builds | Content                                                                                                                                           |
| ------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.usage.test.ts`            | 1      | The options, the usage errors, the refusal of Godot, the ports                                                                                    |
| `main.test.ts`                  | 3      | The lines of the product, the two processes, the fault line, `--paused`, a bad model                                                              |
| `main.stop.test.ts`             | 1      | The stop on a signal, the hold points, the kill of a construct process that does not stop                                                         |
| `main.end.test.ts`              | 3      | `SIGKILL` of `run.mjs`, the start limit, the port in use, the end of the construct process, Godot                                                 |
| `main.godot.test.ts`            | 1      | The arguments of Godot, a Godot that does not start, the stop of Godot, a Godot that ignores `SIGTERM`                                            |
| `construct-send.test.ts`        | 2      | `update/send` of a custom name through the link, and its refusal while a fault is held                                                            |
| `construct-permissions.test.ts` | 4      | A read, a write, a child process, and an environment variable of a script; the flags                                                              |
| `main.tasks.test.ts`            | 3      | The task process of a build: no process before the first task, a task against the fake service, the bytes in memory, the reaper                   |
| `main.secrets.test.ts`          | 4      | The secret store of a build: a task with its secret, a refused result, a missing secret, a relative `WISHEM_SECRETS_FILE`, a build with no secret |

## Release steps

The sample product build is a file (`sample-product.tar.gz`) of the release `@thrashplay/wishem@<version>`. The script `release-assets` of `@thrashplay/wishem` writes it, and the CI job `release-assets` uploads it. The release steps are in [`workbench-archive/README.md`](../workbench-archive/README.md#release-steps).

Each archive has the notice "All rights reserved." Wishem has no licence. Each npm package of Wishem stays private, and nothing is published to npm.

## Code

- `src/part.ts`: the part build and its inputs (subpath `part`).
- `src/run/product-process.ts`: `startProductProcess`, which the construct process calls.
- `src/run/static-files.ts`: the handler of the files of the page.
- `src/run/product-scripts.ts`: `load(run)`, which gives the sources of the product scripts. The builder replaces this module in `construct.mjs` with one dynamic import for each script, in the order of the names.
- `src/run/main.ts`: the entry of `run.mjs` (the product process).
- `src/run/construct.ts`: the entry of `construct.mjs` (the construct process).
- `src/run/construct-options.ts`: `constructProcessOptions`, the flags and the environment of the construct process.
- `src/run/task-relay.ts`: `relayTasks`, the task process of `run.mjs` and the relay of the task messages and the bytes messages.
- `src/run/task-bytes.ts`: `createTaskBytes`, the memory store of the bytes that tasks put.
- `src/run/godot.ts`: `startGodot`, the start and the stop of the Godot application.
- `src/run/hold-listen.ts`, `hold-early.ts`, `block-stop.ts`, `end-at-listening.ts`: the test preloads.
- `src/run/task-build.ts` and `src/run/fixtures/`: test support. A real build of the fixture products with a task (with an asset, with no asset, and `task-secrets` with a declared secret).
- `src/test-setup/secrets-file.ts`: test support. Each test file gets its own secret store file.
- `src/run/run-build.ts`, `src/run/run-process.ts`, and `src/run/stop-support.ts`: test support. A real build with the scripts of a test, and `node run.mjs` in its own process group.
- `src/page/`: the product page (`ProductPage`, `main.tsx`, `index.html`).
- `src/build/page-config.ts`: `pageConfig` and `inputMapFiles`.
- `src/build/build-product.ts`: `buildProduct` and `BuildError`.
- `src/build/build-in-child.ts` and `src/build/build-child.ts`: `buildProductInChild(options)` runs `buildProduct` in a child Node.js process with `NODE_ENV=production`. Its files are the files of `wishem build`, also when the parent runs in development mode, as the Vite development server of the workbench process does. It takes no function option (`log`, `exportPack`). A `BuildError` of the child rejects as a `BuildError` with the same `reason` and `lines`. The child runs the built file `dist/build/build-child.js`, so build the package before a test that runs it.
- `src/build/run-config.ts`, `module-check.ts`, `notices.ts`, `archive.ts`: the bundles of `run.mjs` and `construct.mjs`, the check of the workbench modules, the notices, and the archive.
