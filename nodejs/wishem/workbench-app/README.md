# @thrashplay/wishem-workbench-app

The Wishem workbench application. The package holds the workbench page, the views, the `start` script, and the style guide. The page gives the port of each link to the renderer of `@thrashplay/wishem-renderer-react`. The generator of the types of the props is also in that package. The general components, the design tokens, and the CSS are in `@thrashplay/wishem-ui` (the folder `ui`). The page, the parts of the page, and the style guide with its screenshot tests are here.

## Start the workbench

Build the Wishem packages before the first start. The `start` script loads `host-nodejs`, `workbench`, and the generator of `@thrashplay/wishem-renderer-react` from their built files.

```
pnpm build --filter "@thrashplay/wishem*"
pnpm --filter @thrashplay/wishem-workbench-app start
```

The script starts one construct and the page server in one Node.js process. It prints the model folder, the address of the link (for example `ws://127.0.0.1:4747/link`), and the address of the page. Open the address of the page in a web browser. Press Ctrl+C to stop both.

The page server listens on `127.0.0.1` only. The Vite proxy passes the WebSocket at `/link` of the page address to the server of the construct, with the `Origin` header of the page. The Vite proxy also passes the paths below `/bytes/`, with the same rule. The Vite proxy passes no other path. The path `/constructs/<id>/link` has its own passage (see "Product constructs"). The page uses the client of the hub (`connectHub`) to open its link at `/link` on the origin of the page. The link has two subsystems: the output subsystem `page-<hex>` and the input subsystem `page-<hex>-input`. The client makes `<hex>` one time, and uses it for each link of the page load. It makes a new `<hex>` only after the hub refuses a link with `id-in-use`. The source of each input of the page is the ID of the input subsystem, so it is the same for the whole load. After each `welcome`, the client gives the two remote ports of the new link to `onPorts({ output, input })`. The page draws from `output`, and the views send inputs through `input`.

| Option              | Default                                            | Meaning                                                                                                     |
| ------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `--model`           | the model folder of `@thrashplay/wishem-workbench` | The model folder.                                                                                           |
| `--product`         | none                                               | The folder of a product model to mount.                                                                     |
| `--product-scripts` | none                                               | The folder of the scripts of the product.                                                                   |
| `--product-views`   | none                                               | The folder of the React views of the product.                                                               |
| `--product-tests`   | none                                               | The folder of the kept play-tests of the product. Needs `--product`.                                        |
| `--project`         | none                                               | The project root. Needs `--product`. Adds the parts `build` and `export`.                                   |
| `--port`            | `5173`                                             | The port of the page. `0`: the system selects.                                                              |
| `--hub-port`        | `4747`                                             | The port of the hub. `0`: the system selects.                                                               |
| `--views`           | `src/views/` of the package                        | The folder of the sidecars and generated files.                                                             |
| `--no-view-types`   | off                                                | Do not keep the generated files of the workbench views current. The prop maps of the product views stay on. |
| `--scripts`         | `scripts/` of the base workbench (see below)       | The folder of the scripts of the workbench.                                                                 |
| `--no-scripts`      | off                                                | Run no script of the workbench.                                                                             |
| `--sessions`        | none                                               | The folder of the session logs. With no folder, no log is written.                                          |

With `--product-tests`, the tool server also gets the folder as the tests folder of the product. A wish can then keep, list, read, run, and remove kept play-tests there, and one undo of the wish restores the files. `scripts/kept-play-test.e2e.test.ts` shows this with the scripted adapter and the built `wishem test` command (the package has `@thrashplay/wishem-command` as a development dependency).

The page draws the views of `--views` when that folder is not `src/views/` of the package (a project folder). A project view replaces the built-in view of its component type. The script prints `wishem: workbench views <absolute path>` after the line of the scripts, or after the line of the model when no workbench scripts run. When the folder does not exist, the script prints `wishem: the workbench views folder <path> does not exist` and the list is empty. The page server serves the files of a project folder, and it turns off the error overlay of Vite so that the page shows the error state of a view.

The list of the project views is `GET /@wishem/workbench-views.json`. It answers `{ "views": [...] }` with one entry for each usable sidecar of the folder, ordered by name: `sidecar` and `view` are `/@fs/<path>` addresses. An entry has `view: null` and a `problem` when the view file is missing or refused. A refused sidecar has no entry. The list is empty with no project folder.

A saved change of a view file shows with no reload. A sidecar that changes, and a view file or sidecar that is added or removed, reload the page. A view file that the page server cannot transform reloads the page, and so does the next correct save of that file. This check also runs for the product views.

A project view imports the components from `@thrashplay/wishem-ui`. The page server gives that import the module of the page (`resolveViewPackages` and `viewPackagesPlugin` in `scripts/start.ts`), so that the view and the page share one React and one copy of the styles. Only a file in the project folder or in `src/views/` gets the map. A product view, a subpath of the name, and each other bare name get no map.

`TaskStatus` of that package shows the status of a task in a workbench view: `<TaskStatus task={wishem.task} onStop={wishem.stopTask} />`. The group `tasks` of the style guide shows each state of it and a view of a task.

The CSS of the page holds each class that a project view uses. With a project folder, `projectStylesPlugin` adds `@source "<real path of the folder>"` to `theme.css`, also for a git-ignored folder or a folder outside the workspace. A saved view updates the CSS with no reload. A view file that is added or removed drops the module of `theme.css` and reloads the page.

The plugin `wishem-view-scope` puts each CSS file of the product views folder in the view scope, so that its rules apply only to the picture.

The plugin `wishem-stage-scope` (`vite.config.d/55-stage-scope.js`) puts the CSS of `theme.css` in the workbench scope, so that it does not apply to the content of the picture. The picture element has the attribute `data-stage-picture`. A workbench island in the picture, such as the error state of a view, has the attribute `data-stage-workbench`.

For example: `pnpm --filter @thrashplay/wishem-workbench-app start --model ./my-model --port 0`. A relative `--model` or `--product` path starts from the folder where you run the command, not from the package folder.

With `--product`, the script mounts the model of that folder as the store `product` of the construct. It prints `wishem: product <absolute path>` after the model line. The page shows the part `product` in the product panel (see "The product panel"). To start the workbench with the sample product, from the root of the repository:

```
pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model
```

### Start from a program

The script exports `runWorkbench(options)` and `startWorkbench(options)`. Both take a `WorkbenchOptions` object. The options match the options of the command line (`scripts` and `noScripts` for `--scripts` and `--no-scripts`), and also have more options that the command line does not have.

- `runWorkbench` starts the workbench and keeps it until `SIGINT` or `SIGTERM`. It puts the signal handlers in place before the start. It ends the process: exit code 0 after a stop, and exit code 1 after a start that failed. The `start` script calls it after it reads the arguments.

- `startWorkbench` starts the workbench and returns an object with `pageUrl`, `linkUrl`, `hub` (the hub of the workbench construct), `problems` (the problem list of the construct: `set(key, rows)` replaces the rows of a key in the part `problems`), and `close()`. It does not end the process.
- `agent` is the adapter of the agent subsystem (an `AgentAdapter`). The default is the Claude adapter. Only a test sets it.
- `claudeCommand` is the program and its first arguments that replace `claude` in the Claude adapter. The default is `claude`. Only a test sets it. No environment variable sets it. `tests/start-fake.ts` starts the workbench with the fake command of `agent/tests/fake-claude.mjs`.
- `callTimeoutMs`, `startTimeoutMs`, and `holdScriptsStart` are limits and a hold point for tests of the workbench scripts. The defaults are 5000, 20000, and no hold.
- `cacheDir` is the cache folder of the page server. It goes to the option `cacheDir` of Vite. The default is the default of Vite, `node_modules/.vite` of the package. Set it when the folder of the package is read-only.
- `sessions` is the folder of the session logs (`--sessions <folder>` on the command line). The default is none: the workbench writes no session log. With a folder, each run writes one file `<session id>.jsonl` with the line `session-start` and one line for each action of the person, one `picture` line for each new image hash with its source, and one `image-call` line for each image that a tool of the agent keeps (the option `onImageCall` of the tool server). The log attaches after the line `workbench at` and the first asset scan of each mounted store, so the inputs of the start give no line. When the folder cannot be written, the start prints `wishem: the session log cannot be written (<reason>). The workbench goes on with no session log.` and goes on. `wishem workbench` sets the folder `<project>/.wishem/sessions`.
- `serveFolders` is a list of more folders that the page server can serve through `/@fs/`. The default is none. The page server also serves the workspace root and `productViews`. A request for a file of a different folder gets the status 403.

```ts
import { runWorkbench } from '@thrashplay/wishem-workbench-app/scripts/start.js'

await runWorkbench({ port: 0, hubPort: 0, cacheDir: '/project/.wishem/vite', serveFolders: ['/project'] })
```

The workbench construct holds the code of its folders. The script keeps the part `code` for the scripts folder and the views folder of the workbench. With `--product` and a product scripts folder or a product views folder, it also keeps the part `product-code`. With `--no-scripts`, `code` holds no script. A rewind restores the files of both parts. Before the start, the script repairs the code folders of both targets: a write that a kill cut is put back before the check of the product scripts and before the start of the script process. The option `writeViews: false` makes the views folder of the workbench only read: a rewind writes no view file, and the part follows the disk. `wishem workbench` gives the folder `workbench/views/react/` of the project as `views`, with `writeViews: true`. The options `onCodeSync` and `holdCodeWrite` are for tests.

### Workbench scripts

The construct of the workbench runs the scripts of a folder. With no `--model` and no `--scripts`, the folder is `scripts/` of `@thrashplay/wishem-workbench` (the script `AppBar` counts the renames of the title). With `--model` and no `--scripts`, or with `--no-scripts`, the workbench has no script and no part `update`. The script refuses `--scripts` and `--no-scripts` together. A relative `--scripts` path starts from the folder where you run the command.

With scripts, the construct holds the update subsystem in place of the store. The joined state has the parts `update` and `store`, and no part `time`. The first input of the record is `update/start` from the source `scripts`. With a valid file `.wishem/tasks.json` in the model folder, the first input is `tasks/restore` from the source `task-storage`, and `update/start` comes after it. A handler writes the part `store`, and the storage subsystem writes `state.json` as for each other change. A rewind applies the inputs again, so it also undoes the writes of the handlers.

The code of a script runs in a child process, the workbench script process. The workbench process never imports it. The start script starts the child process before the construct, and waits until it has loaded the folder. The workbench process makes one call to the child process for each input of the update subsystem. A call ends in 5 seconds. A child process that does not answer in that time, or that ends, gets `SIGKILL`. The part `update` then holds a fault with the script `workbench scripts`, and no later input calls a handler. Restart the workbench to run the scripts again. The start waits 20 seconds for the child process. When the load fails or does not end, the script prints `wishem: the workbench scripts are not correct: <message>`, serves no page, leaves no process, and ends with exit code 1.

The child process runs with the permission model: it reads only the code of the workbench packages and the scripts folder, writes no file, starts no child process and no worker thread, and gets none of the variables of the workbench process. It has no network. The permission model is not a boundary against code that attacks. The reply of the child process is trusted: a handler can send a message that looks like the answer of the call, so it can write a different component or name a different script. The IPC channel to the workbench process is open to the code. See "The trust model of the script process" in `construct-manager/README.md`.

#### The image pipeline

With `--product` and with scripts, the workbench runs the image pipeline of `@thrashplay/wishem-image-pipeline`. The script process and the task process also load the folder of the stage types of Wishem (`builtInScripts`). At the start, the workbench adds each missing definition and field of `File` and `Pipeline` to the store `store`, and attaches the reconciler. The source of these inputs is `reconciler`, so the undo of the last change skips them. The tool server gets the stage types: those of Wishem, and one for each script of the workbench with a component type, where `offered` is `true` for a sidecar with the key `stage` (`scripts/pipelines.ts`). The test `src/start.image-pipeline.test.ts` shows this with real processes.

The workbench also attaches the history of the earlier states (`attachPipelineHistory` of `@thrashplay/wishem-image-pipeline/node`). It writes `.wishem/pipeline-history.json` of the workbench model folder, and calls `ensure` of the two byte storages for a hash. The tool server and the route `GET /@wishem/pipeline-states?asset=<id>` (`scripts/pipeline-states-routes.ts`) read the same history object. The route gives `{"states":[…]}` with `Cache-Control: no-store`, and `400` for no `asset`, `404` for an ID that is not an image asset, `403` for a foreign host or origin, and `405` for a method but `GET`. The test `src/start.image-history.test.ts` shows the states, a restore after a restart, and missing bytes with real processes.

#### The start again after an install

The child process reads only the packages that the workbench side had at its start. After an install that adds a package or changes a version, the next save of a workbench script starts a new child process, also a save that changes no text. The hub, its record, and the state stay. The start waits for a later save while a task runs or the part `update` holds a fault. The callout `New versions` then drops the packages of the workbench.

#### The facts of the task results

With scripts, the workbench keeps in `.wishem/tasks.json` of the model folder what the last successful task result of each component was made from. After a restart, the entry of such a component in the part `tasks` is `idle`, and `outOfDate` is `true` when a prop of the result changed. The file is local and holds no value of a field. A file that is not valid prints `wishem: .wishem/tasks.json is not valid, so it is ignored`. A product construct keeps no such file. See "The task storage" in `construct-manager/README.md`.

The fixture `tests/fixtures/tasks-status/` is the fixture `tasks/` in which `Generator` has a field `prompt`, a task `generate` that reports progress, and no task `start`. The view of `Generator` shows `TaskStatus` of `@thrashplay/wishem-ui` with `wishem.task` and `wishem.stopTask`. The product view of `Shot` shows the values of `wishem.task` as text and has the button `Stop`. The test `src/start.tasks-status.guide.test.ts` uses the fixture to check the code of the view of `Generator` (`calls/check-generator.json`), the file, a restart, and a file that is not valid.

#### A write into the product, and a refused input

With `--product`, a script of the workbench reads and writes the product model through a `component` field (`ref` and `through` in `@thrashplay/wishem-scripts`). `startWorkbench` gives the script process the part `product` as a target, and wraps the store `product` with `wrapProduct` so that a write of a handler reaches it. The part `product` changes, the storage subsystem writes the `state.json` of the product folder, and the construct manager sends the change to a running product construct. A rewind undoes the write in the product with its input. The workbench `state.json` holds no value of such a write.

When the reference is not valid (no target, or a target that lacks a field of the requirement), the hub refuses the input with the reason `invalid`, records nothing, and keeps each part. The terminal prints `wishem: <message> The input <type> is refused.` The page shows the problem in the row of the change. A hand edit of `state.json` logs the problem and `wishem: the last correct model stays`. A reload of a script that writes through a reference that is not valid prints `The input update/reload is refused.` The input `update/start` is the exception: it gives a fault of the script.

`WorkbenchOptions.packages` (`ProjectPackages`) holds `root`, `workspaceText`, `first`, `install`, and `view`. `view({ name, range, signal })` reads the metadata of a package and gives a `ViewResult`. `startWorkbench` gives `{ root, view }` to the tool server as its option `packages`. `startWorkbench` also gives `{ root, hidden }` as the option `project`: `root` is the project folder, and `hidden` has the file of the secret store. A workbench with no `packages` gives the tool server no `packages` and no `project`.

`WorkbenchOptions.onStorageIdle(store)` is for tests: it runs when the writes of the `state.json` of `store` or `product` end.

#### The callout of a fault

While the part `update` of the workbench link holds a fault, the page shows a callout (`ScriptFault` in `src/tools/ScriptFault.tsx`) between the app bar line and the main area. It uses the catalog `Callout` (variant `danger`, title `Script error`), has the role `alert`, and goes when the part holds no fault. It shows the line `faultLine(fault, update)` of `src/tools/script-fault.ts` (for a fault with `reference`, also at `start`, the second sentence is `Select a different component, or repair the target, then press Resume.`), the name of the component (for example `AppBar C_5D1F8A3E`), and the button `Resume`. The button sends `update/resume` and shows its loading state until the outcome. When the hub refuses the input, the callout stays and a line under the button shows the first problem. For a fault of the script process (the script `workbench scripts`), the callout says `The workbench scripts stopped: <message>` and has no button.

#### The button Reset title

The app bar shows the button `Reset title` (`onResetTitle` of `AppBar`). The view `src/views/AppBar.tsx` always gives it, and a press calls `wishem.send('reset-title')`. The button shows its loading state until the outcome, and two presses before the outcome send one input. After a rejection, a line below the bar shows `The title is not reset.` and the reason (`outcomeText`). The line goes at the next press and when you open the field of the title. A workbench with no scripts has no subsystem that declares `update/send`, so a press gives `The title is not reset. The workbench refused the change.`

The script prints these lines:

| Line                                                                                            | When                                             |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `wishem: scripts <absolute path>`                                                               | After the model line                             |
| `wishem: workbench scripts run in the process <pid>`                                            | After the child process loads the folder         |
| `wishem: scripts: <line>`                                                                       | A line that a script writes with `console.*`     |
| `wishem: the script <name> failed at the event <event>: <message>`                              | A new fault of a handler                         |
| `wishem: the script <name> waits for the field <field> of the prop "<prop>"`                    | A new wait of a script                           |
| `wishem: the script <name> set <label> of <component ID> (input <seq>, <type>)`                 | A write of a handler, not after a rewind         |
| `wishem: the script <name> set <label> of <component ID> in the product (input <seq>, <type>)`  | A write of a handler into the product            |
| `wishem: the script <name> added the asset <asset ID> (input <seq>, <type>)`                    | A new asset of a task result, not after a rewind |
| `wishem: the script <name> added the asset <asset ID> in the product (input <seq>, <type>)`     | A new asset of a task result in the product      |
| `wishem: <message> The input <type> is refused.`                                                | A refused write through a reference              |
| `wishem: the scripts are loaded again (version <n>): <names>`                                   | A change to the folder that loads                |
| `wishem: the scripts cannot be loaded again: <message>`                                         | A change to the folder that fails                |
| `wishem: the workbench scripts stopped: <message>. Restart the workbench to run scripts again.` | The child process failed                         |
| `wishem: the workbench scripts started again in the process <pid> to load <names>.`             | A save after an install                          |
| `wishem: the workbench scripts did not start again: <message>. The earlier process runs.`       | The new child process failed                     |

The standard output and the standard error of the child process go to the terminal as raw text. The stop closes the script host after the construct: a `close` message to the child process, then `SIGKILL` after 5 seconds. When the workbench process ends with `SIGKILL`, the child process ends, and a reaper kills it also when a handler blocks it.

Only tests set these environment variables of the `start` script: `WISHEM_TEST_HOLD_SCRIPT_HOST=1` holds the start of the child process until `SIGINT` or `SIGTERM` arrives (the script prints `wishem: the script host start is held`), and `WISHEM_TEST_SCRIPT_HOST_START_LIMIT_MS` sets the limit of the start. `WISHEM_TEST_CALL_LIMIT_MS` sets the limit of a call of a package tool (`callLimitMs`), and `WISHEM_TEST_APPROVAL_LIMIT_MS` sets the limit of a package request (`approvalLimitMs`).

### The build of a project

With `--project <folder>`, the construct keeps the part `build` and the script runs the builds of the product. The option needs `--product`. Without it, the script prints `wishem: --project needs --product` and stops with exit code 1. The command `wishem workbench` gives the project root as `--project`.

The part `build` is `{ project, state }`. `project` is the name of the project folder, with no path. `state` is `{ status: 'idle' }` at the start, then `running`, then `done` with `folder`, or `failed` with `lines`. With no `--project`, the joined state has no part `build`.

The build runner attaches to the hub after the construct manager. When the state is `running`, it calls `buildProductInChild` with `--product`, `--product-scripts`, and `--product-views`, `name` = the name of the project, `out` = `<root>/build/<name>`, and `replace: true`. It sets `done` with `build/<name>`, or `failed` with the lines of the `BuildError`. It removes the project root from each line. A part that is `running` at the start gets `failed` with `wishem: the workbench stopped during the build. Build again.` The stop of the script waits for a build that runs.

The view `src/views/AppBar.tsx` reads the part and gives the app bar the name, the state, and `onBuild`. `onBuild` submits the input that starts the build. The tests are `scripts/build-runner.test.ts` and `src/start.project.test.ts`. The mode `--project-build` of `scripts/e2e-server.ts` starts the server of `tests/project-build.guide.spec.ts`, with the options `--build-root` and `--hold-build`.

### The Windows export of a project

With `--project`, the construct also keeps the part `export` of `@thrashplay/wishem-windows-export/part`, and the script runs the exports. With no `--project`, the joined state has no part `export`, and the page server has no download route.

The export runner (`scripts/export-runner.ts`) attaches to the hub next to the build runner. When the state is `running`, it does these steps:

1. It builds the product as the build runner does, into a new folder `wishem-export-*` of the temporary folder of the system.
2. It exports that build to `<root>/build/<name>-windows.zip` with replace, and reports the steps `electron` and `zip`.
3. It sets `done` with `build/<name>-windows.zip`, or `failed` with the lines of the failure. It removes the project root and the temporary folder from each line.
4. It removes the temporary folder.

An export does not write `build/<name>`, so a build and an export can run at the same time. A part that is `running` at the start gets `failed` with `wishem: the workbench stopped during the export. Export again.` The stop of the script waits for an export that runs.

`GET /@wishem/export/download` of the page server (`scripts/export-routes.ts`) sends the file of the `done` state as an attachment, with `Content-Type: application/zip` and `Cache-Control: no-store`. `HEAD` sends the headers only.

| Status | Condition                                                                          |
| ------ | ---------------------------------------------------------------------------------- |
| 405    | The method is not `GET` or `HEAD`.                                                 |
| 403    | The `Host` header is not the host of the page.                                     |
| 404    | The state is not `done`, or the file is not a regular file below the project root. |

The view `src/views/AppBar.tsx` also reads the part `export`, and gives the app bar the state, `onExport`, and the address of the download. With a part, the menu `Project` has `Export to Windows`.

The tests are `scripts/export-runner.test.ts`, `scripts/export-routes.test.ts`, and `src/start.project.test.ts`. `tests/project-export.guide.spec.ts` runs the export from the page on its own server `--project-build`, which uses a fake Electron release and a cache of its own.

### Product constructs

With `--product`, the script adds the construct list (the model subsystem `constructs`) to the construct of the workbench and attaches the construct manager. The `welcome` message of the link then has the parts `store`, `product`, and `constructs`. A client of the link starts a product construct with the input `constructs/start`. Each product construct runs in a product construct process, a child process of the script, with its own link on a port that the system selects. The script prints `wishem: construct <id> runs in the process <pid>` and then `wishem: construct <id> runs, link at <address>`. The script prints each line that the child writes to its output as `wishem: construct <id>: <line>`. A product construct process that ends or does not answer gives the status `failed` and the line `wishem: construct <id> failed: <message>`. When the script ends, each product construct process ends. The construct manager gives the product construct each later change of the product model. When the script stops, it stops the product constructs first.

A product construct process reads only the read paths of its start. After an install, the next change of a product script starts a new process for the product construct when the running process cannot load the new state: an added package outside its read paths, or a changed version. The state, the time, and the link address stay. A step back goes back at most to the restart. The restart waits while a task runs or the part `update` holds a fault. The callout `New versions` then drops the packages of the product. The script prints these lines:

| Line                                                                                | When                                                  |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `wishem: construct <id> started again in the process <pid> to load <names>.`        | A restart of the construct                            |
| `wishem: construct <id> did not start again: <message>. The earlier process runs.`  | The new process failed                                |
| `wishem: construct <id> did not start again: <message>. The earlier process ended.` | The new process failed, and the earlier process ended |

The option `--product-scripts <folder>` names the folder of the scripts of the product. Each product construct process loads the scripts and runs them in its update subsystem. A new start of a product construct loads the current files. Before the workbench starts, the script checks the folder in a child process: the script process never loads a script. The script prints each line that the child process writes as `wishem: check: <line>`. The script stops with exit code 1 and a message when the folder does not exist. When the scripts are not correct, when a script cannot be loaded, when the child process does not start the check in 20 seconds, or when the check does not end in 5 seconds after that, the script prints the line of the problem and then `wishem: the workbench starts with this problem; the problems panel shows it`, and starts the workbench. The part `problems` holds the row under `scripts` (see "The problems of the product scripts"). The stop of the workbench ends the check that runs. The workbench scripts (`--scripts`) that are not correct still stop the start. A relative path starts from the folder where you run the command. The script prints `wishem: product scripts <absolute path>` after the product line. The option needs `--product`. With no option, a product construct has no script.

To start the workbench with the sample product and its scripts, from the root of the repository:

```
pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model --product-scripts nodejs/wishem/sample-product/scripts
```

Then start a product construct and read its address. In a second terminal, from the root of the repository:

```
RAW=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
node $RAW --once --send '{"type":"constructs/start","payload":{"construct":"play"}}'
PLAY=$(node $RAW --once | grep -o 'ws://127.0.0.1:[0-9]*/link')
node $RAW --url $PLAY --once
```

The last command prints the state of the product construct. The count of the sample product advances at each tick. To pause the product construct, send `constructs/send` with `{"type":"time/set-running","payload":{"running":false}}` as its `input`.

The page address also carries the link of each product construct that runs. The WebSocket at `/constructs/<id>/link` of the page address reaches the link of the product construct `<id>`. The page server writes the request with the path `/link` to the port of the construct and pipes the two connections. For an ID with no running product construct, the page server answers with the status 404. The connection ends when the product construct stops. The path `/link` still reaches the workbench.

The option `--product-views <folder>` names a folder of React views of the product. Each view is a pair of a file `<name>.view.json` and a file `<name>.tsx`. A file `*.test.tsx` is not a view. A relative path starts from the folder where you run the command. The script prints `wishem: product views <absolute path>` after the line of the product scripts, or after the line of the product. The option needs `--product`, and the folder must exist. Otherwise the script prints the reason and stops with exit code 1. The page server answers `GET /@wishem/product-views.json` with the pairs of the folder, as `{ "views": [{ "sidecar": "/@fs/...", "view": "/@fs/..." }] }`. With no option, the answer is `{ "views": [] }`. When a person adds or removes a sidecar or a view file, the page loads again. To start the workbench with the views of the sample product, from the root of the repository:

```
pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model --product-scripts nodejs/wishem/sample-product/scripts --product-views nodejs/wishem/sample-product/views/react
```

While the script runs, it keeps the generated files of the views current. It runs the generator at the start, after each change to a definition that the hub accepts, and after each change to a sidecar. It reads the definitions of the store, because the storage subsystem writes each change of the definitions to the definition files. A change to `state.json` does not run the generator. A sidecar with no prop map gets its map from the current labels. The script prints one line for each file that it wrote, changed, or removed. The line of a new or changed prop map names the new props. A new label changes only the comment of a generated file, so its line names no prop. It prints each error of the generator and continues to serve the page. With `--product` and `--product-views`, a second keeper does the same for the sidecars of the product views folder. It reads the definitions of the part `product`, writes only the prop maps, and starts each line with `wishem: product: `. It has no off option. With `--no-view-types`, the script writes no generated file of the workbench views, and the second keeper stays on.

### Bytes of an asset

The page address serves the bytes of a hash at two paths. `GET /bytes/<hash>` reaches the construct of the workbench through the Vite proxy. `GET /constructs/<id>/bytes/<hash>` is answered by the plugin in `scripts/product-bytes.ts`, for a running product construct `<id>`. Both paths give the same headers as the handler `createBytesHandler` of `host-nodejs`: the response of a hash is cacheable with no limit (`Cache-Control: public, max-age=31536000, immutable`), and it has a `Content-Security-Policy` with `sandbox`. The plugin reads the bytes from the hidden store of the product, and the media type of the part `product-bytes` of the workbench wins over the one of the product construct. It answers `404` with `no-store` for an ID with no running product construct, and `503` when a read fails. A page gets the URL of a hash with `bytesUrl` of its remote port.

The option `plugins` of `startWorkbench` adds Vite plugins to the page server. The option `onAssetScan` gives a test the scans of the asset files. The option `onAssetWrite` gives it the writes of the asset files and the byte files.

### Routes of code

The plugin `codePlugin` in `scripts/code-routes.ts` answers three routes at the page address: `POST /@wishem/code/save`, `POST /@wishem/code/new`, and `POST /@wishem/code/props`. It is in `startWorkbench` after the plugin of the secrets. The pathname must be exactly one of the three paths. Each other path goes to the next handler. The plugin calls `ToolServer.saveCode`, `ToolServer.newCode`, and `ToolServer.addProps` (`Workbench.tools`). The three routes have one guard: the same origin and host rule, the method rule, and the limit of 2 MiB. The page side is `saveCode`, `newCode`, and `addProps` in `src/tools/save-code.ts`.

The body of `POST /@wishem/code/new` is `{ "kind": "script" or "view", "componentType", "name" }` with strings. The body of `POST /@wishem/code/props` is `{ "path", "fields" }`: a string and a list of at most 1000 strings. Each of them gives `200` with the outcome of `newCode` or `addProps` as JSON. A body of another shape gives `400`. A refusal writes nothing.

| Request                                                                            | Answer                                                                                       |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `POST` with `{ "target": "product" or "workbench", "path", "code", "base" }`, JSON | `200` with the outcome of `saveCode` as JSON (`saved`, `unchanged`, `changed`, or `refused`) |
| A `Host` or an `Origin` that is not the page                                       | `403 { "error": ... }`                                                                       |
| A method that is not `POST`                                                        | `405` with `Allow: POST`                                                                     |
| A body that is not JSON of this shape                                              | `400`                                                                                        |
| A body above 2 MiB                                                                 | `413`                                                                                        |

A refusal saves nothing. The `Origin` is required. The page gets `{ "status": "refused", "text": "The workbench did not answer." }` for a network fault and for a status that is not 200.

### Import of an image file

The plugin in `scripts/import-bytes.ts` answers `POST /import?name=<file name>` at the page address. It is in `startWorkbench` after the plugin of the product bytes. The pathname must be exactly `/import`. Each other path goes to the next handler. The plugin keeps the body with `put` of `Construct.bytes.product` and answers `200` with `{ "hash", "entry" }`. It sends no other input.

With the query `store=workbench`, the plugin also keeps the body with `put` of `Construct.bytes.store`, the byte storage of the workbench, and makes no asset. The answer is the same, and each check of the table applies, the `name` check also. A view of a file stage needs the bytes there.

The plugin checks the request in this order. The status of the first failure is the answer.

| Check                                                                                                                    | Status                   |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| The method is `POST`                                                                                                     | `405` with `Allow: POST` |
| `Origin` is present and the link permits it (`isAllowedOrigin`)                                                          | `403`                    |
| `Content-Type` is exactly `image/png`, `image/jpeg`, or `image/webp`                                                     | `415`                    |
| `name` has 1 to 255 UTF-16 units and no control character                                                                | `400`                    |
| `Content-Length`, when present, is at most 33 554 432                                                                    | `413`                    |
| The workbench has a product                                                                                              | `503`                    |
| Fewer than 2 imports run                                                                                                 | `429`                    |
| The body has at most 33 554 432 bytes                                                                                    | `413`                    |
| The body is complete in 30 seconds                                                                                       | `408`                    |
| The media type of the body is the `Content-Type`, with a width and a height of 1 to 16384, and at most 67 108 864 pixels | `415`                    |

A refusal before the end of the body has `Connection: close`. Each answer is JSON with `Cache-Control: no-store`. When `put` refuses, the answer is `503` and the process writes one line with the reason. When `put` throws, the answer is `500` and the process writes one line with the message. The answer has no text of the reason or of the error.

The name that `put` gets is the stem of `name`: the part after the last `/` or `\`, with no last `.png`, `.jpg`, `.jpeg`, or `.webp` (removed one time, in any case). An empty stem gives `put` no name. The asset file of a later asset is `assets/<slug>.<extension of the media type>`.

A client that sends bytes but no `product/add-asset` leaves the blob in `.wishem/blobs/` and the entry in `product-bytes`. The asset folder has no new file. The same bytes later give the same hash and no second `product-bytes/add` input.

### The pipeline host and the money check

`pagePipelineHost(input)` in `src/tools/pipeline-host.ts` is the `PipelineHost` of the page for `runPlan` of `@thrashplay/wishem-image-pipeline`. It sends each input with `sendInput`. It reaches the bytes of a plan with the route `POST /@wishem/pipeline-bytes?hash=<hash>`: `copy` puts the bytes of the product into the workbench storage, `&ensure=1` adds the byte index entry of a hash that a hidden store has (in the workbench storage or the product storage), and `&to=product` puts the bytes of the workbench into the product storage. A refusal of the route gives its text as the problem, and the plan sends no input.

`paidSend(tools, component, hasSecret, isActive)` in `src/tools/paid-send.ts` gives the `ViewTools` of the view of `component` with a money check. `hasSecret` tells if the script of a component has a secret, and `isActive` reads the user activation of the browser. `send`, and `submit` of an `update/send` input, for a component with a secret go out only while `isActive` gives `true`. For `submit`, the component is the one that the payload names. Else they send nothing and throw `A run that costs money starts only from a click.` Each other input of `submit` has no check.

`paidViews(table)` in `src/tools/paid-views.tsx` puts that check around the tools of each view of the page. The check reads the port of `PaidPortContext`, so a view keeps its local state after a port change. The component of a view is the one of its renderer wrapper (`data-wishem-component`). A component has a secret when the sidecar of the script of its type has `secrets`. A component that the workbench model does not have counts as one with a secret, and so does each component with no port. `isActive` is that of `viewClick` (`src/tools/view-click.ts`): it is `true` only while the page dispatches a trusted click inside the element of the view.

### The image tabs

`Edit image` below the header of an image asset in `Game`, and a double click on the asset, open the image tab of the asset. A tab has the button `Close <name>`, and the key `Delete` closes it. The layout record holds the open tabs and the selected stage of each (`images`). The tab of an asset that leaves the model closes. A pipeline entity has no tool tab and no view in the app bar line.

`ImageTabTool` (`src/tools/ImageTabTool.tsx`) draws a tab: `ImageTabHead`, then `ImageTabPanel`. The panel has the list of the stages and the panel of the selected row. The list is at the left from 720 pixels of width, else above the panel. The view of a stage is drawn by `Renderer` with that component alone. A stage with no view shows one field row for each setting.

### Run controls and stage

With a part `constructs`, the page shows the run area: an `aside` named `Run` with the run controls and the stage. From 1200 pixels of width, the run area is at the right of the left column. Below 1200 pixels, it is above the left column.

The run controls control the product construct `play`. The toolbar `Product controls` has these buttons:

| Button    | Input to the workbench                                                                   |
| --------- | ---------------------------------------------------------------------------------------- |
| Run       | `constructs/start`. After a failure: `constructs/stop`, then `constructs/start`.         |
| Stop      | `constructs/stop`.                                                                       |
| Pause     | `constructs/send` with `time/set-running` and `running` set to `false`.                  |
| Resume    | `constructs/send` with `time/set-running` and `running` set to `true`.                   |
| Step      | `constructs/send` with `time/advance`. The length is `stepMs` of the part `time`, or 50. |
| Step back | `constructs/rewind` with `ticks` set to `1`.                                             |

Each input goes through the input port of the page. A button is disabled while a control waits for its outcome, and when the page has no input port. A control that the workbench refuses shows the line `Not done.` with the reason. A pass that the product construct refuses shows a line with the name of the control. A control waits at most 5 seconds for the result of its pass. The next accepted control removes the line. The toolbar also shows the status, the tick, and the time in seconds.

While the part `update` of the stage link holds a fault of a script, the toolbar shows a line with the role `alert`: `The script <name> failed at the event <event>: <message>. Correct the script, then press Resume.` When the fault has `reference` (a write through a reference that is not valid), the second sentence is `Select a different component, or repair the target, then press Resume.` When a reload changed that script while the fault is held (`missed.corrected` of the part has its name), the second sentence is `The construct has the new code. Press Resume to continue.` (this sentence also replaces the sentence of a reference) The line shows before each other line, and it goes when the fault goes. The scripts port of the construct pauses the time at a fault, so the status is `Paused`. `Step` is disabled, because the update subsystem refuses each tick while it holds the fault. `Resume` stays enabled. It clears the fault and runs the current code. While the stage link is down and the page tries to connect again, the line, the badge, and the callout stay as the last part showed them.

While `reloadError` of the part `update` holds a message, the toolbar shows a second line: `The scripts cannot be loaded again: <message>. The construct runs the earlier code.` The other controls stay as they are. The line goes when a reload succeeds or the stage link goes. When the part also holds a fault, the line of the fault is first. Both lines are in one element with the role `alert` (`RunBar` takes `alert` as a string or a list of lines).

The run bar has the attribute `data-scripts-version` with `version` of the part `update`. The attribute does not show, and it is not there when the stage link has no part `update`. A browser test waits for the next value to know that a reload is done. `RunTool` makes the lines with `faultLine` and `reloadErrorLine` of `src/tools/script-fault.ts`.

The page opens the stage link one time, in `Content` of `src/Page.tsx`, and gives it as `stage` (`StageState`) to `RunTool` and to `ProductTool`. The stage opens a link at `/constructs/play/link` while `play` runs. The link has one output subsystem `page-<hex>-stage`. The stage draws the part `store` of that link with the React views of the product, and it gives the views the stage input port (see below). The stage shows a zero state when it has no picture: `play` does not run, the link connects, the page has no views of the product, or the views are not correct. When the link is down, the stage keeps the last picture and shows a note. A restart of `play` after an install keeps the link address and the start of the run, so the page keeps its client of the stage link. The link is down during the restart: the stage shows `The product is not reachable. The page tries again.`, and the client opens a new link with no reload of the page. The page loads the views of the product with `GET /@wishem/product-views.json` (see `--product-views`).

The stage gives its `Renderer` an input port (`createStageInput` in `src/tools/stage-input.ts`). The port accepts only `update/send` and `tasks/stop` (the call `wishem.stopTask()`). It sends the input to `play` as `constructs/send` through the input port of the page, waits for `lastSend` of `play` with `waitForSend`, and gives the result of the product construct (accepted, or the rejection with its problems). Each other input type gives `not-permitted`, and the component `StageRefusal` shows the message `The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.` below the stage (`createStageInput` calls `onRefused` for each refusal; `RunTool` keeps the start of the run of the first refusal, so the message stays the same element for the next refusals of that run, and a stop or a new start removes it). The link of the stage keeps no input subsystem, so a button of a product view that calls `wishem.send('reset')` reaches the handler `reset` of its script, and the record of the workbench holds one `constructs/send` for each call. The port sends an `update/send` with values as it is, so `wishem.send('add', { by: 5 })` gives the handler `add` the value `by`. The product construct checks the values: values that are not correct give the rejection `invalid` with its problem. `lastSendOf`, `waitForSend`, and `reasonOf` are in `src/tools/stage-input.ts`, and the run controls use the same copy.

#### The keys of the run controls

While the page shows the run controls, `useRunKeys` of `src/tools/run-keys.ts` presses a control with a key. `RunTool` calls it with its `onControl`, so a key has the same effect as a click and the same guard.

| Key          | Control                                                                            |
| ------------ | ---------------------------------------------------------------------------------- |
| Ctrl+P       | `Run` when the bar shows `Run`, `Resume` when the product is paused, else `Pause`. |
| Ctrl+Shift+P | `Stop`.                                                                            |
| F10          | `Step`.                                                                            |
| Ctrl+F10     | `Step back`.                                                                       |

The listener is on `window` in the capture phase, so a view that stops an event does not block a run key. It prevents the default action of each run key that it reads, also when the key does nothing, so no print dialog opens. It ignores a repeated key, a key with Alt or Meta, and a key during a text composition. It does not move the focus. Space is no run key.

In a text box, only Ctrl+P acts. F10 and Ctrl+F10 keep their default action, and Ctrl+Shift+P is prevented and presses no control. The stage ignores a key that is prevented, so a run key does not change the held keys of an input map. A workbench with no part `constructs` reads no run key.

Each button has the `title` `<label> (<key>)` and the attribute `aria-keyshortcuts`. The accessible name stays the label. The browser test is `tests/run-keys.guide.spec.ts` (project `run-keys`).

#### The keys of the stage

The stage takes the keys of the input maps of the product. The files are `views/<Name>.input.json` of the part `product-code` (see "The input map" in the README of `@thrashplay/wishem-renderer-react`). A write of the agent or a hand edit applies with no reload of the page.

- With a correct map and a picture on the stage, the stage frame has `tabIndex` `0`. A click or the Tab key gives it the focus, and it shows the focus look of a text control.
- While the stage frame has the focus, a key of a map sends `update/send` through the stage input port. The key does not scroll the stage. Each other key, such as PageDown, scrolls it.
- The keys also work while the time is paused.
- When the focus leaves the stage, the stage sends the released values. A key that a person types in the wish box sends nothing.
- A map that is not correct sends nothing. A note below the picture shows `The input map <Name> is not correct: <first problem>`. The other maps work.
- With no map, the stage adds no key rule of its own. A click on a free place of the picture (a `mousedown` that no control of a view takes) gives the focus to the element of the picture that had it last, or else to the first element that takes the focus, and the view reads its own keys. The click does not start a text selection or a drag. A click on a control keeps its behavior. Run does not move the focus.
- With no map and no element in the picture that takes the focus, a click gives the focus to the stage frame (`tabIndex` `-1`), and the stage shows the note `No part of the game takes the keys. An input map gives the keys to the game.` below the picture. The note stays until the picture holds an element that takes the focus or the stage draws no picture.
- The stage shows the focus look while the focus is on the frame or on an element of the picture, with a map and with none.

The browser test is `tests/stage-keys.guide.spec.ts` (project `stage-keys`).

`StageFrame` takes `takesKeys`, `frameRef`, and `notes` (the lines below the picture).

### The tool server

The `start` script starts the tool server of the agent (`startToolServer` of `@thrashplay/wishem-agent`) in the same process, after the construct starts. The server listens on `127.0.0.1` on a port that the system selects. The script prints the address before the address of the page:

```
wishem: link at ws://127.0.0.1:44793/link
wishem: tool server at http://127.0.0.1:45151/mcp
wishem: secret store at /home/ada/.config/wishem/secrets.json
wishem: workbench at http://127.0.0.1:42379/
```

The tool server reads the folders `--views` and `--scripts` for the target `workbench`, and checks the code of a workbench view with the source folder of the page as its import root, and with the map of `@thrashplay/wishem-ui` (`folders.workbench.viewPackages`), so that a workbench view can import the toolkit. With `--product`, it reads `--product-views` and `--product-scripts` for the target `product`. The tools `checkScript` and `checkView` check code in a child process of the tool server. They write no file. The script prints no token: only the code that opens a wish session gets a token. `startWorkbench` gives that code `Workbench.tools`, a `ToolServer`. The option `toolPort` of `WorkbenchOptions` selects the port, for a test only. The stop of the script stops the tool server before the construct manager. When the tool server cannot listen, the script prints `wishem: the tool server cannot start on 127.0.0.1:<port>: <reason>`, stops each part that it started, and ends with exit code 1.

With `--product`, the script gives the tool server the launcher of the construct manager (the option `playTest`). Thus the tool `playTest` starts each play-test construct in a product construct process with the folder `--product-scripts`. Each output line of a play-test construct goes to the terminal with the prefix `wishem: construct play-test-<n>: `. Without `--product`, the tool server has no launcher, and `playTest` gives the error `This workbench cannot run a play-test.`

The test `src/play-test.guide.test.ts` runs the steps of the test guide of the play-test with `scripts/call-tools.ts` and a copy of the sample product.

With `--product`, the script also gives the tool server a reader of the game (the option `game`). The reader gives the state of the product construct `play` from the construct manager, only while the construct manager has `play` live. Thus the tool `readGame` reads the game that the designer plays, and sends no input. Without `--product`, the tool server has no reader, and `readGame` gives the error `This workbench cannot read the game.`

The test `src/read-game.guide.test.ts` runs the steps of the section "The live game" of `docs/milestones/play-test.md` with a copy of the sample product.

### The model service

A stage whose sidecar has `model: true` asks the model service of the workbench process. The `start` script starts the model host (`createModelHost` of `@thrashplay/wishem-construct-manager/node`, in `scripts/model-service.ts`) before the workbench script process and gives it to the task process. These environment variables set the host:

- `WISHEM_JUDGE_CRITERIA`: the absolute path of the criteria file. The host replaces each line break and each run of white space with one space, and puts the text in place of the marker `{{criteria}}` of a fixed text of the judge (`judgeFixedTexts()` of `@thrashplay/wishem-image-pipeline/node`). With no value, the host has no criteria, and an ask with a fixed text fails with `The model service has no criteria.` A path that is not absolute, or a file that the start cannot read, stops the start. The start prints no criteria text.
- `WISHEM_MODEL_COMMAND`: the one program path of the model command. The default is `claude`.
- `WISHEM_MODEL_LOG`: the file of the model log. The host appends one JSON line for each refusal of a marker. With no value, the host writes no log.

A task that costs money, also a task with `model: true`, starts only from an action of a person.

### The secret store

The `start` script reads the file of the secret store (`secretStoreFile` of `@thrashplay/wishem-host-nodejs/secret-store`) and prints it in the line `wishem: secret store at <file>`. The option `secretsFile` and the variable `WISHEM_SECRETS_FILE` set the file, and the file must be an absolute path. A relative `WISHEM_SECRETS_FILE` stops the start. With `VITEST` set, a start with no option and no variable throws, so no test reads the store of the user. The setup file `src/test-setup/secrets-file.ts` sets the variable to a temporary file for each test file.

The tasks of the workbench scripts and of the product scripts read their declared secrets from this store. The `start` script gives the reader `(names) => secretStore.get(names)` to the script host and to the launcher of the product constructs (the option `readSecrets`). Each run of a task that declares a secret reads the file, so a new value applies at the next run. Only the task process gets a value.

The page server answers three routes. No route gives a value.

| Route                            | Body of the request            | Answer                                     |
| -------------------------------- | ------------------------------ | ------------------------------------------ |
| `GET /@wishem/secrets`           |                                | `200 { "file": "<file>", "names": [...] }` |
| `PUT /@wishem/secrets/<name>`    | `{ "value": "<value>" }`, JSON | `200 { "names": [...] }`                   |
| `DELETE /@wishem/secrets/<name>` |                                | `200 { "names": [...] }`                   |

- A route accepts only the `Host` of the page and the exact origin of the page. A `GET` can have no `Origin`. A `PUT` or a `DELETE` needs the `Origin`. Else the answer is `403`.
- An error gives `{ "error": "<fixed text>" }`: `400` (name, value, JSON, or shape), `403`, `404` (a `DELETE` of a name that the store lacks), `405` with `Allow`, `413` (a body of more than 16384 bytes), `415` (a content type that is not `application/json`), and `500` (the text of the error of the store).
- No answer and no line of the terminal holds a value, a part of a body, or the message of the JSON parser.
- Code that runs in the page, also a project view or a product view, has the origin of the page. It can read the file and the names, and replace or remove a secret. It cannot read a value.

### The route of shown errors and the observer

When the start has a session log (the option `sessions`), the page server also answers one route. With no session log, the route does not exist and the answer is `404`.

| Route                          | Body of the request                         | Answer                                 |
| ------------------------------ | ------------------------------------------- | -------------------------------------- |
| `POST /@wishem/session/errors` | `{ "text": "<1 to 500 characters>" }`, JSON | `204`, and one `error` line in the log |

- The route has the trust checks of `/@wishem/secrets`: the `Host` of the page and the exact `Origin` of the page. Else the answer is `403`. The `Origin` is required.
- The text is the text after the trim. A body that is not JSON, not an object, or has no `text` of 1 to 500 characters gets `400`. A method that is not `POST` gets `405` with `Allow`. A body of more than 4096 bytes gets `413`. A refusal writes no line.
- `src/session/shown-errors.ts` (`watchShownErrors`) starts from `src/main.tsx`. One `MutationObserver` on `document.body` finds each element with the role `alert` or the attribute `data-shown-error`. It posts the text of an element (white space made single, at most 500 characters) when the element has a text that it did not report. A text that changes posts again. A failed post writes one `console.warn` for each page load and is not tried again.
- The toolkit `ui` marks a `danger` `Callout`, a `failed` `TaskStatus`, and the error text of a `Field` with `data-shown-error`. `WishDock` (`undoLine`, `sendLine`), `PackageApproval` (`problem`), `ImportControls` (the text of a failed result, and the skipped line), `ComponentTypePanel` (the secrets problem, the stored problem, and `sendLine`), and `FieldRow` (the reference problem) mark their danger texts that have no role. An attribute has no look.
- A new element that shows an error needs `role="alert"`, a `danger` `Callout`, or the attribute `data-shown-error`.
- A match inside another match is reported as the outer match.
- Each open tab of the page reports its own shown errors. An error that two places show is two lines.

### The agent subsystem

The workbench construct has the model subsystem `agent` (the wish list), also with no product. After the tool server starts, the script attaches the agent subsystem (`attachAgent`) with the tool server and the Claude adapter, or with the adapter of the option `agent`. A link client sends `agent/wish` to start a wish. The terminal shows the lines `wishem: agent: wish <id> started`, and `done`, `stopped`, or `failed` at the end. When no command `claude` is in the path, the entry of the wish is `failed` with the problem `not-installed`, and the workbench runs on. The stop of the script closes the agent subsystem, then the tool server. A failure of the start after the agent subsystem attached closes it. No process of the agent is left.

#### The time record of a wish

The script gives `attachAgent` the option `onTimes`. At the end of each wish, the script writes the time record of the wish to `.wishem/wish-times/<wish>.json` of the model folder, as JSON with `version` 1: the totals, one row for each turn of the model, and one row for each tool call with its check time. The script writes a temporary file and renames it. After each write, it removes the oldest files by modification time until the folder holds 200 files. The record holds no code and no argument of a tool. The folder is under `.wishem/`, which is in the `.gitignore` of a project.

When a write fails, the terminal shows `wishem: .wishem/wish-times/<wish>.json cannot be written: <message>`. The wish keeps its status, and the next wish writes again.

### Measure the time of a wish

The script `scripts/bench-wish.ts` times the tool calls of a wish and a hand save on a fixture game. The fixture has 6 component types, 6 product scripts of about 1,100 lines in total, and 6 views. The script starts the workbench with the scripted adapter, so it needs no model, no Docker, and no key. It uses ports that the system selects.

```
pnpm --filter @thrashplay/wishem-workbench-app bench:wish [--runs <n>] [--out <folder>] [--keep] [--small]
```

Each run does these steps:

1. It builds the fixture in a new folder `.bench-wish/run-*` of the package.
2. It sends one wish that replays 34 tool calls: 12 reads, then 22 writes (14 calls of `writeScript` on 5 scripts and 8 calls of `writeView` on 3 views). Each write changes the code and passes the check.
3. It reads the time record of the wish from `.wishem/wish-times/<wish>.json`.
4. It starts the construct `play` and saves a new version of the script `Score` 5 times. For each save it times the way to the code part `product-code` and the way to the first state of `play` that the new handler made. A save with no result in 30 s is a timeout.

The script prints one line for each tool (the calls of all runs: the number, the median and the maximum of the duration, and the median of the check time), one line of totals, one line of hand saves, and the path of the result file. The result file `wish-tools-<UTC time>.json` holds the date, the commit, the rows of each run, and the hand-save times.

| Option           | Meaning                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| `--runs <n>`     | The number of runs. A whole number of 1 or more. Default 3.                                             |
| `--out <folder>` | The folder of the result file. A relative path starts at the folder of the package. Default `.results`. |
| `--keep`         | Keeps the folder of the last run and prints `bench-wish: fixture at <folder>`.                          |
| `--small`        | A small case for a test: 2 scripts, 2 views, 2 reads, 3 writes, and 2 hand saves.                       |

Exit code 0 is a good run. Exit code 1 is a failed run (a refused call, a wish that is not `done`, no record file, or a timeout of each hand save). Exit code 2 is a wrong option. A `SIGTERM` or a `SIGINT` closes the workbench and `play`, and ends the script with exit code 1.

The script runs the built packages. Build them first with `pnpm build --filter '@thrashplay/wishem-workbench-app^...'`. The numbers of one run are in `docs/measurements/wish-time.md`.

### Send tool calls from a file

The dev script `scripts/call-tools.ts` runs the workbench, opens one wish session, and sends the tool calls of a file through the real transport and the token. It also sends the inputs of the file to the workbench construct. It needs no agent. It is not a part of the workbench archive.

```
pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/call-tools.ts \
  --product /tmp/try/model --product-views /tmp/try/views/react --product-scripts /tmp/try/scripts \
  --calls tests/fixtures/guide-calls.json
```

The script takes the options of the `start` script, `--calls <file>`, and `--answer allow|deny`. The file is a JSON list of items. An item is a tool call, an object with `tool` and `arguments` (`arguments` is optional), or an input, `{ "input": <input> }`. When the file is not a correct list, the script prints a line that names the file, starts no workbench, and ends with exit code 1.

The script prints one line for each call, then `wishem: the calls are done`, and keeps the workbench until `SIGINT` or `SIGTERM`. A line is `wishem: call <n> <tool>: ok <JSON of the result>` or `wishem: call <n> <tool>: error: <text on one line>`. A call that the store refuses gives an error line, and the next call is sent. A run of `tests/fixtures/guide-calls.json` prints these lines (the long results are cut here):

```
wishem: call 1 guide: ok {"topics":[{"name":"model-contract", ...
wishem: call 5 addComponentType: ok {"ok":true,"seq":1,"componentType":"ct_3ec07d93-...","fields":["fld_598a0989-..."]}
wishem: call 6 addEntity: ok {"ok":true,"seq":2,"entity":"e_21fbcf60-...","components":["c_5323bce2-..."]}
wishem: call 8 setField: error: The store refused the change. - Entity e_99969ed3-... has the value "ten" for the field "count" of "Counter", but the type of the field is "number" (at entities.0.components.0.fields.fld_ef085a2e-...)
wishem: call 10 readScript: error: The name "../secret" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.
wishem: the calls are done
```

When a tool of the session asks the designer a question, the script sends `agent/approve` with the value of `--answer` through the input port `call-tools`. The default is `deny`, so no run spends money without `--answer allow`.

An item `input` submits the input to the workbench construct through the input port `call-tools`. Its line is `wishem: call <n> input: ok {"seq":<seq>}` or `wishem: call <n> input: error: <text>`. The next item is sent after the line. For `constructs/start`, `constructs/stop`, and `constructs/send`, the line comes after the report of the construct manager. For each other input, the line comes when the hub accepts the input.

| Input              | The script waits until                                            | Error line                                                     |
| ------------------ | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| `constructs/start` | The construct of this start has the status `running` or `failed`. | The message of `failed`, or `The construct play already runs.` |
| `constructs/stop`  | The status is `stopped` or `failed`.                              |                                                                |
| `constructs/send`  | The construct manager reports the result of this input.           | The problems or the message of a result that is not `ok`.      |

Each wait has a limit of 40 seconds. A wait that reaches the limit gives an error line that names the construct. These items start `play` paused, advance it one tick, and read it:

```json
[
  { "input": { "type": "constructs/start", "payload": { "construct": "play", "running": false } } },
  {
    "input": {
      "type": "constructs/send",
      "payload": { "construct": "play", "input": { "type": "time/advance", "payload": { "ms": 50 } } }
    }
  },
  { "tool": "readGame", "arguments": { "read": [] } }
]
```

A string in the `arguments` of a call, or in an `input`, can refer to the result of an earlier item. The result of an item `input` has `seq`. The form is `$<n>.<path>`: `<n>` is the number of the call (the first call is 1), and `<path>` is a list of names that are separated by dots. Each name selects a key of the `structuredContent` of that result, or an index when the value is a list. `"$5.componentType"` is the ID of the component type that call 5 made. `"$5.fields.0"` is the ID of its first field.

- A reference works as a string value and as the key of an object.
- A whole string `$<n>.<path>` is a reference. It gives the value with its type.
- A part `{{$<n>.<path>}}` of a longer string is a reference. It gives the value as text: a string as it is, and each other value as JSON. The `code` of `writeScript` can hold `const IMAGE = '{{$5.componentType}}'`.
- A string that has `$` in a different form is not a reference.
- A string that starts with `$$` is the same string with one `$` removed. No part of it is a reference.
- A reference to a call that did not run, to a call that gave an error result, or to a name that the result does not have gives the line `wishem: call <n> <tool>: error: The reference "<reference>" does not resolve: call <m> has no result.` or `... has no field "<name>".` The script sends no call for that line and continues with the next call.

The test `src/call-tools.guide.test.ts` runs this script as a child process with the calls file `tests/fixtures/guide-calls.json`.

The script has no option `--topic` and no option `--service`. Each of them stops the script with the line `wishem: Unknown option '<option>'` and exit code 1, and no workbench starts.

### Change the picture by hand

Edit a file in the model folder and save it. The page shows the new model. For example, in a second terminal, from the root of the repository:

```
sed -i 's/"Wishem"/"Hello"/' nodejs/wishem/workbench/model/state.json
```

The edit changes a tracked file. To restore it, run this command from the root of the repository:

```
git checkout -- nodejs/wishem/workbench/model/state.json
```

### Where a problem appears

- A problem in a model file appears in the terminal that runs `start` and in the tab `Problems` of the dock. The page keeps the last correct picture.
- A problem in a sidecar, a sidecar with no prop map, or a sidecar with no component type definition appears in the browser console.
- The errors and the warnings of the generator appear in the terminal that runs `start`.
- A file of the product views folder (`--product-views`) that the code part does not hold as state (for example a symbolic link) appears as a `warning` row in the tab `Problems`, with the file and the reason. The terminal line of the refused file does not change.
- A file of the product views folder that the page server cannot transform (a syntax error in a view file, a helper, or a sidecar) appears as an `error` row in the tab `Problems`, with the file, the message, and the line and the column when the page server gives them. The page shows no error overlay for it. A request of the file answers `500` with `The file has an error. See the problems panel.` A file of the workbench itself keeps the overlay of Vite.
- A fault of a script of the product, a script that waits, a task of the product that failed, and the run state `Failed` appear as rows in the tab `Problems` while the product runs. The fault row has the file `<script>.ts` and the line. A row leaves when the fault, the wait, or the failure ends (Resume, a repaired script, a new result of the task, Run, or Stop).
- The workbench process keeps these rows in the key `views` of the part `problems` (`createViewProblems` in `scripts/view-problems.ts`). It scans the folder at the start, at each add, change, or remove of a file of the folder, and at each request of `/@wishem/product-views.json`. The rows stay after a reload and with no page open. Each text of a row names the file relative to the folder, with no absolute path. A repair removes the row.
- The list `/@wishem/product-views.json` marks a pair with `failed: true` when its view file or its sidecar cannot be transformed.
- The page adds rows for the product views to the tab `Problems` (`viewProblemRows` in `src/tools/view-problems.ts`, read by `useViewProblems`): a sidecar that is not correct (the stage shows `The views of the product are not correct.`), a sidecar that names a component type that does not exist, a view file that cannot be loaded (`The view file cannot be loaded: <error>`), and a view that throws while its error box shows (the thing `View <name> · <component type>`). A row leaves when the cause leaves: a repair of the file, or a view that draws again. No text of a row holds an absolute path.
- A sidecar of the workbench views that is not valid JSON stops the page in the web browser with an error of Vite. The generator names the file in the terminal.
- When the model is not correct at the start, the script prints each problem and stops with exit code 1.
- When a port is in use, the script prints the port and stops with exit code 1.

### Add a view

1. Add the view file to `src/views/`, for example `src/views/Header.tsx`. The default export is a React component.
2. Add the sidecar `src/views/Header.view.json` with the kind and the ID of the component type: `{ "kind": "react", "componentType": "ct_..." }`. Use the ID from the definition file in the model folder.
3. Write the prop map and the generated types: `pnpm --filter @thrashplay/wishem-workbench-app generate`.
4. Import the type `Props` from `./Header.view.gen.js` in the view file.
5. Save the files. Vite shows the new view in the page.

## Views

`collectAppViews` (`src/views.ts`) collects the views of `src/views/` and the views of the stage types of Wishem in `stages/views/` of `@thrashplay/wishem-image-pipeline`. A view of `src/views/` has three files. The files have one base name, for example `AppBar`:

- `AppBar.tsx`: the view file.
- `AppBar.view.json`: the sidecar. It holds the kind of the view, the ID of its component type, and the prop map: `{ "kind": "react", "componentType": "ct_...", "props": { "title": "fld_..." } }`.
- `AppBar.view.gen.ts`: the generated types. It exports the type `Values`, with one member for each name of the prop map whose field the definition has, and the type `Props`. `Props` has one read-only member for each name of the prop map, and the member `wishem` that sends inputs.

The prop map maps the name of each prop to the ID of a field. A view uses only the names of the map. The generator writes the map of a new sidecar from the labels of the fields, and never changes a map that exists. A new label changes no name. The rule for a new name divides the label into words at each run of characters that are not ASCII letters or digits. The first word starts with a lower case letter. Each other word starts with an upper case letter. For example, the label `Max health` gives the prop `maxHealth`. To add a prop for a new field, add a name and the field ID to `props`.

### The guard and the error state of a view

`src/view-guard.tsx` wraps each view of the page in an error boundary (`guardViews`). The wrapper covers the built-in views and the project views. A view that throws while it draws shows `ViewError` in its own place, and the other pictures draw. The wrapper writes one console line `wishem: the view <file> failed: <message>` for each pair of view file and message. The boundary draws the view again when a field prop of the component changes or the view changes. The guard compares the field props by content, also the pictures of `reference` and `reference-list` fields, which the renderer makes new at each draw. A change of the store for a different component does not reset the boundary. A change of a referenced entity that the failed view draws resets it. An entry that did not change keeps its wrapper and its state when the page draws a new table.

`src/tools/project-views.ts` loads each project view alone (`loadProjectViews`). A pair that fails to load (an import that fails, a view file with no default export, a missing or refused view file, a sidecar with no prop map, or two sidecars for one component type) gives a failed entry for its component type, and the view of that entry throws the reason (`failedView`). A sidecar with no `componentType` gives one console error and no entry. `ProjectViews.failed` holds the `/@fs/` paths of the files of the failed entries. `mergeViews` gives the table of the page: a project view replaces the built-in view of its component type.

`src/main.tsx` draws the built-in views at once, and draws the merged table after the load. It waits for `startFastRefresh` of `src/hot.ts` before it loads the product views and the project views. `startFastRefresh` performs one empty React Fast Refresh, and does nothing in a production build. React then retries each failed error boundary at each later hot update. It passes `onCaughtError` to `createRoot`, which drops the errors that the guard reported (`isGuardedError`) and logs each other error. It draws one hidden element with `role="status"` (class `sr-only`). That element says `The view <file> cannot be drawn.` once for each new failure. `src/hot.ts` wraps `import.meta.hot`: the page reloads on `vite:afterUpdate` for the path of a failed entry, because a hot update of a file that failed to load changes nothing on the page.

`ViewError` (`file`, `message`) is a `Callout` of the variant `danger` with the title `The view <file> cannot be drawn.` and the first line of the message (at most 300 characters, then `…`). Its root has `role="group"` with the title as its name. It has no live region and no control.

### Write the generated types

```
pnpm --filter @thrashplay/wishem-workbench-app generate
```

The script reads the model folder of `@thrashplay/wishem-workbench` and the sidecars in `src/views/`. It writes the prop map of each sidecar that has none. It prints one line for each file that it wrote, changed, or removed. It prints nothing for a file that did not change. It prints a warning for a name of a prop map whose field does not exist, and for a field that the map does not name.

The script stops with exit code 1 when the model is not correct, when a sidecar is not valid JSON or has no `componentType`, when the `views` folder cannot be read, when a prop map is not correct, or when a label gives no usable name for a new prop map. A label gives no usable name when it gives an empty name (for example `???`, #664), a name that starts with a digit, a reserved name (`wishem` or `key`), or the same name as another field of the component type. The script writes no map and no file for that sidecar. A label gives no error for a sidecar that has a prop map.

Commit each generated file. A test of the package fails when a generated file is not current.

| Option      | Default                                            | Meaning                                                                                                               |
| ----------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `--check`   | off                                                | Change no file. Stop with exit code 1 for a file not current, and for a sidecar with no prop map.                     |
| `--model`   | the model folder of `@thrashplay/wishem-workbench` | The model folder.                                                                                                     |
| `--views`   | `src/views/` of the package                        | The folder of the sidecars. The script writes the files here.                                                         |
| `--scripts` | none                                               | The folder of the scripts. The script writes `<Name>.script.gen.ts` here, and no view type unless `--views` is given. |

For example, to check that the files are current:

```
pnpm --filter @thrashplay/wishem-workbench-app generate --check
```

A relative `--model`, `--views`, or `--scripts` path starts from the folder where you run the command.

### Write the types of the scripts

```
pnpm --filter @thrashplay/wishem-workbench-app generate --model <model folder> --scripts <scripts folder>
```

With `--scripts`, the script runs the generator of `@thrashplay/wishem-scripts/script-types` on the folder. It writes `<Name>.script.gen.ts` for each `<Name>.script.json`, and the prop map of a sidecar that has none. It removes a generated file that has no sidecar. It prints the lines in the form of the lines for the views, and `wishem: the generated files of <n> scripts are current` when no file changes. With `--scripts` and no `--views`, the script writes no view type. With both options, the script handles the views first and the scripts second. A sidecar of a component type that the model does not define gives a warning and no file. With `--check`, the script changes no file and stops with exit code 1 for a file that is not current.

## Change the title in the page

The title of the app bar is a button with the tooltip `Change the title`. To change the title:

1. Select the title with the mouse, or move to it with Tab and press Enter or Space. A text field opens with the title, and all its text is selected.
2. Type the new title. The field shows the case that you type. Enter saves it. A move of the focus out of the field also saves it.
3. To cancel, press Escape. The field closes and the title does not change.

A new text that is empty or the same as the title closes the field and sends no input. While the app bar waits for the answer of the workbench, the field is read-only and the label `SAVING` shows beside it. After the workbench accepts the change, the field closes and the focus goes to the title.

When the workbench does not accept the change, the field stays open with your text. A line below the bar shows `The title is not saved.` and the reason. A new Enter sends the change again. A move of the focus does not send it again.

The file `src/outcome-text.ts` makes the text of the reason:

| Reason                                    | Text                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| `not-running`                             | `The workbench does not run. Start it, and try again.`                        |
| `unknown`                                 | `The connection ended before an answer. Look at the title after it connects.` |
| `not-permitted`                           | `This page cannot send changes.`                                              |
| `invalid` with a problem                  | The message of the first problem.                                             |
| `invalid` with no problem, `unknown-type` | `The workbench refused the change.`                                           |
| `failed`                                  | `The workbench failed to apply the change.`                                   |

## The product panel

With the part `product` in the joined state of the link, the page shows the product panel in the tab `Game`. Without that part, the page shows the zero state. `ProductTool` in `src/tools/` reads the part with `usePart` and gives it to `ProductPanel` of the catalog. It also reads the parts `asset-files` and `product-asset-files` with `usePart` and `readAssetFilesPart`, and gives them to `ProductPanel` as `files` (a part for each store ID). A part that is missing or not valid gives no path. With no prop `files`, no asset has a path. The tool is not a view. The `Renderer` still reads only the part `store`.

- The select `Model` is above the list, in the column of the list. Its options are `Game` (the first value, also after a reload) and `Workbench (tools)`. With `Game`, the panel shows the part `product` and sends `product/<operation>` inputs. With `Workbench (tools)`, the panel shows a warning callout (`WorkbenchModelCallout`) at its top, shows the part `store`, and sends `store/<operation>` inputs, where `<operation>` is `set-field`, `clear-field`, `add-reference`, `remove-reference`, `set-entity-enabled`, `set-component-enabled`, `add-entity`, `add-component`, `remove-entity`, `remove-component`, `set-asset-enabled`, `set-asset-name`, or `remove-asset`. A change of the select clears the selection. With `Workbench (tools)`, the panel shows no script fault. The select is state of the page. `ProductTool` reads the parts `product` and `store`, and holds the value of the select. `ProductPanel` gets the model of the panel (`model`), the models that a `component` field can name (`scope`, with the name of the store of each), and the select (`source`, `onSource`).

- While `play` runs or is paused (`runState` of the part `constructs`), the select `Model` is `Game`, and the stage link has a port, `ProductTool` reads the part `store` of the stage link and gives `ProductPanel` the live values of the selected entity (`live`) and the run status (`run`). Each row shows the live value. A row with a different saved value shows `Saved value: <text>` and the button `Keep live value`, which sends `product/set-field` or `product/clear-field` with the live value. The panel shows the run mark (a `Callout` of the variant `info`) and the inspector has the border `border-s-4 border-info`.

- In the run mode, `ProductTool` gives `ProductPanel` the run-only assets (`liveAssets`): each asset of the live model that the saved model does not have. The assets section shows them after the saved assets, with the badge `Added in run`. They cannot be selected. The run mark then has the text `An asset with the badge Added in run is in the running game only. Stop removes it.`.

- The name of an entity or of an asset is the value of its name field, with no spaces at its ends. The name field is the first field, in the order of the components and then of the fields of each type, that has the type `string`, the label `Name` (the case and the spaces at the ends of the label do not count), and a value that is not empty. A disabled component counts. `nameOf` of `@thrashplay/wishem-core` gives the name, and `src/components/entity-name.ts` re-exports it.
- The text of an entity in the panel is `entityNames` of `@thrashplay/wishem-core`: its name, or else the labels of the types of its components (in the order of the components, also for two components of one type), or else `No components`. Among the entities with no name and the same base text, the n-th (n of 2 or more) gets `<base> <n>`, for example `Coin 2`. `ProductPanel` makes the map one time for each render. `componentFieldView` and `entityRemoval` make it from the model of each group.
- The label of an asset is its name, or else the stem of its first path in the part of the asset files of its store (`iron-ring` for `assets/iron-ring.png`), or else the labels of the types of its components, or else `Asset`. The text of an asset is `<label> · <short ID>`.
- The list shows each entity with its name and the first 10 characters of its ID. An entity that is not enabled shows the badge `Disabled` after its name. The entity of a script fault shows the badge `Script error` after its name. Each entity with a component of a waiting script shows the badge `Script waits`, after the badge `Script error`. Select an entity to see its inspector. The selection is state of the page. A reload clears it.
- The inspector shows one group for each component of the entity, in the order of the components. The legend of a group has the label of the type and the short ID of the component. Each group has one row for each field. A text field changes a `string`, a `number`, or a `bytes` value. The page sends the text as a string, and the store checks it. A check box changes a `boolean`. A select changes a `reference`, a `component`, or an `asset` field (see below). A list control changes a `reference-list` or an `asset-list`. An `image-list` row and a `component-list` row only show their values (see below).
- The section `Component types` is in the left column, below the entity list and above `Assets` (`ComponentTypesSection` in `ProductPanel`). It has the button `New component type` (`data-new-type`) and its form (`NewTypeForm`): the field `Label`, `Create`, and `Cancel`. Enter presses `Create`. Escape and `Cancel` close the form and move the focus to the button. `ProductPanel` takes the prop `newType` (`create`, `labelError`). With no `newType`, the button is disabled. The page trims the label and refuses an empty label and a label of another type of the model with `typeLabelError`, before the send. `Create` sends one `add-component-type` input (`<store>/add-component-type`, with the store of the select `Model`) with the ID `ct_<UUID>` (`newId('ct')`), the label, and no field. A refusal of the store shows its text in the form, which stays open. On success, `ProductTool` calls `onOpenType` with the origin `new` (the target, the new ID, and no component), and the component type panel of the new type opens. `onOpenType` has the origin `component` for the button of a type in the inspector. `ProductTool` also calls `onOpenType` with the origin `list` (the target and the type, no component) for a row of the list. After `Back to the product panel`, `Page` moves the focus to `New component type` for the origin `new`, to the row `[data-type-row]` of the type for the origin `list` (else to `New component type`, when the type is gone), and to the button of the component for the origin `component`, else to the entity list.
- `ProductTool` reads the parts `product`, `store`, `product-code`, and `code`. It gives `ProductPanel` the prop `code` (`product-code` for the source `product`, `code` for `workbench`; a missing part is `{}`) and `onOpenListType`. `ComponentTypesSection` draws `ComponentTypeList` with `typeList(model, code)`, so the rows follow the model and the code files.
- `ComponentTypeList` (`src/components/`) draws the inside of the section `Component types`: the title row with the count of the rows, `NewTypeForm`, a row for each type (`rows` of `typeList`), and the group `No component type` (`loose`). Props: `rows`, `loose`, `newType`, and `onOpen`. A row is a `button` with `data-type-row` (the ID) in a `ul` with the name `Component types`. It shows the label, the badges `Script` and `View`, and the uses (`countText`), and it calls `onOpen(id)` on a click or Enter. The rows have one tab stop (the row that last had the focus, else the first row). ArrowDown, ArrowUp, Home, and End move the focus with no wrap. The list has no limit of rows. The group shows only with one or more loose files: each item is the file name and a badge, and it is no button. With no row, the list shows `No component types yet.`.
- The fault of a script: while the part `update` of the stage link of `play` holds a fault, the group of the component of the fault shows the callout `Script error` with the text `The script <name> failed at the event <event>: <message>`. The callout is after the check box `Enabled` of the group and before its rows. No other group shows it. With no stage link, the panel shows no badge and no callout. The tool reads the fault with `useScriptFault` (`src/tools/script-fault.ts`) and gives `fault` to `ProductPanel`.
- A waiting script: while `waiting` of the part `update` of the stage link of `play` holds a script, each group of a component of its type shows the callout `Script waits` (variant `warning`, no role `alert`) with the text `The script <name> waits for the field <field> of the prop "<prop>". The component type <label> does not have it. The script runs again when the field comes back or when the script changes.` With two or more missing fields, the text names each one, joined with `, `, and says `them`. The callout is after the check box `Enabled` and the callout `Script error`, and before the rows. With no stage link, or with the select `Model` at `Workbench (tools)`, the panel shows no badge and no callout of a wait. The tool reads the scripts with `useWaiting`, writes each text with `waitText` (`src/tools/script-fault.ts`), and gives `waiting` to `ProductPanel`.
- The inspector has the check box `Enabled` of the entity below its ID (accessible name `Entity enabled`), and the check box `Enabled` of each component below its legend (accessible name `<label> <short ID> enabled`). A change sends one `product/set-entity-enabled` input (`entity`, `enabled`) or one `product/set-component-enabled` input (`component`, `enabled`). While the change waits, the box is disabled and has `aria-busy="true"`. After a rejection, the box shows the flag of the part `product`, and the alert `The change is not saved. <reason>` shows below it. The focus stays on the box. A disabled component keeps its rows active. A rewind of the hub restores the flag.
- The select of a `component` field shows the mono label `component`. It lists the components that meet the requirement of the field, in the groups `Workbench` and `Product` for a field of the workbench, and in one group with no label for a field of the product. An option reads `<type label> · <short ID>` and then `in asset <asset text>` or `in <entity name> · <short ID>`. With no value, it shows the disabled option `No value` and the text `no value`. A selection commits one value. When the value is not a valid reference, the select keeps the value as a disabled selected option with the text `(not valid)`, has `aria-invalid="true"` and a border in `danger-text`, and names a reason line with `aria-describedby`. The reason line has no role `alert`. The `alert` line of a rejected change shows below it. A selection of a different component, a clear, or a repair of the target ends the error state.
- The select of an `asset` field shows the mono label `asset`. It lists each asset of the model of the panel that has a component of the type `requires` (with no `requires`, each asset), in the order of the model, in one group with no label. The flag `enabled` does not remove an option. An option reads the text of the asset. The closed select shows the label, cut with an ellipsis, and then the short ID as a mono label in `fg-muted`. A value that is not valid, or a text with no short ID, shows the text of the native select. A selection sends one `<store>/set-field` input with the ID of the asset. A value that no option has (a string with no asset, an asset that does not meet `requires`, or a selection that waits for its outcome) shows as a disabled selected option with the text of the asset or its short ID.
- The assets section is below the list, in the column of the list (`<section aria-label='Assets' data-assets>`). It shows the last `LIST_LIMIT` (8) assets of the model of the panel, in the order of the model. With more than 8 assets, the line of a long list (`LongListLine`) is below the import controls and above the items: `<shown> of <count> shown` and the button `Show all <count>` or `Show the last 8`, with the accessible name `Show all <count> assets` or `Show the last 8 assets`. The header shows the number of all assets. The state "all shown" stays while the model holds more than 8 assets, and returns to "last 8 shown" for 8 assets or fewer and for a change of the select `Model`. When the button goes away while it has the focus, the focus goes to the first enabled button of the section, or else to the asset list. Each item has a thumbnail, the label of the asset, the short ID, the badge `Disabled` for an asset that is not enabled, and the number of uses. The number of uses counts the `asset` values, the `asset-list` items, and the `candidate` of each `image-list` item of the entities and of the assets that name the asset. With no asset, it shows `No assets yet.` The thumbnail loads the first `bytes` value that accepts an image from `bytesUrl(hash)` of the port, as an `img`. A failed load shows `not shown`, and a new link loads the image again. The page reads one entry of the part `product-bytes` (model `Game`) or `bytes` (model `Workbench (tools)`) only, for the header of the selected asset (see "The selection of an asset"). The controls of the section are the import controls (see "Import of PNG, JPEG, and WebP files"), the button of a long list, and the options of the list. The Tab order of the section is `Add image`, the button of a long list, and the tab stop option.
- The selection of an asset. `ProductTool` holds one selection (`PanelSelection`: `{ kind: 'entity' | 'asset'; id }`). A click, Enter, or Space on an option selects its asset and clears the selected entity. A selection of an entity clears the selected asset. A change of the select `Model` clears both. `onSelection` gets `[]` while an asset is selected. When the selected thing leaves the model of the panel, the selection clears. When the focus was in the inspector, it goes to the list of its kind: the `nav` for an entity, the tab stop option of the asset list (else its root) for an asset. A selection sends no input.
- The inspector of an asset. It shows the label of the asset (`assetLabel` with its paths) as the heading, its full ID, the header (`AssetHeader`: the large thumbnail, `Media type`, `Size`, `Uses`), the pixel view (`PixelView`), the check box `Asset enabled`, and one group for each component, with the rows of an entity. It shows no callout `Script error` or `Script waits`. `Asset enabled` sends one `<store>/set-asset-enabled` input (`asset`, `enabled`). A field row sends the same input as the row of an entity. The key of the inspector is `entity:<id>` or `asset:<id>`.
- The reads of the header. `useByteEntry(port, partId, hash)` (`src/tools/use-byte-entry.ts`) gives the valid entry of the picture hash of the selected asset (`byteEntryOf`), or `undefined`. With no hash, it reads no part. A change of a different entry gives the same object, so the header does not draw again. A late `product-bytes/add` or `bytes/add` for the hash fills the header with no reload.
- Import of PNG, JPEG, and WebP files. The assets section has the menu button `Add image` with the items `Add image from file...` (it opens a hidden file input that takes more than one file) and `New image asset...` (it opens the dialog `New image asset`), the results of the current import in one `status` element with `aria-atomic="false"`, and the button `Clear results` (it moves the focus to `Add image`). The hook `useFileDrop` takes dropped files on the whole window while the panel draws a product. It acts only for a drag with `Files` that no other listener prevented and that no `dragstart` of the page began. It prevents the default of `dragenter`, `dragover`, and `drop`, also with no input port, and shows `DropOverlay` from `dragenter` to `drop` or to a `dragleave` with a `relatedTarget` of `null`.
- `mediaTypeOf` finds the media type (`image/png`, `image/jpeg`, or `image/webp`) from the first 12 bytes of a file, not from its name or its browser type. `importTarget` finds the first type with a `bytes` field that accepts that media type. `uploadImage` posts a file to `/import?name=<name>` with that `Content-Type` (the time limit is 60 seconds) and gives the hash. `createImportQueue` runs one file at a time, with at most 20 files that wait or run, and `useImport` joins it to `ProductTool`. Each file goes through the checks of its size, the media type from its bytes and the type of the asset (`The product imports only <list> files.` when there is none), the input port, the upload, and one `product/add-asset` input with a new asset that has one component with the hash. An import goes to the product with each value of the select `Model`; with `Workbench (tools)` the section shows the note `An import adds an asset to the product.`
- The list control of a `reference-list` field shows one item for each ID, in order, with the name and the short ID of the entity and the button `Remove` (accessible name `Remove <name> · <short ID>`). Below the items are a select of the entities that the list does not hold (accessible name `Add to <label>`) and the button `Add`. The select includes the entity of the row. An empty list shows `empty list`. A field with no value shows `no value`, and `Add` sets the list. When the list holds each entity, the select and `Add` are disabled.
- The list control of an `asset-list` field is the list control of a `reference-list` field with a thumbnail in each item. The mono label is `asset-list`. The items and the select use the assets of the model of the panel that meet `requires` (`assetListView` gives them, in the order of the model, with the text of each asset). The thumbnail shows the first image of the asset from `bytesUrl(hash)`. An item whose asset is not an option shows its short ID and `no image`. The flag `enabled` does not remove an option. `Add` sends one `<store>/add-reference` input with the ID of the selected asset, and `Remove` sends one `<store>/remove-reference` input. The control shows the last 8 items of the value (`LIST_LIMIT` in `src/components/list-limit.ts`). With more than 8 items, a line above the items shows `8 of <count> shown` and the button `Show all <count>` (see "A long list" below). After a `Remove`, the focus goes to the `Remove` of the item that now has the whole index of the removed item. When that item is not shown or is absent, the focus goes to the last shown `Remove`, and with no `Remove` to the select. After an `Add` that empties the select, the focus goes to the last `Remove`.
- The row of an `image-list` field shows its value and has no control to change an item. The mono label is `image-list`. The row has an ordered list (`<ol>`, named by the label of the field) with one item for each shown item of the value (`data-item`). It shows the last 8 items of the value. The `start` of the list is the position of the first shown item in the whole value, so the items keep their numbers. With more than 8 items, a line above the list shows `8 of <count> shown` and the button `Show all <count>` (see "A long list" below). Each item has a thumbnail of the image from `bytesUrl(hash)`, the candidate, and the notes. The candidate shows the label and the short ID of the asset (the `assets` of the field, from `assetListView`), or the short ID of an asset that is not an option, or `no candidate`. The notes are pairs of a name and a value, sorted by name, or `no notes`. The pairs are in one column below 512 pixels and in two columns from 512 pixels. A field with no value shows `no value`, and an empty list shows `empty list`. The items have no stop of the Tab key. `Clear` is the same button as in the other rows.
- The row of a `component-list` field shows its value and has no control to change it, and no `Clear`. The mono label is `component-list`. The row has an ordered list (`<ol>`, named by the label of the field) with one line for each item of the value, in order (`data-item`). A line shows the text that the select of a `component` field shows for that component, also for a component that does not meet `requires`. An item with no target shows `Not found`. A list with no item shows `No components.` The row shows the first 8 items. With more than 8 items, a line above the list shows `8 of <count> shown` and the button `Show all <count>`, and with all items shown the button `Show the first 8`. The button is the only stop of the Tab key in the row. When the button goes away while it has the focus, the row moves the focus to no element. In the run mode, a row with a different live value shows the lines of the live value and `Saved value: <n> items`, with no button `Keep live value`.
- A long list: the row of an `image-list` field and the list control of an `asset-list` field show the last `LIST_LIMIT` (8) items, in the order of the value. A `reference-list` field shows each item. Above the limit, the component `LongListLine` shows one line above the items: the text `<shown> of <count> shown` and the quiet button `Show all <count>` (closed) or `Show the last 8` (open, text `<count> of <count> shown`). The accessible name of the button is its text and the label of the field, for example `Show all 20 images`. The button has `aria-expanded` and `aria-controls` (the ID of the list), and the list has `aria-describedby` (the count text). The button changes no value and sends no input. It works with no change function and while a change saves. The state "all shown" stays while the value holds more than 8 items. It returns to "last 8 shown" when the value holds 8 items or fewer, and for a different entity. When the button goes away while it has the focus, the focus goes to `Clear`. The helper `shownItems(items, showAll)` gives `shown`, `first`, and `long`.
- `Add` sends one `product/add-reference` input, and `Remove` sends one `product/remove-reference` input. The payload has the keys `component`, `field`, and `reference`. The other rows send `product/set-field`. Each change of a list is one step in the record, and a rewind undoes it.
- After an accepted `Remove`, the focus goes to the button `Remove` of the next item, then of the previous item, then to the select. After an accepted `Add`, the focus stays on `Add`. When the list then holds each entity, the focus goes to the last button `Remove`. After a rejection, the focus stays on the control that the designer used.
- A `string` field is a text area with one row for each line, from 1 to 12 rows. Shift+Enter adds a line break. Enter or a move of the focus commits a text field or a text area. Escape restores the value of the part. A text that is not a number gives the alert `Type a number.` and sends no input. A text that is not saved stays in the field while the field has the focus. When the field does not have the focus, it shows the value of the part, and the alert shows `"<text>" is not saved.` and the reason, with a `\` before each `"` and each `\` of the text. The next edit or Escape removes the alert. After a rejection, a check box and a select of a value show the value of the part, and the alert shows `The value is not saved.` and the reason. When such a control had the focus at the change, the focus returns to it after the outcome, if no other element took it.
- A commit sends one `product/set-field` input through the input port of the page. The record of the hub holds the source `page-<hex>-input`. The storage subsystem of the product writes the `state.json` of the product folder.
- Each row has the button `Clear`. Its accessible name is `Clear <field>`. A press sends one `product/clear-field` input through the input port, and the field has no value. The row then shows `no value` (a reference shows the option `No value`).
- The button `Clear` is disabled (`aria-disabled`, with `focusableWhenDisabled`, so it keeps the focus) when the field has no value, while the row saves, and when the page has no input port. A text draft commits on the blur before a press, and the button is disabled while that commit saves. A refused draft does not block `Clear`: the clear removes the draft and its alert.
- A reason why the workbench does not accept a clear shows below the row as `The value is not cleared. <reason>`. An accepted change or clear removes the line.
- A reason why the workbench does not accept the change shows below the row, with the text of `src/outcome-text.ts`.
- `Create entity` is the maker button at the end of the list header (and below `No entities yet.`). A press sends one `<store>/add-entity` input with `{ entity: { id, components: [] } }` and no `index`. `ProductTool` makes the ID with `makeId` (`e_<UUID>`, `c_<UUID>`, from `crypto.randomUUID()`). When the outcome is `ok` and the model holds the entity, the panel selects it and moves the focus to the select `Component type`. The outcome and the part change can arrive in either order. A refusal does not change the selection and shows an alert below the button.
- Duplicate (the action `duplicate` of `EntityList`, from `ProductPanel`) copies an entity with `duplicateEntity` of `@thrashplay/wishem-core` and sends one `<store>/add-entity` input with the copy and the `index` directly after the original. A second Duplicate while one waits sends nothing. After the outcome `ok`, `ProductPanel` calls `onDuplicated` with the ID of the copy. When the model holds the copy, `ProductTool` selects it and moves the focus to its row (`data-entity-row`). The outcome and the part change can arrive in either order. A refusal does not change the selection and shows the alert `The entity is not duplicated.` and the reason, in the place of the alert of `Create entity`. The next action clears it.
- The row `Add component` ends the inspector: the select `Component type` (the types of the model of the panel) and the button `Add component`. A press sends one `<store>/add-component` input with `{ entity, component: { id, type, fields: {} } }`. The select keeps its value, so a second press adds a second component of the same type. The focus stays on `Add component`.
- `Remove entity` (accessible name `Remove entity <name> <short ID>`) is on the heading line of the inspector. `Remove` of each group (accessible name `Remove the component <label> <short ID>`) is at the end of the legend line. A removal with no impact sends `<store>/remove-entity` or `<store>/remove-component` at once. A removal with an impact opens `RemoveCheck` below the button, and the focus goes to `Cancel`.
- Rename an entity in place. F2 on a row of the entity list, or a double click on it, changes the row to a text box (`EntityList`, `onRename`, `initialRename`) with the accessible name `Name of <text of the entity>`. The box holds the stored name (`storedName` of the item, from `nameOf`), or is empty, with the text of the entity as placeholder. All text is selected, and the box has the focus. Enter and a blur send one `<store>/set-entity-name` input with `{ entity, name, ids }`: the trimmed text, and the new IDs `componentType` (`makeId('ct')`), `field` (`makeId('fld')`), and `component` (`makeId('c')`). A text equal to the stored name, or an empty text for an entity with no name, closes the box and sends nothing. An empty text of a named entity sends the empty name. Escape closes the box and sends nothing. While the input waits, the box is read-only with `aria-busy`, the row shows `Saving`, and a second Enter sends nothing. A refusal keeps the box open with the text and the alert `The name is not saved.` and the reason. After Enter and Escape, the focus goes to the row. A key in the box stops at the box: Delete, the arrows, and Ctrl+D do not reach the keys of the list. With no `onChange` (no input port), `onRename` has no value, and F2 and a double click do nothing. The browser test is the second test of `tests/structure.guide.spec.ts` (steps 3, 4, and 6 of the test guide of the change 1665-entity-name-rename).
- Rename an asset in place. F2 on an option of the assets section opens the name form of the asset (`AssetNameForm`) over its row. A double click on an option does the same, except on an image asset of the model `Game`: there it opens the image tab of the asset. The form is: one text input with the label `Asset name`, the first text selected, and the focus. The first text is the name of the asset (`nameOf`), or its label. Enter and a blur send one `<store>/set-asset-name` input with `{ asset, name, ids }`: the trimmed text, and the new IDs `componentType` (`makeId('ct')`), `field` (`makeId('fld')`), and `component` (`makeId('c')`). A text equal to the first text closes the form and sends nothing. An empty text sends the empty name. Escape closes the form and sends nothing. While the input waits, the text input is read-only and the form shows a spinner. A refusal keeps the form open with the typed text and the alert `The name is not saved.` and the reason; the next edit clears the alert. After a save or Escape, the focus goes to the option. With no input port, F2 and a double click do nothing. After a rename, the row, the heading of the inspector, and the closed select and the options of each `asset`, `asset-list`, and `image-list` field show the new name with no reload (`ProductPanel` gives `names` from `nameOf`).
- `Replace image` is a quiet button in `AssetHeader`, below `Uses`. It is disabled with no `onReplace` or no `accept`: for the model `Workbench (tools)`, for an asset with no `bytes` field that accepts an image, and with no input port. It clicks a hidden file input (`data-replace-picker`, one file) whose `accept` is the `IMPORT_TYPES` that the field accepts. `replaceImage` (`src/tools/replace-image.ts`) checks the file (`fileProblem`, `mediaTypeOf` of the first 12 bytes, `acceptsMediaType`), uploads it with `uploadImage`, and sends one `set-field` input with the new hash. When the pipeline of the asset has a `File` stage first in its list (`fileStageOf`), the input is `store/set-field` on `file` of that stage. Else it is `product/set-field` on `assetImageField`: the `bytes` field whose hash the header shows, else the first `bytes` field that accepts an image. The refusal `The image is not replaced.` and its reason show as an alert below the button. The next press clears the alert. While the upload or the input waits, the button shows its loading state and a second file does nothing. `ProductTool` gives `onReplaceImage` to `ProductPanel` only for the model `Game` and only with an input port. `AssetHeader` gives the function that opens the picker through the prop `pickerRef`.
- `Remove asset` (accessible name `Remove asset <label> <short ID>`, attribute `data-remove-asset`) is on the heading line of the inspector of an asset, in place of `Remove entity`. Delete on an option of the assets section selects the asset and does the same (`AssetList` prop `onRemove`; with no input port, Delete does nothing). The check opens for each asset, also with no use, because the asset holds its picture. `Remove` sends one `<store>/remove-asset` input with `{ asset, clear: true }`. `Cancel` and Escape give the focus back to `Remove asset`, or to the option after Delete. After the removal, the focus goes to the assets section. A refusal shows in the check as `The asset is not removed.` and the reason.
- The row menu of an asset. A right click, Shift+F10, or the menu key on an option opens a `Menu` with the label `Asset actions` and the items `Rename` (`F2`), `Replace image`, and `Remove` (`Delete`). Each item does what its key or its button does, after the focus is back on the option. `Rename` opens the name form. `Replace image` selects the asset and opens the file picker of its header (`pickerRef` of `AssetHeader`). `Replace image` is disabled when `canReplace` gives false (no `onReplaceImage`, the model `Workbench (tools)`, or an asset with no image field). With no `onRename` and no `onRemove`, the menu does not open and the menu of the web browser stays.
- `holders` is a prop of `ProductPanel`: the models that can name an entity or a component, with the name of the store of each (`ProductTool` gives `[product, store]` for the model `Product`, and `[store, product]` for the model `Workbench`; a store that has no part is not in the list). `removal.ts` reads it to find the impact of a removal: `values` (the field values that the removal loses), `broken` (a `component` value that names a removed component: it shows as not valid after the removal), `cleared` (the uses that the removal of an asset clears: an `asset` value, each `asset-list` item, and each `image-list` candidate that names the asset, one holder for each use; `[]` for an entity and a component), and `blocking` (a `reference` value or a `reference-list` item of a different owner that names the entity: the store refuses the removal).
- `RemoveCheck` (`kind` `entity`, `component`, or `asset`) shows `Remove the <kind> <name> · <short ID>?`, `It loses <n> value(s).` (for an asset: `It clears <n> use(s).` and the `cleared` fields as lines, with a button for an entity holder and text for an asset holder, below `These fields use the asset. The removal clears them:`), the `broken` fields as lines, and the `blocking` fields as quiet buttons (`<field label> of <owner text>`, the text is the accessible name) below `These fields name the entity. Clear each one first:`. With `blocking`, the check has `Cancel` only. `Cancel` and Escape close the check, send nothing, and give the focus back to the remove button. A refusal shows in the check as an alert.
- After the removal of the selected entity with `Remove entity` of the inspector, the focus goes to the list. After a removal from the list (the action `remove`), the panel selects the entity after the removed one, else the one before it, and moves the focus to its row; with no entity left, the focus goes to `Create entity`. The check that the list opens returns the focus to the row of the entity after Escape or `Cancel`. The action `addComponent` selects the entity and moves the focus to the select `Component type`. After the removal of a component, the focus goes to `Remove` of the group at the same place, else of the last group, else to the select `Component type`. While the product runs, the controls stay enabled and change the running construct. With no input port, `Create entity`, the select `Component type`, `Add component`, and each remove button are disabled.
- A hand edit of the `state.json` of the product folder shows in the panel with no reload. A rewind of the hub restores the value in the panel and in the file.
- When a hand edit removes the selected entity, the panel clears the selection. If the focus was in the inspector, the focus moves to the list.

The browser tests of the panel are in the Playwright project `product` (`tests/product.spec.ts`). `scripts/e2e-server.ts --product` starts a second workbench. It mounts a copy of the sample product from `.e2e-product/` and uses the model folder copy `.e2e-product-model/`. Both folders are git-ignored. It loads no product scripts.

The browser test of the names is in the Playwright project `names` (`tests/names.guide.spec.ts`).

The browser test of the selection of an asset is in the Playwright project `asset-select` (`tests/asset-select.guide.spec.ts`).

The browser test of the pixel view is in the Playwright project `pixel-view` (`tests/pixel-view.guide.spec.ts`). The spec starts `scripts/e2e-server.ts --asset-list` on the port `pixel-view`, in its own process group, and stops it.

The browser test of the stage type `Generate` is in the Playwright project `generate` (`tests/generate.guide.spec.ts`). The spec starts the fake image service on a free port and `scripts/start.ts` on a new project, with a secret store file that holds a test value of `pixellab`, in its own process group, and stops them. Run it with `WISHEM_E2E_SERVERS=none` and `--project=generate`.

The browser test of the filters of the entity list and the asset list is in the Playwright project `list-filter` (`tests/list-filter.guide.spec.ts`). The spec starts `scripts/start.ts` on copies of the fixture `tests/fixtures/list-filter/model` and of the workbench model, in its own process group, and stops it. Run it with `WISHEM_E2E_SERVERS=none` and `--project=list-filter`.

## The wish box

When the port reads the part `agent`, the page shows the region `Wishes` as the tab `Wishes` of the dock below the main area, across the full width (`WishTool` in `src/tools/WishTool.tsx` gives its props to `WishDock`). The region shows with no product too. `Page` keeps the selection of the product panel (`onSelection` of `ProductTool`: `[]` or `["<source>:<id>"]`, with `source` `product` or `workbench`, and `[]` when the panel goes away) and gives it to the wish tool.

- A wish: Enter in the prompt box sends one `agent/wish` with a new wish ID (`wish-` and a UUID), the text, the place `{ "kind": "wish-box" }`, the selection, and `lastTurns` of the part (at most 6 turns of at most 2000 characters). The box is in its working state from the press until the part shows the wish, so a second Enter sends nothing. When the hub refuses the wish, the box shows `Not sent.` and the problem, and keeps the text.
- The working state: the box shows `Stop` while any wish of the part has the status `running` or `stopping`, also for a wish of a different page. `Stop` sends `agent/stop` with the wish ID of the running wish, or of the send in flight. Each turn shows the tool names of its reports.
- Undo: `Undo last wish` sends `agent/undo` with the wish ID of the last entry that has changes and no undo. It is enabled when such an entry exists, no wish runs, and no undo is pending. A refusal with `laterSeqs` opens the undo check, and `Undo all` sends `agent/undo` with that wish ID and `includeLater`. A refusal with no list shows `Not undone.` and the problem. The check closes at `Cancel`, when an undo is done, when a wish starts, and when its wish is not the target.
- A package request: while a request of a wish waits, its turn shows the `PackageApproval` and the badge `Waiting for you`. `Allow` and `Deny` send `agent/approve` with the wish ID, the `seq` of the request, and `allow` or `deny`. Both buttons are disabled while the answer is in flight, and with no link they are disabled with `Not connected`. When the hub refuses the answer, the request shows `Not answered.` and the problem, and the buttons are enabled again. When a second page answered first, the request leaves the turn and the line of the part shows. Focus does not move when the request shows. After an answer, focus moves to the prompt box when it was on a button of the request. An undo of the wish removes its request lines.
- The reply, the text of the answer, each change, and each assumption show as Markdown (raw HTML shows as text, only `http` and `https` links open, images do not load, tables show as text). The wish and the problem show as plain text.
- With no set height, the `Dock` keeps its maximum height `--dock-max-height` (`min(26rem, 50vh)`). With a set height (the handle `Dock height`, see "The layout of the page"), the `Dock` takes that height and the region scrolls inside it. A folded `Dock` is one tab line, and the prompt box keeps its text. The region `Wishes` has no border, no surface, and no label of its own: the `Dock` gives the frame, and the tab names it. At a page width of 480 px or less, the prompt box has 1 line at least (`useNarrowDock`), so the full box shows at 320 px.
- The conversation is the part `agent`: a reload of the page shows the same turns, and a new start of the workbench shows none.

The browser tests of the region are in `tests/workbench.spec.ts`, `tests/product.spec.ts` (also at 320 px wide), and `tests/run.guide.spec.ts`. The test guide of the wish box is in `tests/wish-box.guide.spec.ts` (mode `--wish-box`) and `src/start.wish-box.guide.test.ts` (the Claude adapter with the fake command).

## The undo of the last change

`ChangeUndoTool` (`src/tools/ChangeUndoTool.tsx`) is the tool of the bar `Changes`. `Page` draws it after `ScriptFault`, below the app bar line and above the main area. It reads the parts `changes` and `agent` and draws nothing when the port reads no part `changes`. The bar gets the items of `last`. It is disabled with `Not connected.` when the page has no input port, and with `A wish runs.` while an entry of the part `agent` is `running` or `stopping`. The button sends `changes/undo` with the `seq` of `last` (`changesInputs.undo`, imported from `@thrashplay/wishem-agent/changes/change-list`). The bar is busy from the press until the part `changes` shows `undo` with the `seq` of that input and a status other than `pending`. A second press while busy sends no input. A refusal of the input, or `undo.status` `refused` for the own input, shows `Not undone. <problem>`. The `undo` of another page shows nothing. After a done undo, the focus stays on the button when it is enabled, else it goes to the section. The start script runs the runner of the undo (`attachChangeUndo`).

## The undo bar

`UndoBar` (`src/components/UndoBar.tsx`) is the bar of the last change: a `section` with the label `Changes`, the border `border-b border-line`, the button `Undo last change`, and a line in `text-small text-fg-muted`. It takes all its content as props (`UndoBarProps`):

- `items`: the items of the last step. With items, the line is `Last change: <items joined with ", ">.` and the button is enabled. With no value or an empty list, the line is `No change to undo.` and the button is disabled.
- `disabledReason`: for example `A wish runs.` or `Not connected.` The reason replaces the line and the button is disabled.
- `busy`: the button shows its loading state.
- `line`: the refusal line, `Not undone. <problem>`. It shows below the first line in `text-danger-text`.
- `onUndo`: the press of the button calls it one time. A disabled or busy button calls nothing.

The lines are in one element with `aria-live='polite'`. The section has `tabIndex` -1, so that a caller can move the focus to it. Below 640 pixels the line goes below the button, and a long word breaks. The style guide shows the group `undo-bar` (a step, no step, `A wish runs.`, busy, a refusal line, and five items in a narrow column).

## The problems panel

When the port reads the part `problems`, the page shows the tab `Problems` in the dock, with the tab `Wishes` when the port also reads the part `agent`. The `start` script mounts the part (`problems: true` of `startConstruct`), so each started workbench has it. The first tab is selected at the load, and each panel stays mounted, so the prompt box keeps its text. The selected tab is state of the page. The button `Fold dock` / `Open dock` at the end of the tab line folds the dock to the tab line with the counts. A folded dock hides the panels and keeps them mounted. A selection of a tab (a click, or the arrow keys) opens a folded dock.

- The tab shows the counts after its label, also while it is not selected: `<n> error(s)` in the danger role and `<n> warning(s)` in the warning role, or the neutral role at 0 (`ProblemCounts`). The counts are part of the name of the tab.
- The panel (`ProblemsPanel`) shows the table `Problems` with the columns `Severity`, `Message`, `File`, `Line` (`line:column`), and `Thing`. A value that a problem does not have shows as an empty cell. With no problem, it shows `No problems.` and no table.
- The filter bar is the group `Filters` above the table: the toggle buttons `Errors`, `Warnings`, and `Messages` with their counts (the counts of the full list), the search box `Filter problems`, and the toggle button `Selected entity only`. The text matches the message, the file, and the label of the thing, with no case and with the trimmed text. `Selected entity only` shows the rows of the selected entity of the product (`entityScope` in `src/components/problem-view.ts`); with no such entity it shows `No entity of the product is selected.`
- Each column header is a sort button (`Table` `sort`). A click sorts ascending, the next click on the same header turns the order, and a row with no value is last in both orders. Rows with equal values keep the order of the load. The start sort is `Severity` ascending.
- `Page` keeps the `ProblemView` (`START_VIEW` at the load) and the scope of `selection`, and gives them to the panel as `view`, `onView`, and `scope`. The filters and the sort stay while the page is open, also after a change of the dock tab and after a new list. A reload gives `START_VIEW`. The counts of the tab and of the buttons do not follow the filters.
- With fewer shown rows than problems (a filter or the limit), the line `<shown> of <count> shown.` shows above the table, with the button `Clear filters` while a filter is on. `Clear filters` sets the filters of `START_VIEW`, keeps the sort, and moves the focus to the search box. With problems and no shown row, the panel shows `No problem matches the filters.` (or the text of no entity) with `Clear filters`, and no table.
- The selected row leaves the selection when a filter or the limit hides it.
- `joinProblems` (`src/tools/problem-sources.ts`) takes the rows of each key of the part in code-point order of the keys, then the page lists. `useProblems` reads the part `problems` and the part `tasks`, and gives the joined list with the rows of `workbenchTaskRows` (`src/tools/workbench-task-problems.ts`) as a page list. This place is where a source on the page adds its rows.
- `orderProblems` (`src/components/problem-order.ts`) orders the rows: errors, warnings, then messages; in one severity by the file (no file last), in one file by the line (no line first), then by the message, by code point.
- The panel shows at most 100 rows. With more problems, the line `100 of <count> shown.` shows above the table. The counts count each problem.
- The table is at least 56rem wide. Its region scrolls across below that width and takes the focus, so that the arrow keys scroll it.
- `workbenchTaskRows` gives one error row for each entry of the part `tasks` with the status `failed`, in code-point order of the component IDs: the source `task`, no file, no line, no thing, and the message `The task of the workbench script <script> failed: <error>`. An entry with no script uses `the component <ID>`. An entry with no error ends with `failed.`. A task that a view stopped (`TASK_STOPPED`) gives no row. The row goes away when the next result, a rewind, or a restore changes the entry.
- `runProblemRows` (`src/tools/run-problems.ts`) gives the rows of the run from the parts `update` and `tasks` of the stage link: the fault of a script (`error`, source `run`, the file `<script>.ts`, the line of the fault, the component as the thing), each script that waits (`warning`, source `run`, the file `<script>.script.json`, the component type as the thing), and each failed task of the product (`error`, source `task`, `The task of the script <script> failed: <error>`). A task that a view stopped (`TASK_STOPPED`) and a task with the status `interrupted` give no row. `useRunProblems` reads the parts, and the page adds the rows as a page list. The text of a row holds no absolute path.
- `withRunFailure` adds one `error` row of the source `run` for the run state `Failed` (`failedRunMessage` of the part `constructs`), unless a row already holds the same fault. The row leaves when the entry leaves `Failed`. The reload error of the scripts gives no row of its own: the key `scripts` gives it.
- A row with a place in the product panel goes to its thing (`Page.goTo`, `Reveal` in `src/components/reveal.ts`). `ProductTool` reads each new `reveal.n`: it sets the select Model to `Game`, selects the entity or the asset, and marks the target until the next go-to, a change of the selected entity or asset, a close of the component type panel, or a change of the select Model. The inspector has `data-component=<component ID>` on each component and `data-field=<component ID>:<field ID>` on each field row. The mark has `data-problem-mark` and an outline of 2 pixels in the role of the severity, and the target scrolls into view (`block: 'nearest'`). `AssetList` shows all assets, scrolls to the item (`data-asset=<ID>`), and marks it. A go-to does not select the tab `Game` of the left column.
- An item of the entity list shows the badge `Error` or `Warning` for the highest severity of the rows whose thing has its entity (`problemMarks` in `src/components/problem-place.ts`), after the name and before `Script error`. A row of the severity `message` gives no badge. The badge leaves when its rows leave. The model `Workbench` shows no badge.
- A refusal of the problem list prints the line `wishem: the problems panel refused the problems of <key>: <message>` in the terminal.

The browser test of the empty panel is in `tests/workbench.spec.ts`. The style guide shows the panel in the group `problems`, with the specimen `Problems, rows of the run`: a fault with a line, a failed task, a script that waits, and the run state `Failed`.

The test guide of the panel is in `tests/problems.guide.spec.ts` (steps 1 to 9 of step 3 of the change `1636-problems-panel`: the keyboard, a draft that stays, a `state.json` that is not JSON, a reload, a text in a number field, a field type that does not exist, a warning, a repair, and no folder in the text). It uses the mode `--problems` of `scripts/e2e-server.ts`, with the folders `.e2e-problems-{model,product}-<id>/`. The workbench model is the base model, and the product is a copy of the fixture `tests/fixtures/problems/model` (the types `Health` and `Coin`, and two entities). The route `/__problems-folders` gives the product folder. Each step saves its files with a rename and saves the fixture files again at its end. The server removes its folders when it stops.

## The problems of the product scripts

`startScriptProblems` (`scripts/script-problems.ts`) owns the key `scripts` of the problem list. It starts at the call, before the construct starts, and watches the scripts folder with `watchScripts`.

- It checks the scripts with `checkProductScripts` (a child process) at the call and after each burst of changes of a code file name, also while the product does not run. It runs one check at a time. A change during a check starts one more check after it.
- `first` is the result of the first check. `attach(list, labelOf)` sets the rows of the last result that ended, and of each later result, under `scripts`. A check that passes sets `[]`, so the part has no key `scripts`.
- `close()` ends the watch, aborts the check that runs (`signal`), and waits for its end. No `set` comes after it.
- `onLine` gets each line of a check child, with no prefix. `onWatchError` gets the message of a watch that fails. The option `check` replaces `checkProductScripts`, and `quietMs` is the quiet time of the watch (default 50).
- `scriptProblemRows` gives one row of the source `script` for a failed check. When the message starts with `<name>: ` and `<name>` is a file of the folder, the row has that file and the rest of the message. When the file is `<s>.script.json`, or `<s>.ts` with a sidecar, the row has the thing `{ kind: 'script', script: '<s>' }`. Its label is `Script <s>`, with ` · <label>` of the component type (the short ID when the type has no label). A helper file and each other message give no thing.
- `relativeText` removes each `?load=` query and each `file://` prefix. A path in the folder shows relative to it, a path in the parent folder shows with `../`, and each other absolute path shows as its last name. The terminal lines keep the absolute paths.

The tests are `src/script-problems.test.ts` (the functions) and `src/script-problems.watch.test.ts` (the source with a real folder, a held check, and the real check).

## The component type panel

The panel of one component type shows in the place of the product panel. In the inspector, the button with the label of a component type opens it (`onOpenType` of `EntityInspector`). `Page` holds the open type. `ProductTool` stays mounted and hidden while the panel shows, so its selection stays. `ComponentTypeTool` in `src/tools/` reads the definitions and the parts and gives them to `ComponentTypePanel` of the catalog. The button `Back to the product panel` closes it, and the focus goes to the button of the type in the inspector.

- The row `Fields` shows each field as `<label> · <type>` with `Rename` and `Remove`, then `Add field` (`FieldEditor` in `src/components/`). `ComponentTypePanel` takes the props of `TypeEditProps`: `fields` (with IDs), `assetTypes`, and `edit`. With no `edit` (no input port), each edit control is disabled. `ComponentTypeTool` builds `edit` from `storeInputs` of `product` or `store` by the target: `rename` (`set-component-type-label`), `remove` (`remove-component-type`, then `onBack` on success only), `labelError`, `uses`, `addField` (a new ID `fld_<UUID>`, from `fieldFromDraft`), `renameField` (`set-field-label`), and `removeField`. A refused outcome shows as `outcomeText` in the form or the check that sent it, which stays open. One send runs at a time: the button of the send shows the loading state and each other edit control is disabled.
  - `Rename` and `Remove component type` show below the heading (`TypeHeader` in `src/components/`). `Rename` replaces the heading with the form `Label`, `Save`, and `Cancel`. The page trims the label and refuses an empty label and the label of another type (`typeLabelError`). An equal label closes the form with no input. `Remove component type` counts the owners (`useCount`). One or more: a danger callout with the counts and no input. None: a warning check with `Cancel` and `Remove`, which names the script path when the type has a script. A second press of the button closes a callout or a check.
  - `Add field` opens a form with `Label` (focus), `Type`, and, by the type, `Accepted media types` (`bytes`, default `image/*`) or `Asset type` (`asset` and `asset-list`). Enter sends, Escape cancels. The page checks the label first (`fieldLabelError`) and sends no input for an error.
  - `Remove` of a field with no value sends at once. Else a warning check shows the counts of `valueCount`. After a removal, the focus goes to `Rename` of the next row, else to `Add field`.
  - The style guide drives the states of the form with `Drive` (`src/style-guide/Drive.tsx`): it presses the real controls of the specimen one after the other.
- The rows: `Fields`, `Script`, `Views`, and `Used by`. The status of the script comes from `scriptStatus` (`src/components/script-status.ts`): `none`, `error`, `from-wish`, or `hand-written`. The status follows the parts with no reload.
- The tab `Wish` has the prompt box `Stored wish` with the stored wish of the sidecar. Enter or `Make a wish` sends one `agent/wish` with the place `{ "kind": "component-type", "target", "componentType" }`. A change of the text sends nothing. After a wish, and after a change of the stored wish, the box shows the stored wish.
- The tab `Code` shows the code files of the type. The script and each view of a product type (with its sidecar in the code part) show in `CodeEditor`; each other file shows as read-only text. The tabs are `Tabs` of the catalog. Left, Right, Home, and End move between them.
  - `ComponentTypeTool` gives `files` from `codeFiles` (script, sidecar of the script, then each view and its sidecar). With two or more files, the select `File` (`file`, `onFile`) selects the file; the first file shows at the open. The code region has one line for each line of the text, with the line number in a column that is `aria-hidden` and `select-none`. A final newline starts no line. With no file, the tab shows `This type has no script and no view.` and, for a product type, `Select New script or New view to make one, or make a wish in the tab Wish.` above the controls of new code.
  - A go-to of a code place (`reveal`) selects the tab `Code` and the file, and the heading does not take the focus. A line of the file is a `mark` element with `bg-surface` and `border-s-2` in the role of the severity (`markedLine`), scrolled into view with `block: 'center'`, with the text `Line <n>: <message>` below the code. A line after the end gives no mark and `Line <n> is not in the file now.` A new text keeps the mark at the same line number. `markedLine.scroll: false` stops the scroll, for the style guide. The mark shows only in the file of the go-to.
  - The tab `Code` shows the badge `Error` or `Warning` (`codeMark`) for the highest severity of the problems of the type (`problemMarks`).
  - The editor of the tab `Code`: `isEditable(target, path, code)` (`src/tools/code-drafts.ts`) is true for `scripts/<name>.ts` and `views/<name>.tsx` of the target `product` with the sidecar in the code part. `ComponentTypeTool` keeps one `CodeDraft` (`base`, `state`, `problems`, `more`, `note`) for each file that the person opened, in a ref, so a change of `File` or of the tab keeps the text and the undo, and the close of the panel drops them. `ComponentTypePanel` gets them in the prop `codeEdit` (`CodeEditProps`: `draft`, `dirty`, `saving`, `status`, `outside`, `onChange`, `onSave`, `onKeep`, `onLoad`). With no `draft` for the shown file, the file shows read-only with no `Save`.
  - A file with text that is not saved shows the badge `Not saved` beside its path, and ` (not saved)` after its name in `File`. `Save` and Ctrl+S (Cmd+S) call `saveCode` (`src/tools/save-code.ts`) with `{ target, path, code, base }`; `Save` is disabled while the save runs. A `keydown` handler of the tab always calls `preventDefault` for Ctrl+S or Cmd+S, so the focus on `File` or `Save` never opens the save dialog of the browser. The status line (`role="status"`) is `Saved.`, `Saved. The check found <n> problems.`, `Saved. The check did not run: <reason>`, or `Not saved. <reason>` (the text stays). The list `Problems of the last save` and the marks of the editor stay until the next save or a load of the file.
  - A new text of the code part for a path with a draft: a clean draft shows it (a new state, the undo starts again). A dirty draft keeps its text and shows `<path> changed outside the editor.` with `Keep my text` (the new text becomes the `base` of the next save) and `Load the file` (the new text shows and `Not saved` leaves). The outcome `changed` of a save shows the same message. A save that is `saved` or `unchanged` sets `base` to the saved text, so the echo of the part shows no message. `markedLine` of a go-to reaches the editor.
  - New script and New view: `ComponentTypePanel` takes `newCode` (`NewCodeProps`) for a product type. The buttons (`Button`, `maker`, one row that wraps) are above the select `File`: `New script` when the code part has no script sidecar for the type, and `New view` when it has no view sidecar. `codeName` and `nameInUse` (`src/tools/new-code.ts`) make the name from the label (`Health bar` gives `HealthBar`) and find a file with that name in the folder. A free name sends `newCode` at once (`{ kind, componentType, name }`); both buttons are disabled and the pressed button shows `Making…` while the call runs. A name in use, a label with no name, and the outcome `name-used` open the question: the field `Name` (focus), an error line, `Create`, and `Cancel`. Enter in `Name` presses `Create`. `Cancel` and Escape close the question and move the focus to the button of its kind. The status line (`data-new-status`, `role="status"`) is `Made <path>.`, `Made <path>. The check found <n> problems.`, `Made <path>. The check did not run: <reason>`, or `Not made. <reason>`. After `made`, `File` shows the new file and `CodeEditor` takes the focus when the code part holds it (`CodeEditProps.focusKey`).
  - The page server reloads the page after a new, removed, or changed view file or view sidecar. While the tab `Code` is open, `ComponentTypeTool` keeps `{ target, type, file?, status?, pending? }` in the session storage key `wishem.codeTab` (`src/tools/code-tab.ts`). `New view` writes `pending` and `file` before the call. `Page` opens the panel of the key at its first render, and `ComponentTypeTool` starts on the tab `Code` with `file` and `status`. A `pending` view that the code part holds gives `Made <path>.` and the focus in the editor. The panel removes the key when it closes or when the tab `Wish` shows. A file with text that is not saved stops `New view`: the status line is `Not made. Save each file first: a new view reloads the page.`
  - Add to the prop map: `missingProps` (`src/tools/new-code.ts`) gives the sidecar and the fields with no prop for the shown code file or sidecar of a script or a view of a product type (a missing `props` counts as `{}`; a sidecar that is not correct, or a sidecar of another type, gives nothing). `ComponentTypePanel` shows an `info` `Callout` (`data-new-props`) below the status line with `The prop map of <sidecar> has no prop for <labels>.` (`NewCodeProps.missing`, labels in the order of the fields) and the button `Add to the prop map` (`maker`; busy and disabled while `adding`; `onAdd`). One press sends `addProps({ path, fields })` once. The status line is `Added to the prop map: <names>.` or `Not added. <reason>`; `unchanged` shows no error. The callout goes when the code part holds the new map. For a sidecar in `views/`, `ComponentTypeTool` writes `pending: { kind: 'props', path, fields }` before the call; after a reload, a map that holds a prop for each field gives `Added to the prop map: <names>.`. A file with text that is not saved stops the press for a sidecar in `views/`: `Not added. Save each file first: a change of a view sidecar reloads the page.` A sidecar in `scripts/` is not stopped.
  - At each new code part, the tool drops the draft of each path that the part does not hold, so an undo or a rewind of a new file leaves no `Not saved`, no entry in `File`, and no message of a change outside the editor.
- Each text of the panel shows as plain text.

The test guide of a list of assets is in `tests/asset-list.guide.spec.ts` and `tests/asset-list.limit.guide.spec.ts` (steps 5 to 7 of the change `1354-image-list-limit`: a long list, `Remove` of the first shown item, `Show all 19`, and a rewind). The test guide of the long list of the assets section is in `tests/assets-section.limit.guide.spec.ts`. The three files use the mode `--asset-list` with the folders `.e2e-asset-list-{model,product}-<id>/`. The mode `--asset-list` is the base workbench model with the fixture `tests/fixtures/asset-list/model` (the types `Image` and `Generator`, one `Generator` entity whose `outputs` holds two assets, and three image assets with their asset files) and a copy of the sample product. The server removes its two folders when it stops.

The test guide of a list of images is in `src/start.image-list.guide.test.ts` (steps 1 to 6, with a real `startWorkbench`, the tool server, and a link client, on Node.js 24 and 26) and in `tests/image-list.guide.spec.ts` (steps 7 to 9) and `tests/image-list.limit.guide.spec.ts` (steps 1 to 4 of the change `1354-image-list-limit`: a long list, the keyboard, a rewind, and a page 320 pixels wide), mode `--image-list`, with the folders `.e2e-image-list-{model,product}-<id>/`). The mode `--image-list` is the base workbench model with the fixture `tests/fixtures/image-list/model` (the types `Image`, `Still`, and `Step`, the entities `still`, `snap`, and `select`, and two image assets with their asset files) and a copy of the sample product. The fixture `tests/fixtures/image-list/scripts` has the script `Step` with the handler `push`. The server removes its two folders when it stops.

The test guide of the controls of the panel is in `tests/type-edit.guide.spec.ts` (Step 2 of the change `1649-edit-component-types`, the project `type-edit`, mode `--type-edit`, with the folders `.e2e-type-edit-{model,product,scripts,views}-<id>/`). The mode `--type-edit` is the mode `--wish-box`, with its own folders. The ten tests run in serial mode on one page: make a type, add fields, send two entities through the link, remove a field, rename and remove a type, a script that waits for a removed field, a type that is made and removed while the product runs, and a label that exists. The server removes its four folders when it stops.

The test guide of the panel is in `tests/type-panel.guide.spec.ts` (mode `--type-panel`, with the folders `.e2e-type-panel-{model,product,scripts,views}-<id>/`) and `src/start.type-panel.guide.test.ts` (the Claude adapter with the fake command). The mode `--type-panel` is the mode `--wish-box` with the fixtures of `tests/fixtures/type-panel/`: the scripts of the adapter, and one more entity with a `Sprite` component and no value. The server removes its four folders when it stops.

## The layout of the page

From top to bottom, the page has the app bar line, the callout of a fault, the bar `Changes`, the main area, and the dock. The main area holds the left column and the run area.

### The app bar line and the tabs

`workbenchTabs` (`src/workbench-tabs.ts`) splits the top-level entities that the renderer draws (`drawnEntities`) of the workbench model:

- An entity with a drawn component of a built-in type (today `AppBar`) draws in the app bar line, across the full width. A project view of that type keeps the entity in the line. The line is at most 30 percent of the window height, scrolls by itself, and contains each fixed element of its views. With no such entity, the line takes no room.
- Each other entity is a tool with one tab. The label of the tab is the value of the field `Name`, else the label of the component type of its first drawn component. The tab panel draws only that entity, with the entities that it holds. The panel is the containing block of the `fixed` and `absolute` elements of its views.

The left column is the tab list `Workbench` (`Tabs` of the toolkit with `fill` and `more`): `Game` (the product panel and the component type panel), one tab for each tool in the order of the entities, `Packages`, and `Settings`. Each panel stays mounted, so a change of tab keeps the selection, the open component type panel, and each typed value. A view that fails shows its error in the panel of its tab. When the tabs do not fit, the menu `More` holds tool tabs. `Game`, `Packages`, `Settings`, and the selected tab stay in the tab list.

From 1200 pixels of width, the tab list stays at the top of the column, and the panel of the selected tab scrolls by itself. Below 1200 pixels, the panel takes its own height and the main area scrolls.

The page shows the stored tab while that tab exists, else `Game`. It keeps a stored tab that did not show in this load of the page. A selected tool tab that goes away gives `Game`.

A new tool selects its tab. The key `wishem.workbench.tools` of the `sessionStorage` holds a JSON array of entity IDs: each entity of the first model that the browser tab read, and each later tool. `src/seen-tools.ts` reads and writes it (`nextSeenTools`). A tool whose ID is not in the list is new, and the page selects the last new tool and stores it as the tab. An ID that leaves the model leaves the list, so a tool that comes back is new.

### The stored layout

The page keeps its layout in one record of the `localStorage` of the browser. The key is `wishem.workbench.layout`. The record is for the address of the workbench (its origin), so two projects at one address share it. `src/layout-store.ts` reads and writes it. `usePageLayout()` in `src/use-page-layout.ts` reads it one time at the first draw and writes the full record after each change that alters its JSON text.

| Field         | Type             | Default                                     |
| ------------- | ---------------- | ------------------------------------------- |
| `version`     | `1`              | `1`                                         |
| `dockHeight`  | number of pixels | not set: the dock keeps `--dock-max-height` |
| `dockFolded`  | boolean          | `false`                                     |
| `panelWidth`  | number of pixels | not set: the run area is 672 pixels wide    |
| `largerStage` | boolean          | `false`                                     |
| `tab`         | text             | not set: the tab `Game` shows               |

- `readLayout` never throws. A storage that is not there, a `getItem` that throws, text that is not JSON, a record that is not an object, or a `version` other than 1 gives `DEFAULT_LAYOUT`. A field of the wrong type gives the default of that field. A size is correct when it is a finite number above 0. A `tab` is correct when it is a text that is not empty: `game`, `packages`, `settings`, or an entity ID.
- `writeLayout` never throws. When `setItem` throws, the layout stays in memory and the page shows no error.
- The page clamps a stored size when it uses it, not when it reads it. The record keeps the stored value, so a larger window gives the value again.
- The dock height is in the range 256 pixels to `floor(0.7 × window height)` (`clampDockHeight`). The width of the left column is in the range 320 pixels to the width of the main area less 360 pixels (`clampPanelWidth`). When the range is empty, the least value wins.
- The dock: `Fold dock` writes `dockFolded`. The handle `Dock height` (`Splitter`, horizontal) is above an open dock and is not drawn for a folded dock. ArrowUp and a drag up make the dock higher, ArrowDown and a drag down make it lower (16 pixels a step, 64 with Shift), and a double click or Enter removes `dockHeight`. With no `dockHeight`, the value of the handle is the measured height of the dock (`ResizeObserver`). The page reads the window height on each `resize` event, so a set height stays in the range of the window.
- The left column (the tab list `Workbench` and its panel): from 1200 pixels of width, the handle `Panel width` (`Splitter`, vertical) is between the left column and the run area, and its value is the width of the left column. ArrowLeft and a drag to the left make the column narrower, ArrowRight and a drag to the right make it wider (16 pixels a step, 64 with Shift), Home gives 320 pixels, End gives the width of the main area less 360 pixels, and a double click or Enter removes `panelWidth`. With no `panelWidth`, the run area is 672 pixels wide and the value of the handle is the width of the main area less 672 less 8 (the handle). With a `panelWidth`, the run area takes the rest of the width. The page measures the main area with a `ResizeObserver` and the `resize` event of the window.
- `Larger stage` (`LargerStageButton`): from 1200 pixels of width, the run area starts with this toggle button (`aria-pressed`). While it is pressed, the left column has `hidden` (it stays mounted, so the selected tab, the selection, and an open component type panel stay), the handle `Panel width` is not drawn, and the run area takes the full width. `largerStage` in the record keeps the state.
- Below 1200 pixels the page has one column, with no handle `Panel width` and no `Larger stage`. It ignores a stored `panelWidth` and `largerStage`.
- A change with the value `undefined` for `dockHeight` or `panelWidth` removes the field from the layout and the record.

## The panel Packages

The panel `Packages` is the panel of the tab `Packages`. It shows when the page reads a part `packages`. `PackagesTool` in `src/tools/` reads the parts `packages`, `code`, and `product-code`, and gives them to `PackagesPanel` of the catalog. It keeps the page state: the form, the problem of each field, the send in flight, the outcome line, the open remove check, and the remove in flight. It sends `packages/add`, `packages/remove`, and `packages/install` with `sendInput`. The scripts of a check are the paths `scripts/<file>` of the part `code` (workbench) or `product-code` (product) for which `packageImports` of `@thrashplay/wishem-scripts` gives the name of the package. The check closes when its row goes away.

The test guide of the panel is in `tests/packages.guide.spec.ts` (mode `--packages`, with the folders `.e2e-packages-{model,product,scripts,views,project}-<id>/`). The mode `--packages` runs a fake install: it links the packages that the two `package.json` files list, writes `pnpm-lock.yaml`, and fails for the name `missing`. The path `/__packages-hold` makes each next install wait, `/__packages-release` ends the wait, and `/__packages-info` answers the folders and the `force` flag of each install. The server removes its five folders when it stops.

The test guide of the package tools of the agent is in `tests/agent-packages.guide.spec.ts` (mode `--agent-packages`, with the folders `.e2e-agent-packages-{model,product,views,project}-<id>/`). The mode has the fake install and the routes of `--packages`. The product scripts are in `product/scripts/` of the project folder, so that the code check finds the installed packages. The agent is `createWishBoxAdapter` with the scripts of `tests/fixtures/agent-packages/scripts.json`. The project `view` is a fake registry: `typed` (20.0 kB), `with-script` (an install script), and `noise` give version 1.0.0, and each other name gives a failed view. The fake install writes `index.js` and `index.d.ts` for each package. The server removes its four folders when it stops.

## The panel Settings and the row Secrets

The panel `Settings` is the panel of the tab `Settings`. `SettingsTool` in `src/tools/` reads `useSecrets()` and draws `SettingsPanel` with `SecretList`, `SecretKeyForm`, and `RemoveSecretCheck`. `useSecrets()` is one store of the page: `{ status, file, names, error }` with the status `loading`, `ready`, or `error`. It reads `GET /@wishem/secrets` at the first use, on the `focus` event of the window, and after each `PUT` and `DELETE`. `save(name, value)` and `remove(name)` give `{ ok: true }` or `{ ok: false, error }`. It keeps no value after a request, and no element or attribute of the page holds a value after a save.

`ComponentTypeTool` gives `ComponentTypePanel` the declared names (`scriptStatus` calls `parseSecretNames`), the stored names, and `onSaveKey`. The row `Secrets` shows the badge `Stored` or `Needs a key` for each declared name, and a form for each missing name. While the store loads or gives an error, it shows no badge and no form. The header shows `Needs a key` when a declared name is missing.

Each password field has `type="password"`, `autocomplete="new-password"`, `spellcheck="false"`, and `autocapitalize="off"`. The page sends the text as typed, with no trim.

The e2e mode `--secrets` has the fixture `tests/fixtures/secrets/workbench` and the sample product. The mode `--tasks` keeps its secret store file in the folder of its project. Each other e2e mode has its own secret store file in `.e2e-<mode>-secrets-<id>/`.

The e2e mode `--project-views` starts the workbench with a project views folder and no scripts. The model is a copy of `tests/fixtures/project-views/model` in `.e2e-project-views-model/`, and the project views are a copy of `tests/fixtures/project-views/views` in `.e2e-project-views-views/`. The server removes both folders and makes them again at each start. `.e2e-project-views-wb-views/` stays empty. The folder `tests/fixtures/project-views/extra/` holds the files that a test copies into the views folder (`Lamp` and `AppBar`), and `tests/fixtures/project-views/calls/check-note.json` holds the calls of `call-tools.ts` for the check of a view. `tests/project-views-link.ts` is a client of the link with `mark()` and `rewind(seq)`. It also has a command line: `node tests/project-views-link.ts <link> mark` prints the sequence number, and `... rewind <seq>` rewinds.

The e2e mode `--tasks` starts the workbench and the product of a project. The option `--tasks-root <folder>` gives the folder of the project. With no option, the server uses a new folder `.e2e-tasks-<id>/` and removes it when it stops. `playwright.config.ts` starts no server of this mode.

The option `--tasks-fixture <name>` selects the fixture of the project:

- `tasks-status` (default): the fixture `tests/fixtures/tasks-status`.
- `tasks-milestone`: the workbench of the fixture `tests/fixtures/tasks-milestone` and the product of `tasks-status`. The workbench has a component `Generator` and a component `Trim`. `Generator` needs the secret `fake-image`. The field `target` of `Generator` refers to `Trim`.

A different name, or the option with no `--tasks`, prints one line and exits with code 2.

The server copies the fixture only when the folder has no `workbench/model/state.json`. The copy overwrites no file. A start with the same folder keeps its state. The secret store of the mode is `store/secrets.json` of the folder. A restart with the same folder keeps the secrets. The server does not remove the folder of `--tasks-root`.

## Rewind and replay a task result

The script `scripts/link-rewind.ts` rewinds a workbench to the input before the task mark of a component, and then replays it, through the link:

```sh
node nodejs/wishem/workbench-app/scripts/link-rewind.ts --component <id> --url <link>
```

`<link>` is the URL of the line `wishem: link at`. The default is `ws://127.0.0.1:4747/link`. For each of the two rewinds, the script prints the target and the number of its input, the fields of the component by field ID, and its task:

```text
rewound to 2 (input 8)
fields: {"fld_…":"a slime, blue","fld_…":1}
task: {"status":"idle","error":null,"outOfDate":true}
replayed to 7 (input 9)
fields: {"fld_…":"a slime, blue","fld_…":2}
task: {"status":"idle","error":null,"outOfDate":false}
```

A rewind runs no task, so no request goes to a service.

| Exit code | Meaning                                                     | Line                                                         |
| --------- | ----------------------------------------------------------- | ------------------------------------------------------------ |
| 0         | The workbench accepted both rewinds.                        | the six lines above                                          |
| 1         | The link does not open.                                     | `link-rewind: cannot open the link <url>: <message>`         |
| 1         | The component has no task entry. The script sends no input. | `link-rewind: the component <id> has no task entry`          |
| 1         | The workbench refused a rewind.                             | `link-rewind: the rewind was refused: <reason> <problems>`   |
| 1         | The open or a rewind has no answer in 10 seconds.           | `link-rewind: no answer in 10 s`                             |
| 1         | The link closes before a rewind has its answer.             | `link-rewind: The link is closed.`                           |
| 2         | The options are not correct.                                | `Usage: node link-rewind.ts --component <id> [--url <link>]` |

When the second rewind fails, the workbench stays at the rewound state.

The automated test `src/start.tasks-milestone.guide.test.ts` runs the steps of the test guide of the change `1268-task-cycle-views` on the fixture `tasks-milestone`, with real processes and the script.

## Test the tasks by hand

The fixture `tests/fixtures/tasks/` has a workbench script `Generator` and a product script `Shot`. Each script has a task `generate` that posts a request to the fake image service and puts the PNG of the answer. `Generator` also has a task `start`. Each of the two components has a view with a button `generate`, a button `stop`, and an image of the field `image`. The field `image` starts with the hash `H1`. The first task writes the hash `H2`, the hash of the PNG of the service.

The automated test `src/start.tasks.guide.test.ts` does steps 1 to 9 through the link. It sends the inputs `update/send` and `tasks/stop` in place of the clicks. In steps 4 to 7, a person clicks the buttons that the page draws for the views of the project (`--views` and `--product-views`).

Run each command from the root of the repository. Use Node.js 26. Copy the fixture first, because the workbench writes in the model folders: `cp -r nodejs/wishem/workbench-app/tests/fixtures/tasks /tmp/tasks-guide`. In the steps below, `<F>` is `/tmp/tasks-guide`, and `<C>` is the ID of the component.

1. Run `WISHEM_FAKE_IMAGE_KEY=test-key pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --log /tmp/fake.log`. The terminal shows `fake-image-service: listening at http://127.0.0.1:<port>`. The URL of the service is `http://127.0.0.1:<port>/v2/create-image-pixen`.
2. Run `node -e "const s=require('net').createServer(()=>{}).listen(0,'127.0.0.1',()=>console.log(s.address().port))"`. The terminal shows the port of a service that never answers.
3. Run `node nodejs/wishem/workbench-app/scripts/start.ts --model <F>/workbench/model --scripts <F>/workbench/scripts --views <F>/workbench/views --product <F>/product/model --product-scripts <F>/product/scripts --product-views <F>/product/views`. The terminal shows `wishem: the task start of <C> started` and `wishem: the task start of <C> ended` one time each. The terminal shows no `ExperimentalWarning` line. Open the page. Set the field `service` of `Generator` to the URL of step 1.
4. Click the button `generate` of `Generator`. The terminal shows `wishem: the task generate of <C> started` and `wishem: the task generate of <C> ended`. The file `/tmp/fake.log` has one line with the status 200. The view shows the PNG. The file `<F>/workbench/model/.wishem/blobs/<H2>` exists.
5. Click `generate` two times fast. The terminal shows one `started` line and one `ended` line. The file `/tmp/fake.log` has one new line. The hub refuses the second click with `The task of the component <C> is working.`
6. Set `service` to the URL of step 2 (`http://127.0.0.1:<port>/`). Click `generate`, and then click `stop`. The part `tasks` shows `failed` with the error `The task was stopped.` The field `image` keeps its hash.
7. Set `service` to the URL of step 1 with the path `/missing`. Click `generate`. The terminal shows `wishem: the task generate of <C> failed: The service answered 404.` The field `fault` of the part `update` is `null`. An edit of a field of `Generator` applies.
8. Start the product construct `play` in the stage. Set the field `service` of `Shot` to the URL of step 1. Click the button `generate` of `Shot`. The stage shows the PNG. The file `<F>/product/model/.wishem/blobs/<H2>` exists.
9. Run `node -e "const h=require('http');h.createServer((q,s)=>{const b=[];q.on('data',c=>b.push(c)).on('end',()=>setTimeout(()=>{h.request({host:'127.0.0.1',port:process.argv[1],path:q.url,method:q.method,headers:q.headers},a=>{s.writeHead(a.statusCode,a.headers);a.pipe(s)}).end(Buffer.concat(b))},10000))}).listen(0,'127.0.0.1',function(){console.log(this.address().port)})" <port>` with the port of step 1. The terminal shows the port of a proxy that sends each request to the fake service after 10 seconds. Press `Pause` in the stage. Set the field `service` of `Shot` to `http://127.0.0.1:<proxy port>/v2/create-image-pixen`. Click the button `generate` of `Shot`. Press `Step` before 10 seconds pass. After the answer, press `Step back`. The entry of `Shot` is `interrupted`. The field `image` of `Shot` is `H2` (the image of step 8). The file `/tmp/fake.log` has no line after the line of this request.

Stop the processes of steps 1 and 3 with Ctrl+C when you finish.

## Test the task tools

The fixture `tests/fixtures/task-tools/` has an empty workbench model `wb/` and three calls files for the tool server: `write-1.json`, `write-2.json`, and `rewrite.json`. The calls add the component types `Fetcher` and `Keyed`, check and write a task script, and write a script that declares the secret `fake-image`.

The automated test `src/start.task-tools.guide.test.ts` does steps 1 to 6 of the test guide of the task tools. It starts the fake image service with the key `fake-key-5f2c` on a free port, and it starts the workbench with real script processes. The test sends the calls through a client of the tool server. It checks the result of each call, and checks that the task of `Fetcher` fails with `The service answered 401.` because the task sends no key. It also checks the sidecar of `Keyed` after a hand edit and after a write with `sidecar.secrets` set to `[]`. It checks the sidecar and the route `/@wishem/secrets`. It does not open the page, so the panel `Needs a key` has its own tests (`ComponentTypePanel`). At the end, it checks that no file of the workbench holds the key. The owner step, with the real model, is manual.

Run the test on Node.js 24 and on Node.js 26:

```sh
pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.task-tools.guide.test.ts
```

## Test the script network

The fixture `tests/fixtures/script-network/` has an empty workbench model `wb/` and two calls files for the tool server: `write-1.json` and `write-2.json`. The calls add the component type `Fetcher`, check three scripts that use a global `fetch`, and write a task that uses the `fetch` of its context. The placeholder `<SERVICE>` is the URL of the image path of the fake image service. The placeholder `<FETCHER>` is the ID of `Fetcher`.

The automated test `src/start.script-network.guide.test.ts` does steps 1 to 4 of the test guide of the script network. It starts the fake image service with the key `fake-key-5f2c` on a free port, and it starts the workbench two times with real script processes. It checks that the check refuses each global `fetch`, and that no check and no write sends a request. It adds an entity of `Fetcher`, and checks that the service gets one request and that the task fails with `The service answered 401.`. At the end, it checks that no file of the workbench holds the key.

```sh
pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.script-network.guide.test.ts
```

## Test the wish of a picture maker

The fixture `tests/fixtures/task-wish/` has an empty workbench model `wb/` and the file `wishes.json` with the calls of the wish `make a picture maker`. The calls add the component type `Picture`, write its script and its view, and add one entity. The placeholder `<SERVICE>` is the URL of the fake image service.

The script of the calls is the `ts` example of the topic `tasks` of the agent guide. The test `src/task-wish.fixture.test.ts` checks that the two texts are equal.

The automated test `src/start.task-wish.guide.test.ts` does steps 3 to 7 of the test guide of the change `1358-tasks-guide`. It starts the fake image service with the key `fake-key-5f2c` on a free port, and it sends the calls to the tool server of the workbench. It checks that `generate` fails with no key and sends no request. It sets the key with the route `/@wishem/secrets/pixellab`, and checks the picture and one request. A change of `description` makes the picture out of date. At the end, it checks that no file of the project folders and no terminal line holds the key.

```sh
pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/task-wish.fixture.test.ts src/start.task-wish.guide.test.ts
```

To do the wish in the page, start an image service, then start the server `--task-wish` with its URL:

```sh
pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/e2e-server.ts --task-wish --service <URL>
```

The server takes the port of `--port` (default: the system selects a port) and prints `wishem: workbench at <page URL>`. The option `--service` is necessary. The server puts that URL in place of `<SERVICE>` in the calls. The agent is the scripted adapter with `wishes.json`, and no real model runs. The workbench model is a copy of `wb/`, the scripts and the views folders are empty, and the product is a copy of the model of the sample product. These folders are `.e2e-task-wish-{model,product,scripts,views}-<id>/`. The server has its own secret store, and `/__wish-requests` answers the four folders. It removes the folders when it stops.

## Test the new assets of a task

The fixture `tests/fixtures/task-assets/` has a workbench model with a `Generator`, the script `Generator`, and its view with the buttons `generate` and `broken`. The task `generate` asks the fake image service for an image. It adds a candidate asset to the workbench, adds one asset to the product at the first run, and writes the image to that asset. The task `broken` returns a product asset with a type that the product does not define, so no write of its result applies. The product is a copy of the model of the sample product. The field `service` of the fixture is the fake image service on port 5383.

The automated test `src/start.task-assets.guide.test.ts` does steps 3 to 8 of the test guide of the change `1557-task-adds-assets`, with real processes, the fake image service on a free port, and the product construct `play`. It sends link inputs in place of the clicks and of `link-rewind.ts`. It also replays the record in a new hub.

```sh
pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.task-assets.guide.test.ts
```

## Test a chain of image filters

The fixture `tests/fixtures/image-filters/` is a project with a workbench that has the components `Source`, `Snap`, `Fill`, `Best`, and `Sprite`. The task `generate` of `Source` asks the fake image service for `count` images, adds them to its list `images`, and pushes the list to `Snap`. `Source` declares the secret `fake-image`, and its view has the button `Generate`.

The fixture has the sidecars and the generated types of `Snap`, `Fill`, and `Best`, but not their code. Their code is in the files `Snap.ts.txt`, `Fill.ts.txt`, and `Best.ts.txt` of the fixture. To use the fixture by hand, do these steps on a copy:

1. Copy the three files to `workbench/scripts/Snap.ts`, `Fill.ts`, and `Best.ts`.
2. Run `pnpm install --dir <copy>` to install `fast-png`.

The automated test `src/start.image-filters.guide.test.ts` does steps 3 to 9 of the test guide of the change `975-each-image-cache`, with real processes and the fake image service. It writes the three files and a copy of `fast-png` into a copy of the fixture. It sends link inputs in place of the page actions, and it writes the key to the secret store file.

```sh
pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.image-filters.guide.test.ts
```

## Test the generator example

The fixture `tests/fixtures/generators/` has an empty workbench model `wb/` and an empty product model `product/`. The 11 calls of the file `calls.json` build the example generator and its select step `Latest` in them. The file holds the address `http://127.0.0.1:5383/v2/create-image-pixen` of the fake image service. The file `view.tsx.txt` is the view of the generator. One `generate` of the generator makes a batch of images (`batch`) and pushes a list into `Latest` (`list`: `this batch` or `all`). `Latest` pushes the last image with no note `dropped` into one asset of the product, with the `prompt` of the image of its candidate. For an item with no candidate, it pushes the image and clears the `prompt`. For a candidate that has other bytes, it pushes only the image and clears nothing.

The automated test `src/start.generators.guide.test.ts` does steps 2 to 13 of the test guide of the change `1615-select-pushes-shared-image-fields`. It uses real processes and the fake image service. The service uses a free port and the mode `sequence`. The test puts the address of its fake image service into the calls and sends the 11 calls to the tool server, and checks that the tool server refuses `writeScript` with no `wish`. It sends link inputs in place of the clicks, of the dropped items, and of `link-rewind.ts`. It checks these items:

- the generations with each list setting
- out of date, and a batch size that is not valid
- the dropped items, an item with no candidate (the clear of the `prompt`), and a candidate with other bytes (no clear)
- the `prompt` of the product image after each push
- a rewind, and a replay of the record in a new hub
- a stop and a start of the workbench
- that no file of the project folders and no terminal line holds the key

```sh
pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.generators.guide.test.ts
```

## Start the style guide

```
pnpm --filter @thrashplay/wishem-workbench-app style-guide
```

The command starts the Vite development server and opens `/style-guide.html`.

The query parameter `only` draws a part of the style guide. Its value is a list of IDs, separated by commas. An ID is a section (`principles`, `tokens`, `typography`, `components`) or a group of specimens (`components-forms`), with or without a theme (`-light`, `-dark`). For example, `/style-guide.html?only=tokens,components-forms-dark` draws the section Tokens in each theme and the group `forms` in dark mode. With no parameter, the page draws each section.

## Build

```
pnpm build --filter @thrashplay/wishem-workbench-app
```

The build writes the workbench page to `dist/`. The style guide is not in this build.

## Run the screenshot tests

```
pnpm --filter @thrashplay/wishem-workbench-app test:ui
```

The tests need Docker. They run in the Playwright image `mcr.microsoft.com/playwright:v<version>-noble`, where `<version>` is the installed version of `@playwright/test`. The command does these steps:

1. It makes the test build (`vite build --mode style-guide`) in `dist-style-guide/`. When the whole worktree is clean and `dist-style-guide/.wishem-build-key` holds the tree of `HEAD`, it makes no build and prints `browser-server: reused the style-guide build <key>`. After a build that passed on a clean worktree, it writes the key. A build of a worktree with changes writes no key. Delete `dist-style-guide/` to force a new build, for example after a change of an ignored file.
2. It starts the image on the Docker host and copies the test build into the container.
3. It runs `playwright test` and connects to the browser in the container.
4. It removes the container, also when the script gets SIGINT, SIGTERM, or SIGHUP.

A run with no `CI` variable compares no screenshot with a baseline and skips each test whose title ends with `: screenshot`. Each other test runs. The pull request checks set `CI` and compare each screenshot.

The pull request checks and the checks of a push to `main` run only the spec files that the change adds or edits (`nodejs/wishem/docs/flow-scripts/ui-run.mjs`). The jobs `ui-part` run them, at most 7 spec files in each part. The job `ui-tests` passes when each part passed, or when no spec is selected. The workflow `UI sweep` runs the full suite of `main` every 2 hours in four parts: the project `style-guide`, the parts `workbench-a` and `workbench-b` (each other project of this package, each project in one part), and the `test:ui` of each other package. A test in `nodejs/wishem/docs/flow-scripts/ci-workflow.test.mjs` fails when a project of `playwright.config.ts` is in no part or in two parts. In each run with `CI`, a run of `playwright test` stops after 20 minutes (`globalTimeout`). A part that fails or is cancelled uploads its report.

The environment variable `WISHEM_BROWSER_HOST` replaces the host name of the browser server. By default, the host is the host of `DOCKER_HOST`. When `DOCKER_HOST` is not set, it is the host of the active Docker context. When the endpoint is not `ssh://` or `tcp://`, it is `127.0.0.1`.

When the host is a loopback name (`localhost`, `127.x.x.x`, or `::1`), the script publishes the port of the browser server on the loopback address only. For another host, it publishes the port on all interfaces of the Docker host.

## Browser tests of the workbench page

`playwright.config.ts` has thirty-nine projects:

- `style-guide` runs `tests/style-guide.spec.ts`. The browser opens the static server in the container at `127.0.0.1:4173`.
- `workbench` runs `tests/workbench.spec.ts`. The browser opens the page of the real workbench of the server `workbench`.
- `workbench-scripts` runs `tests/workbench-scripts.spec.ts` and `tests/workbench-scripts.guide.spec.ts`. The guide test does the steps 3, 4, 5, 6, 7, and 9 of the test guide of the change `845-workbench-scripts` in one test: a rename, `Reset title`, a changed script, a script that throws (the callout and the line below the bar), a corrected script with `Resume`, and a rewind through a client of the link. It waits for the `applied` event of each input and writes each script in one step. It restores the original `AppBar.ts` in a `finally` block. The browser opens the page of the workbench with the scripts of the base workbench of the server `scripts` (`scripts/e2e-server.ts --scripts`, with the folders `.e2e-scripts-model/` and `.e2e-scripts/`).
- `stage-send` runs `tests/stage-send.guide.spec.ts` on the server `scripts/e2e-server.ts --stage-send` (with the folders `.e2e-stage-model/`, `.e2e-stage-product/`, `.e2e-stage-scripts/`, and `.e2e-stage-views/`). The server copies the fixture files of `tests/fixtures/stage-send/` over `Count.ts` and `Count.tsx` (the handlers `reset` and `add`, and a view with the buttons `Reset count`, `Add 5`, and `Set count`). The first test runs `play`, pauses it with a count of 5 or more, presses `Reset count` on the stage, and waits for the count `0`. The second test pauses `play`, presses `Set count` (it calls `wishem.setField`) two times, presses `Step`, waits for the applied tick, and checks one `Stage message` with the refusal text, the focus on the button, and the count of the paused value plus 1. The third test pauses `play`, presses `Add 5`, and waits for the count of the paused value plus 5, with no `Stage message`. It also checks that the record of `play` holds one `update/send` with the name `add` and the values `{ by: 5 }`.
- `product` runs `tests/product.spec.ts`. The browser opens the page of the workbench with the sample product of the server `product`.
- `list` runs `tests/product-list.spec.ts`. The browser opens the page of the workbench with the fixture product `tests/fixtures/list-product/` (a deck of cards) of the server `list` (`scripts/e2e-server.ts --list`, with the folders `.e2e-list-model/` and `.e2e-list-product/`). Each test restores the `state.json` of the fixture first.
- `refs` runs `tests/refs.guide.spec.ts`. The browser opens the page of the workbench with the fixture `tests/fixtures/refs/` of the server `refs` (`scripts/e2e-server.ts --refs`, with the folders `.e2e-refs-model/` and `.e2e-refs-product/`). The fixture adds the component field `target` of the entity `Generator` to the base workbench model, and the components `Sprite` and `Caption` and an asset to the sample product. The test has the steps 7 to 14 of the test guide of the change `925-component-field`. It writes each file in one step (a temporary file in `.e2e-refs-write/`, then a rename), and restores the fixture files after each test.
- `refs-write`, `refs-play`, and `refs-fault` run `tests/refs-write.guide.spec.ts`, `tests/refs-play.guide.spec.ts`, and `tests/refs-fault.guide.spec.ts` on the server `scripts/e2e-server.ts --refs-write` (with the folders `.e2e-refs-write-model/`, `.e2e-refs-write-scripts/`, `.e2e-refs-write-product/`, `.e2e-refs-write-product-scripts/`, and `.e2e-refs-write-views/`). The fixture is `tests/fixtures/refs-write/`. `refs-write` has the steps 1, 2, and 4 to 7 of the test guide of the change `926-write-through-reference`: a write of the script `Generator` into the product, its undo, a refused input for a removed target, and the repair. `refs-play` commits `a`, runs `play`, and commits `b`: the stage shows each image. `refs-fault` has the steps 8 and 9: a removed asset pauses `play` with the line of the fault of `Painter`, and a rewind and `Resume` continue. Each file has one test. After each test, the product and then the workbench model are written again (`tests/refs-support.ts`).
- `bytes` runs `tests/bytes.guide.spec.ts`, `tests/images.guide.spec.ts`, and `tests/assets.spec.ts` on the server `scripts/e2e-server.ts --bytes` (with the folders `.e2e-bytes-model/`, `.e2e-bytes-product/`, `.e2e-bytes-scripts/`, and `.e2e-bytes-views/`; the last two hold the scripts and the views of the sample product, as for `--run`). Each of the three files ends with `RING` in the asset file and `play` stopped. `assets.spec.ts` checks the thumbnails of the assets section (a PNG and two SVG), a save over the asset file with no reload, a 404 for the bytes, and axe. `images.guide.spec.ts` checks that the stage draws the image, a new version, a rewind, a step back, a stop and a run, and a failed load. The fixture is `tests/fixtures/bytes/product/` (a PNG and two SVG assets). The server counts the requests for bytes, and answers the count at `/__bytes-requests`. The tests draw the image of each route, check that a new asset file draws while the page stays open, draw the colour of an SVG with a style that the browser opens as a page, check that an SVG with a script does not run it as a page, and check that a second page of the context reads the bytes from the cache with no request at the server.
- `import` runs `tests/import-files.guide.spec.ts` and `tests/import.guide.spec.ts` on the server `scripts/e2e-server.ts --import` (with the folders `.e2e-import-model/`, `.e2e-import-product/`, `.e2e-import-scripts/`, and `.e2e-import-views/`). The fixture is `tests/fixtures/import/` (a model with a `component` field, a product with the type `Sound`, a `Sprite`, and the asset of `RING`). The trusted drags use `Input.dispatchDragEvent` of a CDP session with the files of `tests/fixtures/import/drop/`, which `scripts/browser-server.ts` copies to `/srv/drop` of the browser container. The tests count the assets by the number in the header of the assets section (`assetCount` in `tests/import-support.ts`). `showAllAssets` shows each asset before a test reads the item of the start asset.
- `agent-ring` runs `tests/agent-ring.guide.spec.ts` on the server `scripts/e2e-server.ts --agent-ring`. After the start, the server sends the calls of `tests/fixtures/asset-calls.json` through a client of the tool server. The test runs the steps 3 and 4 of the test guide of the change 901: the stage draws the SVG ring and, after a rewind, the PNG ring.
- `write-tools` runs `tests/write-tools.guide.spec.ts` on the server `scripts/e2e-server.ts --write-tools` (with the folders `.e2e-write-tools-model/`, `.e2e-write-tools-product-<id>/`, `.e2e-write-tools-scripts-<id>/`, and `.e2e-write-tools-views-<id>/`; each start makes new folders for the product, the scripts, and the views). After the start, the server sends the calls of `tests/fixtures/write-tools/write.json` (`writeScript` and `writeView`) through a client of the tool server, and the path `/__write-tools-seqs` answers the `seq` of call 1. The test runs `play`, checks that the stage shows `Total`, rewinds to the position before call 1, runs `play` again, and checks that the stage shows the first text of the view. The guide steps with real files and processes are in `src/start.write-tools.guide.test.ts`.
- `wish-box` runs `tests/wish-box.guide.spec.ts` on the server `scripts/e2e-server.ts --wish-box`, which runs a scripted adapter. The file runs two tests in serial mode: the steps 1 to 7 and 9 of the test guide of the change 877, and a long conversation with an undo check at 1280 by 720 pixels.
- `type-edit` runs `tests/type-edit.guide.spec.ts` on the server `scripts/e2e-server.ts --type-edit` (with the folders `.e2e-type-edit-{model,product,scripts,views}-<id>/`, as for `--wish-box`). The file runs ten tests in serial mode on one page, one for each action of Step 2 of the test guide of the change `1649-edit-component-types`.
- `new-code` runs `tests/new-code.guide.spec.ts` on the server `scripts/e2e-server.ts --new-code` (with the folders `.e2e-new-code-{model,product,scripts,views}-<id>/`, as for `--type-edit`). The product is the fixture `tests/fixtures/new-code/model` (the types `Player`, `Health bar`, and `Health-bar`, and two entities with `Player`), and the folders of the scripts and the views are empty. The file runs ten tests in serial mode on one page, one for each step 1 to 10 of the test guide of the change `1667-new-script-and-view`. A test that reloads the page marks the document and waits until the mark is gone.
- `stage-fit` runs `tests/stage-fit.guide.spec.ts` on the server `scripts/e2e-server.ts --stage-fit` (with the folders `.e2e-stage-fit-{model,product,scripts,views}-<id>/`, as for `--wish-box`) in a window of 1500 by 950 pixels. The first test writes a view of 900 by 480 pixels over the view `Count`, sends the wish `make a long reply` three times, and checks the limits of the dock and of the stage, the scroll of the stage in both directions, and a key of the game. The second test checks that a view of 150 pixels keeps the stage at the height of its content. The third test checks that a view with no focusable element gives the stage `tabindex` 0, and that the arrow keys scroll it. The project also runs `tests/layout.guide.spec.ts` (steps 2 to 4 of the layout guide of the change 1658-panel-sizes) in a window of 1440 by 900 pixels: the fold of the dock, the handles `Dock height` and `Panel width`, `Larger stage`, the reload of the layout, and, at 1024 by 700, 1440 by 900, and 1920 by 1080 pixels with the dock open and folded in light and dark mode, a screenshot (`tests/__screenshots__/layout-<width>x<height>-<open|folded>-<light|dark>.png`) and an axe check. Each test clears the key `wishem.workbench.layout` before it starts and at its end, and restores the view `Count`.
- `input-map` runs `tests/input-map.guide.spec.ts` on the server `scripts/e2e-server.ts --input-map` (with the folders `.e2e-input-map-{model,product,scripts,views}-<id>/`, and the routes of `--wish-box`). The product is a copy of the fixture `input-map` of the sample product with no input map. The scripted adapter writes the map for the wish `add the keys of the runner` (`tests/fixtures/input-map/scripts.json`). The file runs three tests in serial mode: a product with no input map, the steps 2 to 11 of the test guide of the change `1572-keyboard-input-map`, and the keys of a stage that overflows. The project `input-map-gamepad` runs `tests/gamepad.guide.spec.ts` (one test) on the same server after the project `input-map`, with the input map that it left: the steps 2 to 11 of the test guide of the change `1573-gamepad-input-map` with the fake gamepad of `renderer-react/test-support/fake-gamepad.js` (loaded by `addInitScript`), and the steps of the scenario "The same gamepad steps" against `expected-fields-gamepad.json`. The test leaves `Runner.input.json` with the gamepad map that the wish writes.
- `stage-keys` runs `tests/stage-keys.guide.spec.ts` on the server `scripts/e2e-server.ts --stage-keys` (with the folders `.e2e-stage-keys-{model,product,scripts,views}-<id>/`). The server is `--input-map` with its own folders: the product is a copy of the fixture `input-map` of the sample product with no input map, and `Runner.tsx` is `tests/fixtures/stage-keys/RunnerA.tsx` (product A: the buttons `Move` and `Jump`). The file runs seven tests in serial mode: the click on a free place, the click on a button, the element that had the focus last with the focus look, Run with no move of the focus, Tab, and a key that the view prevents with no scroll. The last test writes `RunnerB.tsx` (product B: text only) over `Runner.tsx`, checks the frame focus and the note, and runs axe on the stage. The test of the arrow key and the test of product B write the view and restore `RunnerA.tsx`. Each wait has its own limit of 10 seconds.
- `run-keys` runs `tests/run-keys.guide.spec.ts` on the server `scripts/e2e-server.ts --run-keys` (with the folders `.e2e-run-keys-{model,product,scripts,views}-<id>/`). The server is `--input-map` with its own folders: the product is a copy of the fixture `input-map` of the sample product with no input map, and the scripted adapter writes the map for the wish `add the keys of the runner`. The file runs two tests in serial mode. The first test presses Ctrl+P, Ctrl+Shift+P, F10, and Ctrl+F10 at each place of the page (no focus, the stage with the keys of the input map, and the wish box), holds the right arrow key after a pause and a resume, and checks the `defaultPrevented` value of each key that a `keydown` listener of the page records. Each wait has its own limit of 10 seconds. The second test checks the `title` and `aria-keyshortcuts` of each run button in each status.
- `type-panel` runs `tests/type-panel.guide.spec.ts` on the server `scripts/e2e-server.ts --type-panel`. The file runs four tests in serial mode: the steps 1 to 6 (the stored wish of `Color`, a hand edit, and the undo), the steps 7 to 9 (a type with no script, a stored wish of the agent, and one wish at a time), the steps 10 and 11 (a stored wish with HTML, and an error of the handler), and a check at 320 by 720 pixels.
- `image-list` runs `tests/image-list.guide.spec.ts` and `tests/image-list.limit.guide.spec.ts` on the server `scripts/e2e-server.ts --image-list`. Each file runs one test. The first file runs the steps 7 to 9 (the row of a list of images, a `set-field` and a rewind, `Clear`, and a page 320 pixels wide). The second file runs the steps 1 to 4 of the change `1354-image-list-limit` (20 items show the last 8, the keyboard, a rewind to a short list, and a page 320 pixels wide).
- `problems` runs `tests/problems.guide.spec.ts` on the server `scripts/e2e-server.ts --problems`. The file runs one test with the steps 1 to 9 of the test guide of the tab `Problems`.
- `problem-selection` runs `tests/problem-selection.guide.spec.ts` on the server `scripts/e2e-server.ts --problem-selection`. The server copies the sample product (model, scripts, and React views) to the folders `.e2e-problem-selection-{model,product,scripts,views}-<id>/`, adds the type `Unused` and the entity `e_1a2b3c4d` of `tests/fixtures/problem-selection/additions.json`, and sets the nine rows of `tests/fixtures/problem-selection/problems.json` under the key `fixture` with `workbench.problems.set`. The path `/__problem-selection-clear` sets the key to `[]`. The server removes its folders when it stops. The file runs one test with the steps 1 to 10 of step 3 of the test guide of the change `1640-go-to-problem`: the marks, an entity, a field, a line of a script and of a view, a type that no entity uses, a row with no place and `Copy location` (the context has the permission `clipboard-read`), a removed entity, the keyboard only, and the end of the rows. Each wait is 5 seconds (expected 1 second), and the test is 60 seconds.
- `problem-filters` runs `tests/problem-filters.guide.spec.ts` on the server `scripts/e2e-server.ts --problem-filters`. The server has the setup of `--problem-selection` (a copy of the sample product in the folders `.e2e-problem-filters-{model,product,scripts,views}-<id>/`), adds the entity `e_5f0c2b9a` with no component of `tests/fixtures/problem-filters/additions.json`, and sets the six rows of `tests/fixtures/problem-filters/problems.json` under the key `fixture`. The server removes its folders when it stops. The file runs one test with the steps 1 to 9 of step 3 of the test guide of the change `1641-problems-filters`: the counts and the severity buttons, `Clear filters`, the text, `Selected entity only` with two entities, no match, the sort by `File`, the keyboard only, and the tabs and the reload. Each wait is 5 seconds (expected 1 second), and the test is 60 seconds.
- `asset-list` runs `tests/asset-list.guide.spec.ts`, `tests/asset-list.limit.guide.spec.ts`, and `tests/assets-section.limit.guide.spec.ts` on the server `scripts/e2e-server.ts --asset-list`. Each file runs one test. The first file runs the steps 8 to 11 (the row of a list of assets, `Add`, `Remove` and a rewind, a refused removal of an asset, and a page 320 pixels wide). The second file runs the steps 5 to 7 of the change `1354-image-list-limit` (20 assets show the last 8, `Remove` of the first shown item, `Show all 19`, and a rewind). The third file runs the steps 1 to 5 of the change `1355-recent-assets` (23 assets show the last 8, `Show all` with the keyboard, a new asset, a change of the select `Model`, and a rewind that moves the focus to `Add image`).
- `packages` runs `tests/packages.guide.spec.ts` on the server `scripts/e2e-server.ts --packages`. The file runs nine tests in serial mode: the steps 1, 2, 6, 7, and 14 of the test guide of the change `969-package-inputs`, the callout of a failed install, `Reinstall all`, a page of 800 pixels, and the axe check with an open check. Each wait is for a visible state or for an event of the server.
- `agent-packages` runs `tests/agent-packages.guide.spec.ts` on the server `scripts/e2e-server.ts --agent-packages`. The file runs one test with the steps 1 to 4 and 7 of the test guide of the change `971-agent-package-tools`: the empty panel, the request with its metadata, Allow with the keys Tab and Enter (focus goes back to the prompt box), the badge `Install script` and Deny, and Stop during the wait. Each wait has its own limit of 20 seconds.
- `session-errors` runs `tests/session-errors.guide.spec.ts` on the server `scripts/e2e-server.ts --session-errors`. The server is `--packages` with the start option `sessions` set to a new folder `.e2e-session-errors-sessions-<id>/`. The path `/@wishem/e2e/session-log` answers `{ file, lines }`, the lines of the session log of the run, and only this server serves it. The test adds the package name `-bad` in the panel `Packages`, and waits until the log has one `error` line with the text of the field error.
- `secrets` runs `tests/secrets.guide.spec.ts` and `tests/link-retry.spec.ts` on the server `scripts/e2e-server.ts --secrets`, which has its own secret store. The first file has the steps 2 to 8 of the test guide of the change 950, the axe check, and the checks at 320 pixels wide. The second file checks that the page connects the link again when the first handshake stalls.
- `project-views` runs `tests/project-views.guide.spec.ts` on the server `scripts/e2e-server.ts --project-views`. The file runs one test with the steps 2 to 5 and 8 of the test guide of the change `1275-project-views`: a project view with the badge of `@thrashplay/wishem-ui` and a class that only the project folder gives, a hot update with no page load, the error state of a view that throws, and the replacement of the app bar. It checks with axe the error state in light mode and in dark mode. The class is built from parts in code, so no file of the repository holds it. The test also fetches the CSS of the server `workbench`, so the run needs that server too (`WISHEM_E2E_SERVERS=project-views,workbench`).
- `project-views-files` runs `tests/project-views-files.guide.spec.ts` on the same server `--project-views`. The file runs one test with the steps 6, 7, and 9: a view with an import that does not resolve, the add and the removal of a view file and of a sidecar, and a rewind to a `MARK`. A mark on `window` shows that a page load happens or does not happen. Each test restores the files of the views folder.
- `view-problems` runs `tests/view-problems.guide.spec.ts` on the server `scripts/e2e-server.ts --view-problems`. The server copies the sample product (three views: `Count`, `Sprite`, `ClearColor`) to the folders `.e2e-view-problems-{product,scripts,views,model}/`, as `--run` does. Each start makes the folders again, and the server removes them when it stops. The file runs the steps 1 to 9 of step 2 of the test guide of the change `1638-view-problems` as nine tests: a symbolic link, a sidecar with no `props`, a component type that does not exist, a syntax error and its repair, a view that throws and its repair, a view file that throws when it loads, and no folder in the text of the panel. Each test starts `play` paused, and restores the files of the views folder at its end. Each wait is 5 seconds (expected 1 second), and each test is 90 seconds. The project needs the server `workbench` too.
- `run-problems` runs `tests/run-problems.guide.spec.ts` on the server `scripts/e2e-server.ts --run-problems`. The server mounts the fixture `tests/fixtures/run-problems/` (the types `Bomb`, `Job`, and `Wait`, one entity of each, the scripts, and the views `Bomb` and `Job`) from the new folders `.e2e-run-problems-{model,product,scripts,views}-<id>/`, which it removes when it stops, and it answers their paths on `/__run-problems-folders`. The file runs three tests for the steps 1 to 7 of step 2 of the test guide of the change `1639-problems-panel-run`: a script that waits, a fault of `Bomb.ts` at the line of its throw, the repair with Resume, a fault again, and Stop; the field that comes back; and a task that fails and Stop. No text of the panel holds a folder, `file://`, or `   at`. Each test restores the fixture files at its end, also on a failure. Each wait is 5 seconds (expected 1 second), a wait for a reload is 10 seconds, and each test is 90 seconds. The project needs the server `workbench` too.
- `tasks` runs `tests/tasks.status.guide.spec.ts`, `tests/tasks.restart.guide.spec.ts`, `tests/tasks.failed.guide.spec.ts`, `tests/tasks.invalid.guide.spec.ts`, and `tests/tasks.stage.guide.spec.ts`: the steps 2 to 10 of the test guide of the change `951-task-status`. It also runs `tests/tasks.milestone.guide.spec.ts` (steps 1 to 5, with a restart) and `tests/tasks.cycle.guide.spec.ts` (steps 6 to 9, with `scripts/link-rewind.ts`): the test guide of the change `1268-task-cycle-views` on the fixture `tasks-milestone`. Each spec starts its own server `--tasks` in its own process group, and the fake image service in the spec process (`tests/tasks-support.ts`). It stops the server and removes its folder, also when it fails. Run them with `WISHEM_E2E_SERVERS=none` and `--project tasks`.
- `task-wish` runs `tests/task-wish.guide.spec.ts`: the steps 2 to 7 of the test guide of the change `1358-tasks-guide` (see "Test the wish of a picture maker"). The spec starts the fake image service in its process and its own server `--task-wish` (`tests/tasks-support.ts`). Run it with `WISHEM_E2E_SERVERS=none` and `--project task-wish`.
- `names` runs `tests/names.guide.spec.ts`: the steps 1 to 8 of the test guide of the change `1434-agent-reads-names`, with a restart. The spec starts its own server `scripts/e2e-server.ts --names --names-root <folder>` in its own process group, on a new folder `.e2e-names-<id>/` that it removes. The fixture is `tests/fixtures/names/`. With no `--names-root`, the server makes the folder and removes it when it stops. With `--names-root`, the server copies the fixture only when the folder has no `product/model/state.json`, overwrites no file, and keeps the folder. No product scripts and no product views run. Run it with `WISHEM_E2E_SERVERS=none` and `--project names`.
- `stage-restart` runs `tests/stage-restart.guide.spec.ts`: a restart of `play` that loads the new package `noise`. The spec starts its own server `scripts/e2e-server.ts --agent-packages` in its own process group, and stops it. It checks the message of the earlier process about `noise`, that the stage keeps its picture with the note while the link is down, that the count does not go back, that the page has at most one stage link at a time, and that the page does not load again. It logs the restart time. Run it with `WISHEM_E2E_SERVERS=none` and `--project stage-restart`.
- `run` runs `tests/run.guide.spec.ts`. The browser opens the page of the workbench with the sample product, its scripts, and its views of the server `run` (`scripts/e2e-server.ts --run`, with the folders `.e2e-run-model/`, `.e2e-run-product/`, `.e2e-run-scripts/`, and `.e2e-run-views/`; `.e2e-run-scripts/` holds the scripts of the sample product, `.e2e-run-views/` holds the view files of the sample product with no test file, and ESLint ignores each `.e2e-*` folder). The tests run, pause, step, and step back `play`.
- `scripts` runs `tests/scripts.guide.spec.ts` on the same server `--run`. The test runs `play`, writes a `Color.ts` that throws from the third tick into `.e2e-run-scripts/`, and checks the line of the fault, the badge, and the callout. Then it presses `Resume` (the fault comes again), restores the script, and presses `Stop` and `Run`. At last it disables the `Color` component, steps two times, enables it again, and checks that the script got no tick in between. The test writes each script in one step (a temporary file in `.e2e-run-write/`, then a rename), and waits for each reload with `data-scripts-version` before it presses `Stop` and `Run`. The test restores the original `Color.ts` in a `finally` block and after each test.
- `reload` runs `tests/reload.guide.spec.ts` on the same server `--run`. It has the steps 2 and 3 of the test guide of the change `844-script-reload`: a changed `Count.ts` runs in the running construct with the count kept, and a `Step back` and a `Step` run the code of the version at the tick.
- `reload-faults` runs `tests/reload-faults.guide.spec.ts` on the same server `--run`. It has the steps 4 and 5: a file with an error gives the line of a failed reload while the construct runs the earlier code, and a corrected `Color.ts` gives the line `The construct has the new code`, and `Resume` runs it. The two files have two projects so that each file ends in less than 150 seconds.
- `script-problems` runs `tests/script-problems.guide.spec.ts` on the same server `--run`. It has the steps 1 to 5 of the test guide of the change `1637-script-load-problems`. A syntax error that a save writes into `Count.ts` gives the row of `Count.ts` in the tab `Problems` before a click on `Run`. `Run` gives the state `Failed`, and a correct file gives `No problems.` with no reload. While the product runs, the same save gives one row and the line of the failed reload. No text of the panel holds the folder of the scripts. The test restores `Count.ts` at its end. It also clicks the title of the app bar and the first entity of the product panel after the failed run. The guide runs it with `exec node scripts/browser-server.ts playwright test --project=script-problems`, because the `--` of `test:ui` turns the `--list` that the script appends into a file filter.
- `script-waits` runs `tests/script-waits.guide.spec.ts` on the same server `--run`. The test runs `play` and writes a `Color.script.json` with a prop for a field that the component type does not have. It checks the badge `Script waits`, the callout, a count that grows, and a color that stays. Then it restores the sidecar, and the badge and the callout go.
- `code` runs `tests/code.guide.spec.ts` on the same server `--run` (no new server). The test runs `play` and takes a `MARK` through a client of the link. It then edits `Count.ts` and the text of `Count.tsx`, removes the view `ClearColor`, and adds the view `Swatch` with its sidecar for the type that has no view. The page shows each edit. A rewind to the first `MARK` gives the first views and the first code with no reload by the test, and the count does not go back and advances by 1. A rewind forward gives the edited views and code. The test restores the view files in a `finally` block.
- `order` runs `tests/order-enabled.guide.spec.ts` on the same server `--run`. The tests write a `state.json` with a second `Color` component, and check the order of the pictures of the stage (`data-wishem-component`), a disabled component, a disabled entity, a hand edit of the flag of the entity, a stop and a start of `play`, and a rewind of the workbench before the change of a flag. Each test restores the original `state.json` and stops `play`.
- `structure` runs `tests/structure.guide.spec.ts` on the same server `--run`. One test follows steps 1 to 8 of the test guide of the change: `Create entity`, `Add component`, a run with a changed count, `Remove` of a component with the check and Escape, a removal that a `reference` field blocks, a removal of each entity, and a rewind of the hub to the number before step 1. The test reads the page and `state.json` at each step. In a `finally`, it rewinds the hub, stops `play`, and writes the original `state.json` again. Run it with `WISHEM_E2E_SERVERS=run pnpm run test:ui --project=structure`.
- `duplicate` runs `tests/duplicate.guide.spec.ts` on the same server `--run`. One test follows steps 1 to 8 of the test guide of the change: the menu of a row and Escape, `Duplicate` from the menu, a change of the copy, a link inside the entity, the arrow keys, Home, End, Ctrl+D, and Delete on a row, Delete in a string field of the inspector, a duplicate during a run, a rewind of one input, and the removal of each entity. The test reads the page and `state.json` at each step. In a `finally`, it rewinds the hub, stops `play`, and writes the original `state.json` again. Run it with `WISHEM_E2E_SERVERS=run pnpm run test:ui --project=duplicate`.
- `tool-tabs` runs `tests/tabs.guide.spec.ts` on the server `scripts/e2e-server.ts --tool-tabs` (with the folders `.e2e-tool-tabs-{model,product,scripts,views}-<id>/`, as for `--wish-box`). The workbench model is the base model with `tests/fixtures/tool-tabs/model`: the app bar, `Mirror` (it holds `Preview`), `Tall`, `Float`, `Broken`, a `Generator` with no name, and six small tools. The workbench views are `tests/fixtures/tool-tabs/views` in `.e2e-tool-tabs-wb-views/`. The one wish of `tests/fixtures/tool-tabs/scripts.json` (`make a lens`) adds the workbench entity `Lens` and writes the view `Lens`. The test has step 4 of the test guide of the change `2314-workbench-tabs`. `src/e2e-server.tool-tabs.test.ts` starts the server and runs the wish with no browser.

Each server of `scripts/e2e-server.ts` gives the workbench its own empty folder of views in `.e2e-<mode>-wb-views/`. The server removes the folder and makes it again at each start. So a rewind in a browser test never writes a file of `src/views/`, and no page test shows a rewind of a view of the workbench. The test guide of the code in the state is in `src/start.code.guide.test.ts`, `src/start.code-faults.guide.test.ts`, and `src/start.code-child.guide.test.ts`. They use the folder `.e2e-code-guide/`. The test `src/start.live-values.guide.test.ts` also uses that folder. It runs the wish of the fixture `tests/fixtures/agent/live-values.json` and an undo, and checks that the count of `play` stays.

A run starts only the servers that it needs (`scripts/e2e-server-selection.ts`). A command with `--project` starts the servers of the selected projects, for example `pnpm test:ui --project=refs-write` starts the server `refs-write`, and `--project=style-guide` starts no server. A project uses the server of its `baseURL`. The projects `run` and `project-views` also use the server `workbench` (`MORE_SERVERS` in `playwright.config.ts`). A command can also select tests with `--shard`, a file, `-g` or `--grep`, `--last-failed`, or `--only-changed`. Such a command starts the servers of the projects of the selected tests, for example `pnpm test:ui tests/product.spec.ts` starts the server `product`. The configuration reads these projects from a second Playwright process with `--list`. If that process fails or lists no project, only `--project` limits the servers. If that process does not end in 30 seconds, the run ends with an error. UI mode (`--ui`) makes no list. A command with no selection starts each server. `--grep-invert=<pattern>` alone is not a selection. The build, the copy, and the static server of the style guide start only for a run that can include `tests/style-guide.spec.ts`: a run with no `--project` and no file filter, or with a `--project` or a file filter that selects the spec (`usesStyleGuide`). A run with an option that the script does not know also builds the style guide. The copy of the files of the drop tests happens in each run.

Each server stops when the Playwright test runner ends (`scripts/runner-watch.ts`). Thus a run that a person or a time limit cuts leaves no server.

The environment variable `WISHEM_E2E_SERVERS` gives the exact list of the servers in place of this selection. It is a list of server names, separated by commas (`workbench`, `product`, `run`, `list`, `scripts`, `stage-send`, `refs`, `refs-write`, `bytes`, `import`, `agent-ring`, `write-tools`, `wish-box`, `type-panel`, `asset-list`, `image-list`, `stage-fit`, `type-edit`, `input-map`, `run-keys`, `stage-keys`, `packages`, `agent-packages`, `secrets`, `project-views`, `problems`, `problem-selection`, `problem-filters`, `view-problems`, `run-problems`). A name that no server has (`none`) starts no server. Turbo does not pass `WISHEM_E2E_SERVERS` to the script. To use it from the root of the repository, run `WISHEM_E2E_SERVERS=<names> pnpm --dir nodejs/wishem/workbench-app run test:ui`.

Each run selects a free port for each server (`runPorts` in `playwright.config.ts`), so two worktrees can run the tests at the same time. A spec file reads the address of a server with `e2eUrl` or `e2eLink` of `tests/e2e-urls.ts`.

The log of a run shows the output of each server with its name as prefix (`[run] wishem: workbench at ...`). A failed test keeps a screenshot and a light trace in `test-results/`. The light trace has the console messages (for example `Failed to load resource`) and the page errors, and no DOM snapshots, screenshots, sources, or network entries. A full trace made the passing tests 15 % to 45 % slower; the light trace adds no time that a run can measure. To record a full trace of one run, add `--trace on` to the command.

The `webServer` option of the config runs `scripts/e2e-server.ts` (and `scripts/e2e-server.ts --product`) on the computer of the test runner. The script copies the model folder of the base workbench to `.e2e-model/` (git-ignored). It overwrites files and deletes nothing. Then it calls `startWorkbench`, the function of the `start` script, with that folder, hub port 0, the page port of `--port`, and the generator off. The tests then change no file in `src/views/`.

The browser is in the container and has no network path to the test runner. The connection of the `workbench` project has `exposeNetwork: '<loopback>'`. The browser then sends each request to a loopback address through the control connection to the test runner. The WebSocket of the link at `/link` passes through the same connection.

### How a test changes the model

Before each test, the test writes the original definition file and the original `state.json` to `.e2e-model/`. Then it opens the page and waits for the heading `Wishem`. A test changes the model with `node:fs` and waits for the picture with a web-first assertion. The tests only write in `.e2e-model/`, and in `src/views/AppBar.tsx` in the test of the view edit. That test writes the original view file again in a `finally` block.

### What Vite does after a change to a view file

The default export of a view file is a React component, and the renderer mounts it as a component. React Fast Refresh replaces the module in place, and the page shows the new picture with no reload. The test "an edit to the view of the app bar shows with no restart" proves that the page shows the change.

### Baselines of the page

`tests/__screenshots__/workbench-light.png` and `workbench-dark.png` hold the screenshots of the page. `product-light.png` and `product-dark.png` hold the screenshots of the page with the sample entity selected. The pull request checks take them from the Vite development server, in the pinned browser image.

## Update the baselines

The baselines come from the images of a run of the pull request checks. A local run compares no screenshot.

1. Push the change.
2. Let the checks fail on the screenshots that changed.
3. Run `node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs <run-id>` with the ID of the failed run. The command writes the new images in `tests/__screenshots__/` and changes no other file.
4. Look at each image.
5. Commit the images and push.

Before each screenshot, the test hides every part of the page except the section and its ancestors. The section then starts at the same offset whatever the other sections hold. A change to one section changes only the baselines of that section. The test also makes the viewport as high as the section, so an open menu has room below its trigger and does not move with the scroll position.

## Run a different command with the browser

`scripts/browser-server.ts` runs any command. It starts the browser container and sets `WISHEM_BROWSER_WS_ENDPOINT` to the address of the browser server:

```
node scripts/browser-server.ts <command> [args...]
```

## Design tokens

`../ui/src/styles/tokens.css` holds the value of each token. It is the only place for a value. A role that changes with the theme uses `light-dark()`.

The theme follows the color scheme of the system. The workbench has no control that changes the theme. The component `ThemeScope` forces a theme on its content. The style guide and the tests use it.

### A component uses roles only

A component uses roles only. A role gives the purpose of a color, for example `bg-ground`, `text-fg-muted`, or `text-maker-text`. A component does not use a palette color or a color value. A palette color has no Tailwind class. A test fails when a file in `src/components/` has a hexadecimal color or the name of a palette color.

Text and marks on a bright fill use the role `on-fill` (`text-on-fill`, `border-on-fill`). `on-fill` has a contrast ratio of 4.5 or more on each fill.

### Forced states

The style guide shows the hover, active, and focus look of a component with no pointer and no key. The attribute `data-force` on a wrapper element forces the state. Its values are `hover`, `active`, `focus`, and `focus-within`. The helper `Forced` in `src/style-guide/Forced.tsx` draws the wrapper.

A component does not use the Tailwind variants `hover:`, `active:`, `focus:`, `focus-visible:`, and `focus-within:`. It uses the variants of `../ui/src/styles/theme.css`: `st-hover`, `st-active`, `st-focus`, `st-focus-visible`, and `st-focus-within`. Each variant matches the real state, a forced state, and the content of a forced element. `st-focus-within` matches the force value `focus-within` and not `focus`, so a specimen can show the focus look of a box with no key ring on the controls in it. Thus the real state and the forced state use one style rule.

To keep a disabled control from reacting, write `enabled:st-hover:`, as the select does.

The browser tests compare the computed style of a forced specimen with the computed style of the same specimen in the real state.

## Components

`src/components/` holds the parts of the page. The general components (`Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Panel`, `Quote`, `Select`, `Spinner`, `Table`, `Tabs`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState`) come from `@thrashplay/wishem-ui`, and the style guide shows them. Each component takes all its content as props.

- `AppBar` (`title`, `onRename`, `onResetTitle`, `initialReset`, `initial`): the night bar, 48 pixels high. It shows the title in lowercase in the display typeface, with a full stop in the `maker` color. A title that is too long ends with an ellipsis. With `onRename`, the title is a button. `initial` sets the first state of the edit, for the style guide and the tests. With `onResetTitle`, the bar shows the `night` button `Reset title` at its end (see "The button Reset title"). `initialReset` sets the first state of that button (`saving` or `not-reset`), for the style guide.
- `ZeroState` (`label`, `message`): a mono label and one line of text in the center of the space that it gets. Both texts use `fg-muted`.
- `Field` (`label`, `error`, `children`): a label above one control, and an optional error message below it. The label names the control. The error message describes the control and puts it in the error state. A control reads its field with the hook `useFieldControl`.
- `Select` (`options`, `value`, `onChange`, `placeholder`, `disabled`, `invalid`, `open`, `onOpenChange`, `id`): a select built on Base UI (`@base-ui/react`). It holds no value. `onChange` reports a selection, and the select shows a new value only when the caller gives it. A value that is not in `options` shows as text. The menu is below the trigger when it fits there, and above the trigger when it does not. When it fits on neither side, it uses the larger side and its list scrolls. The menu is 4 pixels from the trigger, as wide as the trigger, and does not lock the page. A click on the label of the `Field` of a select moves focus to the trigger and does not open the menu. The `open` prop holds the menu open, for the style guide.
- `Button` (`variant`, `loading`, `disabled`, `focusableWhenDisabled`, `accessibleName`, and each native `button` prop): `variant` is `maker`, `neutral` (default), `quiet`, `night`, or `danger`. The `night` variant is the quiet look for a night surface such as the app bar: its label is `on-night`, and its hover and press fills are mixes of `on-night` and `night`. The `type` is `button` unless the caller sets it. A loading button shows a spinner, has `aria-busy`, ignores a click, and stays in the focus order. A disabled button is dimmed, has the native `disabled` attribute, calls no handler, and is out of the tab order. With `focusableWhenDisabled`, a disabled button has `aria-disabled` and not the native attribute, and keeps the focus and its place in the tab order. `accessibleName` gives a name that starts with the label.
- `TextInput` (`invalid` and each native `input` prop): a single-line text control. It shows `value` and reports a change with `onChange`, or holds its own text from `defaultValue`. It takes its `id`, `aria-describedby`, and error state from its `Field`.
- `Thumbnail` (`hash`, `bytesUrl`, `initial`): a square image of the bytes of `hash`, at `bytesUrl(hash)`. It shows `no image` with no hash, and `not shown` when the image does not load. `initial` is `loading` (default), `not-shown`, or `held`. `not-shown` and `held` are for the style guide only: `held` keeps the loading state and ignores the events of the image. No user path sets them.
- `AssetList` (`items`, `bytesUrl`, `controls`, `initialShowAll`, `selected`, `onSelect`, `initialFilter`, `onRemove`, `onRename`, `names`, `renaming`, `onReplace`, `canReplace`, `menuOpen`, `onOpen`, `canOpen`): a listbox named `Assets` with one option for each shown asset: a `Thumbnail`, the labels, the short ID, and the number of uses. The selected option has `aria-selected`, a bar in `accent`, and its label in `accent-text`. One option is in the Tab order (the selected option, else the option that last had the focus, else the first). Down, Up, Home, and End move the focus and select nothing. A click, Enter, or Space calls `onSelect` with the ID of the option; with no `onSelect` they do nothing. `controls` shows below the header, or above the zero state `No assets yet.` With more than 8 items, it shows the last 8 and a `LongListLine`. `initialShowAll` shows all items at first, for the style guide and the tests. Below the header, a filter box `Filter assets` keeps the options whose `terms` (default: the label and the ID) hold the text, case-blind. While the text is not empty, the count is `<shown> of <total>`, the list shows each match with no `LongListLine`, and a list with no match shows `No asset matches the filter.`. `initialFilter` sets the first text, for the style guide and the tests. F2 on an option opens the name form (`AssetNameForm`) over the row when `onRename` has a value. A double click calls `onOpen` with the ID of the option when `canOpen` allows it; else it opens the name form when `onRename` has a value. With no `onRename`, F2 does nothing. `names` gives the current name of each asset by ID for the first text of the form (an asset with no name has its label). `renaming` opens the form of one asset at first, for the style guide and the tests. The form is the last child of the root of the list, with `position: absolute` at the place of the option, because an option cannot hold a text input. The option keeps its place in the listbox with `aria-hidden` content. A model change that removes the asset, and a long list that hides it, close the form. After a save and after Escape, the focus goes to the option.
- `AssetNameForm` (`text`, `onSave`, `onClose`, `initial`): the name form of an asset: one `TextInput` with the visible label `Asset name` (`Field`). The first text is `text`, selected, with the focus. Enter and a blur call `onSave` with the trimmed text; a text equal to `text` calls `onClose` with no save. Escape calls `onClose` with no save. While `onSave` waits, the input is read-only and a `Spinner` shows. A refusal (or a rejection) keeps the form open with the alert `The name is not saved.` and the reason; the next edit clears it. After a save, the form calls `onClose`. `initial` (`text`, `phase`: `sending` or `refused`, `reason`) sets the first state, for the style guide.
- `AssetHeader` (`hash`, `bytesUrl`, `entry`, `uses`): the large `Thumbnail` of `hash` and a list of `Media type`, `Size` (`<width> × <height> px`), and `Uses`. With no `hash`, the thumbnail shows `no image` and the first two values are `none`. With a `hash` and no `entry`, they are `unknown`. An entry with no width or no height gives its media type and `unknown`. The list goes below the picture in a narrow column.
- `PixelView` (`hash`, `bytesUrl`, `entry`, `initial`, `areaWidth`): the label `Pixel view`, the size `<width> × <height> px`, and a grid with one square for each pixel of the image, lines between the pixels, and numbered columns and rows from 0. The zoom is the largest integer from 4 to 32 for which the image fits in the room for the grid and in a height of 512 pixels. At a zoom of 20 or more, each column and row has a number. At a zoom from 5 to 19, each fourth one has a number, and at a zoom of 4, each eighth one. The first and the last column and row always have a number. A different fourth or eighth one has no number when it is less than 20 screen pixels from the last one. With no `hash`, it shows `no image`. With no width or no height in `entry`, it shows `size unknown`. For an image over 64 × 64 pixels, it shows the limit and no grid. When the image does not load, it shows `not shown`. `initial` sets the first state for a specimen. `areaWidth` fixes the room for the grid. With no `areaWidth`, the component measures the grid area.
- `AddImageMenu` (`onFile`, `onNew`, `disabled`, `open`): the menu button `Add image` with the items `Add image from file...` and `New image asset...`.
- `NewImageDialog` (`state`, `run`, `onCreated`, `onClose`, `inline`, `initial`): the dialog `New image asset` with the optional fields `Name`, `Width`, and `Height`, and the buttons `Create` and `Cancel`. `Create` runs the plan of `newImageAsset` with the source `empty`. A size that is not from 1 to 1024, or with one value, shows `From 1 to 1024`. A refused plan shows its problem. While the plan runs, the fields and the buttons are disabled, and Escape does nothing. A dialog that the browser closes at that time opens again. With `inline`, the dialog is not modal.
- `ImportControls` (`results`, `skipped`, `note`, `onFiles`, `onClear`, `renderNewImage`): the menu `AddImageMenu` (disabled with no `onFiles`), the dialog that `renderNewImage` draws (after its close, `Add image` has the focus), one result line for each file with its state, the line of the files that were not read, and the button `Clear results`.
- `DropOverlay` (`contained`): the cover and the text `Drop PNG files to add assets to the product` while a drag of files is over the page. It takes no pointer events. `contained` draws it in the frame of the parent, for a specimen.
- `TextArea` (`invalid` and each native `textarea` prop): the multi-line text control, with the same behavior as `TextInput`. A person can drag its height and not its width.
- `Checkbox` (`checked`, `onChange`, `children`, and each native `input` prop except `type`): a native checkbox that the catalog draws, with the label in `children`. `onChange` gets the other boolean. The box shows `checked` until the caller gives a new value.
- `PromptBox` (`label`, `onSend`, `onStop`, `defaultValue`, `working`, `disabled`, `disabledReason`, `placeholder`, `minLines`, `maxLines`): a text area with a hint line and one button. It holds its text from `defaultValue`. Enter or `Make a wish` reports `onSend` with the text. Shift+Enter makes a new line. The text area grows from `minLines` (3) to `maxLines` (8) lines. While `working` is true, the text is read-only, `Stop` reports `onStop`, and focus moves between the text and `Stop`. `disabled` wins over `working` and shows `disabledReason` in the hint line. At the end of the work, the box becomes empty only when it reported `onSend` for this work and did not report `onStop` after it. In each other case, the text stays. A change of the text while `working` is false clears the record of the send.
- `Panel` (`title`, `headerEnd`, `footer`, `children`): a `surface` box with a body. The header shows when the panel has a `title` (a heading 2, cut with an ellipsis) or `headerEnd`. The footer puts its content at the end of the line and wraps it.
- `Quote` (`cite`, `children`): italic text with an `accent` bar. `cite` is the optional source below the text.
- `ViewError` (`file`, `message`): the error state of one view that cannot be drawn. A group with the title `The view <file> cannot be drawn.` as its name, around a `Callout` of the variant `danger`. It shows the first line of `message`, cut at 300 characters with `…`, in the mono typeface. It has no live region and no control.
- `SpiritAside` (`children`): a remark of Wishem with a `spirit` bar and tint. It starts with `Wishem:`.
- `MakerLine` (`children`): one text of the designer in the mono typeface. The component draws `> ` before it.
- `SpiritLine` (`children`): one text of Wishem in `spirit-text`.
- `Callout` (`variant`, `title`, `children`, `fill`): `variant` is `success`, `warning`, `danger`, or `info`. The optional bold `title` comes before the content. `fill` lets the content shrink and scroll in a flex column of fixed height.
- `Badge` (`variant`, `children`): a pill on one line. `variant` is `neutral` (default), `maker`, `spirit`, `accent`, `success`, `warning`, `danger`, or `info`.
- `WishTurn` (`wish`, `status`, `tools`, `changes`, `reply`, `answer`, `problem`, `undone`, `requests`, `approval`): one wish and its state. The wish shows as a `MakerLine`, with the badges `Stopped` (`warning`) and `Undone` (`neutral`). While `status` is `running` or `stopping`, it shows `Starting the agent.` with no tool, or the list `Tool calls` (the last name in `spirit-text`). After the wish, it shows the `answer` (the text, each change with the badge `game` or `workbench`, and `Assumptions`), or the `reply` and the line `The agent did not tag its changes.` when the wish has changes. A stopped wish shows the line of the changes that stay. A failed wish shows the callout `The wish failed`. Each text goes into the element as a string child. The component makes no element, link, or style from a text. While a request of `requests` waits, the header shows the badge `Waiting for you` (`warning`) and a `PackageApproval` with `approval` shows below the tool calls. Each other request shows one line in `text-small` `fg-muted`: `Allowed:`, `Denied:`, `No answer in 10 minutes:`, or `Not answered:` (for `stopped`), then `<name> <version> (<side>).`
- `PackageApproval` (`request`, `answering`, `disabledReason`, `problem`, `onAllow`, `onDeny`): the warning callout `Add <name> to the <side>?` with the terms `Version`, `Range` (the range that goes into `package.json`), `Size`, `Dependencies`, and `Install script`, the maker button `Allow`, and the neutral button `Deny`. `formatSize` writes the size (`<n> bytes`, `<n.n> kB`, `<n.n> MB`, or `Unknown` for `null`). With `installScript`, the term shows the badge `Install script` (`warning`) and the text `The workbench installs it with no install script, so it can fail.`, else `None in the package`. While `answering`, or with `disabledReason`, both buttons are disabled (`aria-disabled`, still in the tab order) and the reason shows below them. `problem` shows below the buttons in `text-danger-text`. The wrapper is a polite live region, and the component moves no focus. Each text goes into the element as a string child.
- `UndoCheck` (`items`, `busy`, `onUndoAll`, `onCancel`): the warning callout `The undo also removes later changes`. It shows each item one time, the notes of `copyNotes` (`@thrashplay/wishem-agent/wishes`), the neutral button `Cancel`, and the danger button `Undo all` (loading while `busy`). The items and the notes scroll; the title and the buttons stay in view. It moves no focus.
- `Dock` (`tabs`, `selected`, `onSelect`): the frame below the main area. It has the tab list `Dock`, with the label and the optional content `after` of each tab, and a panel for each tab. Each panel stays mounted. The frame has the top border, the surface, and the maximum height `--dock-max-height`.
- `ProblemCounts` (`errors`, `warnings`): two `Badge`s with the counts. A count of 0 has the neutral role.
- `ProblemsPanel` (`problems`, `limit`): the table `Problems` of the problems in the order of `orderProblems`, and the limit line. `limit` is 100 by default.
- `WishDock` (`turns`, `working`, `disabledReason`, `sendLine`, `canUndo`, `undoBusy`, `undoLine`, `check`, `boxKey`, `draft`, `minLines`, `onSend`, `onStop`, `onUndo`): the region `Wishes`. It has a header with the button `Undo last wish`, the log `Conversation` (`tabIndex` 0, scrolled to the newest turn), the optional `UndoCheck`, and a `PromptBox` of `minLines` (2) to 6 lines. The header and the prompt box keep their size. It is the panel of the tab `Wishes` of the `Dock`, with no border and no surface of its own. The log takes the rest of the height that the `Dock` gives (maximum `--dock-max-height`, `min(26rem, 50vh)`) and scrolls. An open `UndoCheck` replaces the log: the log stays mounted and hidden, and the items of the check scroll (a group `Later changes` with `tabIndex` 0) while its title, `Cancel`, and `Undo all` stay in view. `sendLine` and `undoLine` show below the prompt box and below the header. A new `boxKey` remounts the prompt box with the text `draft` and moves focus to it. Focus moves to `Cancel` when `check` appears, and to `Undo last wish` (or to the prompt box when that button is disabled) when `check` goes away.
- `Divider` (`variant`): `plain` (default) fills the width. `accent` is 56 by 2 pixels.
- `FieldRow` (`field`, `value`, `options`, `groups`, `reference`, `assets`, `items`, `bytesUrl`, `imageStates`, `onChange`, `onListChange`, `onClear`, `initial`, `initialShowAll`): one field of a component, with a control for its type (text, number, check box, reference select, component select, asset select, reference list, asset list, the list of images of an `image-list` field, or the read-only list of a `component-list` field). `assets` and `bytesUrl` are the options of an `asset-list` field and the address of its images. For an `image-list` field, `assets` gives the text of each candidate, and `bytesUrl` gives the address of each image. `imageStates` sets the first state of the thumbnail of each image by hash, for the style guide. `groups` and `reference` are the options and the state of a `component` field (`componentFieldView` gives them) or of an `asset` field (`assetFieldView` gives them). It sends the value with `onChange`, or a change of a list with `onListChange`, and shows the phase: saved, saving, or not saved with a reason. `initial` sets the first phase, for the style guide and the tests. `initialShowAll` sets the first state of a long list to "all items shown", for the style guide and the tests. `items` has the lines of a `component-list` field (`componentListView` gives them): the ID of each item, and the text of each item that has a target.
- `LongListLine` (`id`, `count`, `shown`, `open`, `label`, `openText`, `onToggle`, `onFocusLost`): the line above a long list, with the count text and the quiet button `Show all <count>` or `openText` (default `Show the last 8`). The list has the ID `<id>-items`.
- `EntityList` (`items`, `selected`, `onSelect`, `onCreate`, `initialCreate`, `filterRef`, `initialFilter`, `actions`, `duplicateError`, `menuOpen`): the list of entities, with a filter box `Filter entities` below the title row. The rows are the items whose `terms` (default: the name and the ID) hold the text, case-blind. While the text is not empty, the count is `<shown> of <total>`, and a list with no match shows `No entity matches the filter.`. `filterRef` is the ref of the box. `initialFilter` sets the first text, for the style guide and the tests. Each item shows a name, the badge `Disabled` when `enabled` is `false`, the badge `Script error` (variant `danger`) when `scriptError` is `true`, the badge `Script waits` (variant `warning`) when `scriptWaits` is `true`, and a short ID. The selected item has a bar at the start edge. Each row is in the `Menu` of `@thrashplay/wishem-ui` with the name `Actions of <name> <short ID>` and the items `Duplicate` (`Ctrl+D`), `Remove` (`Delete`), and `Add component`. A right click, Shift+F10, and the menu key select the row and open the menu. An item calls `actions.duplicate`, `actions.remove`, or `actions.addComponent` with the ID. With no `actions`, the menu is disabled, and Delete and Ctrl+D do nothing. `menuOpen` holds the menu of one row open, for the style guide. With the focus on a row, ArrowDown, ArrowUp, Home, and End select and focus a shown row with no wrap, Delete calls `actions.remove`, and Ctrl+D calls `actions.duplicate` and prevents the default action. Each other key keeps its action, and a key in a different place of the page is not changed.
- `ListFilter` (`label`, `value`, `onChange`, `status`, `inputRef`): the filter box of a list. It has a search box (`TextInput`, type `search`) with `label` as its name and placeholder, the button `Clear filter` (variant `quiet`) while `value` is not empty, and a status region (`role='status'`, class `sr-only`) with `status`. The button clears the text and moves the focus to the box. Escape in the box with text clears it and stops the event.
- `EntityInspector` (`entity`, `options`, `onChange`, `onClear`, `onSetEntityEnabled`, `onSetComponentEnabled`, `initialFlag`, `fault`, `waits`, `bytesUrl`, `asset`): `waits` has the text of the callout `Script waits` by component ID. That callout is after the callout `Script error` and before the rows. `fault` has the `component` of a script fault and the `text` of its callout. The group of that component shows the callout `Script error` between the check box `Enabled` and the rows. `onSetEntityEnabled` gets the new flag, and `onSetComponentEnabled` gets the ID of the component and the new flag. With no function, the check boxes are disabled. `initialFlag` sets the first state of the check box of the entity, for the style guide. `onChange` gets the ID of the component, the field, and a `FieldChange` (`set-field`, `add-reference`, or `remove-reference`). The key `targetFields` of a component gives `groups` and `reference` for each `component` field and `asset` field, `assets` for each `asset-list` field, and `items` for each `component-list` field, by field ID. It shows the full ID and the components of one entity, each with a `FieldRow` for each field. With `asset`, it shows the inspector of an asset: the heading is the label of the asset, the `AssetHeader` follows the full ID, the `PixelView` follows the header, the check box is named `Asset enabled`, and no callout `Script error` or `Script waits` shows. With no `entity`, it shows "Select an entity or an asset to change it."
- `ProductPanel` (`model`, `selected`, `onSelect`, `selectedAsset`, `onSelectAsset`, `assetEntry`, `onChange`, `onClear`, `fault`, `waiting`, `bytesUrl`, `imports`): `waiting` has the `componentType` of each script that waits, and the `text` of its callout. The list marks each entity with a component of that type, and the inspector shows the callout in the group of that component. `bytesUrl` gives the address of the bytes of a hash for the thumbnails. `imports` has the props of `ImportControls`. `fault` has the `entity` and the `component` of a script fault, and the `text` of the callout. The list and the inspector of the entities of a model. It makes the names and the options from the model, and it sends a `ProductChange` with `onChange`: the operation `set-field` with a `SetFieldPayload`, or `add-reference` or `remove-reference` with a `ReferencePayload`, or `set-entity-enabled`, `set-component-enabled`, or `set-asset-enabled` with the payload of the flag. `selectedAsset` and `onSelectAsset` are the selected asset and the selection of an asset (the list and the inspector show it); `assetEntry` is the byte entry of its picture. `onClear` sends a `ClearFieldPayload`. `ProductTool` sends `product/<operation>`. Ctrl+F (Cmd+F on macOS), with the focus anywhere in the panel, prevents the default action, puts the focus in the box `Filter entities`, and selects its text. With no box (no entity), the key does nothing.

### Rules for the props of a component

- A component does not accept `className` or `style`. `Native<'button'>` in `../ui/src/components/native.ts` gives the native props of an element with no `className` and no `style`.
- A component with variants selects the variant with a `variant` prop that has a fixed set of names.
- A control and a button pass each other native attribute to their element.
- A control that holds no value reports a change to its caller and shows the value that the caller gives.

### A popup is in the theme scope of its control

A popup draws itself in the element of the nearest `ThemeScope`. The hook `useThemeScopeElement` gives that element, or `null` when there is no scope. The popup then has the token values of the scope, the screenshot of the scope shows it, and axe checks it. A later popup follows the same rule.

A new component goes in the Components section of the style guide, in each of its states, in the same change. Each group of components is one file in `src/style-guide/sections/components/`. The helpers `Specimen`, `Forced`, and `StateMatrix` in `src/style-guide/` draw the specimens. The section shows the real component. It adds a screenshot test and an accessibility test for each theme. Take the new baselines from the failed checks (see "Update the baselines").

A state that a person uses has a row in `src/components/state-contrast.test.ts`. The row gives the foreground and the background of the text. The test calculates the contrast ratio from `tokens.css` in each theme. It fails when the ratio is less than 4.5, and it names the state and the theme. The `Section` of the style guide has the prop `stacked`, which draws the two scopes one above the other. The components section uses it.

The components section holds `SpecimenGroup` elements. Each group has the test id `components-<group>-<theme>`, its own screenshot test, and its own accessibility test. The groups are `forms`, `panels`, `product`, `assets`, `long-lists`, `run`, `tabs`, `type-panel`, `packages`, `secrets`, `wish-box`, `views`, and `undo-bar`. A new specimen goes in a group, or in a new group when the group is about 10000 pixels high.

### Add a token

1. Add the custom property to `../ui/src/styles/tokens.css`. Write the value one time.
2. Add the name to a group in `src/tokens.ts`.
3. For a color role, add `--color-<name>: var(--<name>);` to `../ui/src/styles/theme.css`.
4. Run `pnpm test --filter @thrashplay/wishem-workbench-app`. The tests check that the two files have the same names. They also check the contrast rules of the specification.
5. Take the new baselines from the failed checks (see "Update the baselines"). The style guide shows the new token with no other change.

## Fonts

The fonts come from the `@fontsource` packages, Latin subset only: Bricolage Grotesque (variable), Inter (variable, normal and italic), and JetBrains Mono (weights 400 and 500). `../ui/src/styles/theme.css` declares them.
