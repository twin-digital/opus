# Design

## Context

See `proposal.md` for the reason. The marker issue #839 gives the **Agreed** rule "no network, no file, no secret" and the **Proposed** form of a script. Issue #911 gives the scope. Question #885 asked for the network part of the rule. The owner answered it on 2026-11-30 (D2).

This change builds on #843 (scripts in the product construct, PR #884), #844 (the reload, PR #890), #845 (the workbench scripts and the workbench script process, PR #893), #895 (the assets), and #896 (the byte storage, PR #908). All are on `main`. Their archives are in `openspec/changes/archive/`. Each name in this file is the name of the code of `main` (commit `f25dfe11`). That commit holds #925, #926 (PR #931), the fix of #959 (PR #964), #978 (PR #981), and Node.js 26 as the minimum version of the repository (#977, PR #982). "Changes of the same files" gives each shared file.

These are the facts of `main` that shape the design.

- `construct-manager/src/product-construct-process.ts` is the product construct process. `childProcessLauncher` forks `dist/product-construct-process.js` with `scriptProcessOptions(productScripts, { link: true })`, starts a reaper for it, and sends `start`. The process loads the set with `loadScriptSet`, makes the hub with `createProductHub({ model, library, running, bytes, stepMs })` (`[time, bytes?, update, store]`), calls `hub.start()`, attaches the scripts port with `attachScriptsWithLines`, starts `watchProductScripts`, serves the link over the IPC channel, and sends `ready`. On `serve` it serves the link on a port (`serveHub`) and starts the clock. The same file answers `check-scripts` for `checkProductScripts`.
- `construct-manager/src/script-process.ts`: `scriptProcessOptions(folder, { link, nodeVersion, platform, env, packageJson })` gives `--permission`, one `--allow-fs-read=<real path>` for the folder of `construct-manager` and of each package of the closure of its `dependencies` (and, for a package with no `dependencies` field in a `node_modules` folder, that `node_modules` folder), one for the real scripts folder, and `--allow-net` only for `link: true` on a major version of 25 or more. The flag list is a function of `nodeVersion`, and the repository supports only Node.js 26 and later. The environment is empty (on Windows, only `SystemRoot`).
- In the checkout, each granted package folder holds `node_modules/` with the links of pnpm. Node.js checks the path that a script gives, not the real path, so a script reads each linked package through them, for example `construct-manager/node_modules/@thrashplay/wishem-sample-product/model/state.json`. In the installed workbench, the whole `node_modules` folder of the workbench is a read path.
- `construct-manager/src/script-host/`: `startScriptHost({ folder, targets, callTimeoutMs, startTimeoutMs, onLine, holdStart, byteIndex, quietMs, warnEvery, nodeVersion, platform })` forks `dist/script-host/process.js` from the bridge worker `dist/script-host/worker.js` with `scriptProcessOptions(folder, { link: false })`. `createUpdateProxy` (`proxy.ts`) makes one synchronous call for each input (`callSync` of `call-sync.ts`, `Atomics.wait` and `receiveMessageOnPort`), keeps the answers for a replay after a failure, and has the texts of the workbench (`The workbench script process did not answer in <n> seconds.`). `attachScriptHost(hub, host, { onLine, onScan, holdScriptsStart })` (`attach.ts`) attaches the scripts port, prints the lines with the prefix `wishem: `, prints one line for each write of a handler (with ` in the <store>` for a write into a different store) and one line for each refusal, and prints `the workbench scripts stopped: …` when the host goes down. The worker inherits the standard error of the script process, so an uncaught error of a script is in the terminal. `startScriptHost` listens for the end of the script process only after `ready`, and `attachScriptHost` does not read `host.state`. The bridge relays only the first answer with the `id` of the pending call. `host.ts` sorts each other message by its `type` and ignores an unknown `type`. The messages are in `protocol.ts`.
- `construct-manager/src/script-host/process.ts` replaces `console.log`, `console.info`, `console.warn`, `console.error`, and `console.debug` with `line` messages, loads the folder with `loadScriptSet`, runs `createUpdateSubsystem({ store, library, targets, invalidReference: 'refuse', byteIndex })`, sends `ready`, and starts `watchProductScripts` with a port adapter. It reads the request parts `store`, `time`, `bytes`, `product`, and `product-bytes`.
- `construct-manager/src/reaper.ts`: `startReaper(childPid)` spawns a detached `node -e <code> <parent> <child>` with no permission model. `childProcessLauncher`, `checkProductScripts`, the bridge worker, and `run.mjs` of a product build use it.
- `construct-manager/src/watch-product-scripts.ts`: `watchProductScripts(folder, port, current, options)` uses only `port.reload(set)` and `port.reloadFailed(message)` of `ScriptsPort`. `launchers.ts` (`inProcessLauncher`), `product-construct-process.ts`, and `script-host/process.ts` import it.
- `construct-manager` builds with `tsc` (no bundle). Each test with a real child forks a built file of `dist/`.
- `product-build`: `wishem build` bundles `construct.mjs` with Vite (`runConfig({ entry: 'construct', productScripts })`). The virtual module `virtual:wishem-product-scripts` puts the code of each script into `construct.mjs`. `run.mjs` starts `construct.mjs` with `constructProcessOptions(buildFolder)`: `--permission`, `--allow-fs-read=<build folder>`, and `--allow-net` on a major version of 25 or more. `run.mjs` accepts Node.js 24 and later (`src/run/node-version.ts`). `construct.mjs` checks the bundled sources with `checkScripts(sources)` and runs the hub with `startProductProcess`. The module check (`src/build/module-check.ts`) permits only `product-construct`, `ids`, and `reaper` of `construct-manager`.
- `@twin-digital/tsdown-config` gives a bundle config whose `noExternal` inlines each package. A package gets it with the `tsdown` dev dependency and `pnpm sync` (the feature `bundle` of `.repo-kit.yml`); `tsdown.config.d/*.ts` overrides keys. `tsdown` is in the catalog.
- The contract of a script (`scripts/README.md`): a code file imports types with `import type`, and a value import of a helper file of the folder uses the `.ts` path. No script of the repository imports a value of a package.
- CI and the machine run Node.js 26 (`.nvmrc`, `engines`). These probes ran on Node.js 26.13.1 on 2026-11-30 (`.superpowers/probe/n26/` of the worktree of the plan):
  - **The network with `--permission` and no `--allow-net`.** Each call of a connection returns, and the denial comes later. `net.connect` (TCP and a Unix socket), `tls.connect`, `http.get`, `https.get`, `http2.connect`, `dgram.send`, and `dgram.bind` give an `error` event with the code `ERR_ACCESS_DENIED` (`connect ERR_ACCESS_DENIED Access to this API has been restricted. Use --allow-net to manage permissions.`). `dns.lookup` and `dns.resolve4` give the code in their callback. `fetch` rejects with a `cause` with the code. `WebSocket` gives an `error` event. The servers of the test got no connection and no datagram. `process.binding('tcp_wrap')` and `inspector.open` throw `ERR_ACCESS_DENIED`.
  - A server opens no port (`.superpowers/probe/fix/rd/listen.mjs`, for `net`, `http`, `https`, `http2`, and `tls`). `listen` with no host, or with a path, throws `ERR_ACCESS_DENIED` from the call, with or without a listener of `error`, and the process continues. `listen` with the IP address of a host (for example `127.0.0.1` or `0.0.0.0`) returns, and then an uncaught error ends the process with exit code 1, also with a listener of `error`. `listen` with `localhost` and `bind` of a UDP socket give an `error` event. An `error` event with no listener and a `fetch` rejection with no handler end the process with exit code 1, and the standard error holds `ERR_ACCESS_DENIED`.
  - With `--allow-net`, each call succeeds, and the standard error holds `ExperimentalWarning: The flag --allow-net is under experimental phase.` With no `--allow-net`, the standard error is empty.
  - A top-level `await` of a `.ts` code file gives the code of a denial to a synchronous handler: `{"net":"ERR_ACCESS_DENIED","fetch":"ERR_ACCESS_DENIED"}`. With `--allow-net` both codes are `ECONNREFUSED`.
  - `process.kill`, `process._kill`, `os.setPriority`, and `process._debugProcess` on the parent succeed under `--permission`. After `process._debugProcess`, the parent prints `Debugger listening on ws://127.0.0.1:9229/…`. With `--disable-sigusr1` on the parent, it prints nothing and continues.
  - `fs.writeSync` to the file descriptor 3 gives the parent a `message` event, the same as a `process.send` call.
  - `fs.readFileSync` of a symbolic link in a read path gives the content of the file outside the read path.
  - A child with the flags of D4 and `env: {}`, forked from a worker as the bridge does, runs with `process.env` `{}` and `process.permission.has('net')` `false`, and prints nothing to the standard error. It also runs when `NODE_OPTIONS` of the parent is `--experimental-transform-types`. A child that inherits that variable ends with exit code 9.
  - A process with read paths for the `dist` folder and the `package.json` of each package (no `node_modules` folder) could not import `dist/index.js` of `construct-manager`: `ERR_ACCESS_DENIED`, exit code 1. Thus read paths with no `node_modules` folder need a bundle. With a read path for the package folder, the same process read a file of a different package through the link of pnpm. With the read paths of a bundle, that read gave `ERR_ACCESS_DENIED`.
  - A process with `--permission` and read paths for one entry file and one scripts folder imported a `.ts` file of the scripts folder (type stripping, with no read path for a `package.json`).
- The permission model of Node.js 26.13.1 does not limit `node:sqlite` (`.superpowers/probe/fix/rd/sqlite.mjs`). With `--permission` and no read path, `DatabaseSync` wrote a file outside the read paths. With `--no-experimental-sqlite`, a static import, a dynamic import, an import from a `data:` module, `require`, and `module._load` give `ERR_UNKNOWN_BUILTIN_MODULE`, and `process.getBuiltinModule('node:sqlite')` gives `undefined`. `v8.setFlagsFromString('--experimental-sqlite')` and a change of `process.execArgv` do not give the module back. The flag prints no warning.
- A probe of each module of `module.builtinModules` of 26.13.1 (`.superpowers/probe/fix/`) found three more calls that reach a file outside the read paths. `process.report` with `reportOnFatalError` and a `directory` writes a report of a fatal error. `v8.setFlagsFromString('--redirect-code-traces-to=<path>')` lets V8 write a trace file. `tls.getCACertificates('system')` reads the PEM files of `SSL_CERT_FILE` and `SSL_CERT_DIR`. The process guard of D6 closes them. Each other module is denied or acts only in its own process, with the limits of "Risks" (the existence of a `package.json`, a core file, and the data of `node:os`).
- A replaced property of a built-in module needs two steps (`.superpowers/probe/fix/rd/guard.mjs`). Without `module.syncBuiltinESMExports()`, a named import and a namespace import of `node:os` and `node:v8` gave the native functions. With a writable and configurable property, an assignment, a definition, and a deletion by a script succeeded. With a non-writable and non-configurable property and the synchronization as the last step, each form gave the guard, each of the three changes threw a `TypeError`, and a call of `syncBuiltinESMExports` by the script changed nothing.
- The open issues of the type `Bug` with the label `app:wishem` are #941, #943, and #979 (checked on 2026-11-30). #979 is about the message for a name that is not in the prop map, which is in no file of this change. "Issues of the same files" gives what this change does with the others.

## Goals / Non-Goals

**Goals:**

- The isolation that #911 asks for: the handlers of each product construct run in a script process with no link and no network, as the workbench script process of #845 does for the workbench.
- The same isolation for each other process that runs a script: the workbench script process, the script process of a product build, and the check.
- A test for each break of #911 (the network, a file out of the read paths, the IPC descriptor, `process._debugProcess()`) that fails when its part of the isolation is removed.
- The answer of the owner to Question #885 (D2): the permission model of Node.js 26 denies the network to each script process.
- The behavior of `main` for the events, the order, the fault, the reload, the lines, and the records of a product construct.

**Non-Goals:**

- A boundary against malicious code. The permission model of Node.js does not protect against malicious code (Node.js documentation, and the answer of the owner to #885), and this change does not make it do so. "Risks" gives the limits that stay.
- An operating system sandbox (option 3 of #885). The scripts that the agent writes (#870) can still need one (D2).
- Node.js 24 and Node.js 25. Node.js 26 is the minimum version of the repository (#977).
- A check that a forged, well-formed answer of a script process writes only the fields of its own component. D8 gives the reason, and #913 keeps the open part.
- The sample construct of `three-renderers`, of `pixi-page`, and of `renderer-godot`, and `inProcessLauncher`. They run the fixed scripts of the repository in their own process for a demo or a test. No designer and no agent writes those scripts.
- A restart of a failed product script process. The product construct fails, and the designer presses Stop and Run.
- A value import of a package from a script. The contract of a script does not permit it.
- Scripts from a wish (#870).

## What this change takes from #843, #844, #845, and #896

| Interface (file)                                                                                                               | Use in this change                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `startScriptHost`, `ScriptHostOptions`, `ScriptHost` (`construct-manager/src/script-host/host.ts`)                             | D2, D9: the product construct process starts one host; the options `kind`, `files`, and `watch` are new |
| `createUpdateProxy`, `UpdateProxyOptions` (`script-host/proxy.ts`)                                                             | D9: the texts of `kind`; D8: the check of each answer                                                   |
| `startBridge`, `callSync`, `CallResult` (`script-host/call-sync.ts`) and the bridge worker (`script-host/worker.ts`)           | D3: the worker moves into the bundle; `startBridge` gets the path of the worker                         |
| `attachScriptHost`, `AttachScriptHostOptions` (`script-host/attach.ts`)                                                        | D9: the options `prefix`, `writeLines`, and `onDown`                                                    |
| `HostRequest`, `HostReply`, `HostScan`, `HostState`, `ApplyRequest` (`script-host/protocol.ts`)                                | D3: the protocol moves into the bundle; D8: `isHostReply`                                               |
| The script process (`script-host/process.ts`)                                                                                  | D3: it moves into the bundle; D6: the process guard runs first; D10: the mode `check`                   |
| `scriptProcessOptions` (`construct-manager/src/script-process.ts`)                                                             | D4: new read paths and flags                                                                            |
| `startReaper` (`construct-manager/src/reaper.ts`)                                                                              | D3: it moves into the bundle package; `construct-manager` exports it again                              |
| `watchProductScripts`, `ScriptsScan`, `WatchProductScriptsOptions` (`construct-manager/src/watch-product-scripts.ts`)          | D3: it moves to `scripts/node`                                                                          |
| `createProductHub`, `ProductHubOptions`, `faultLine`, `startProductClock` (`construct-manager/src/product-construct.ts`)       | D9: the option `update` (the proxy in place of `createUpdate`)                                          |
| `childProcessLauncher`, `checkProductScripts` (`construct-manager/src/launchers.ts`)                                           | D9, D10                                                                                                 |
| `createUpdateSubsystem`, `createWritesStore`, `createScriptLibrary`, `ScriptsPort` (`update`)                                  | D9: the product construct process uses `createWritesStore` with the proxy                               |
| `loadScriptSet`, `loadScripts`, `readScriptSources`, `readScriptDigests`, `watchScripts` (`scripts/src/node.ts`)               | D7: the check of the links; D3: `watchProductScripts` joins them                                        |
| `runConfig`, `productScriptsPlugin`, `findWorkbenchModule`, `constructProcessOptions`, `startProductProcess` (`product-build`) | D11                                                                                                     |
| `ByteIndexPart`, the part `bytes` of a product construct (#896)                                                                | D9: the call holds the part `bytes`; the host gets `byteIndex: 'bytes'`                                 |
| `Model.assets` (#895)                                                                                                          | Each model literal of a test or a fixture of this change holds `assets: []`                             |

## Approaches

Four ways to isolate the handlers of a product construct were considered.

1. **The permission model in the product construct process.** Rejected: the process serves the link, so it needs `--allow-net`, and a script then has the network. A script can also call `process._debugProcess()` on the workbench process, which has no permission model.
2. **A script process with no link, and an update proxy in the product construct process (selected).** It is the design of #845 for the workbench, so one script host serves the two constructs. The script process gets no `--allow-net`, so it has no network. The product construct process runs no script, so it needs no permission model and can start the script process.
3. **An operating system sandbox (a network namespace) for each product construct process.** Rejected for this change: it works only on Linux, and it needs privileges or a tool on the computer of the end user. It is option 3 of #885, and the owner selected options 2 and 4 (D2).
4. **A `node:vm` context for each script in the product construct process.** Rejected: a context is not a boundary in Node.js, and the process still serves the link.

Two ways to make the read paths small were considered.

1. **A self-contained bundle of the script process (selected).** The read paths are the folder of the bundle, its `package.json`, and the scripts folder. No read path holds a link of pnpm.
2. **Exact read paths for the `dist` folder and the `package.json` of each package.** Rejected: the probe in "Context" shows that the resolution of a package goes through `node_modules`, so the process cannot start with these read paths, and a read path of `node_modules` gives back the links.

## Decisions

D2 is the answer of the owner to #885. Each other decision here is a decision of the planner. None is **Agreed**. The **Agreed** items of #839 bind each decision.

### D1. The product script process

The product construct process starts one script host (`startScriptHost` with `kind: 'product'`) when it has product scripts. Its hub is `[time, bytes?, host.update, createWritesStore(store)]` (`createProductHub` with the option `update`). The script process runs the update subsystem of `@thrashplay/wishem-update`, as for the workbench. Each call holds the parts `update`, `store`, `time`, and `bytes` when they exist, and no other part (#845, D3). The product construct process imports no script. It serves the link over IPC and on its port. With no product scripts, the product construct process starts no host, and `createProductHub` uses `createUpdate` with no script.

- Alternative: the construct manager in the workbench process starts the product script process and gives its channel to the product construct process. Rejected: the call must be synchronous in the process of the hub, and a channel of a different parent cannot do that.

### D2. The network part of the rule: the answer of the owner to Question #885

The owner answered #885 on 2026-11-30: option 2 with option 4, and Node.js 26 is the minimum version of Node.js for the repository (#977). Each script runs in a script process that serves no link and gets no `--allow-net`. The permission model of Node.js 26 denies the network to that process. The plan has no network guard and no flag list for an earlier version of Node.js. A product build needs Node.js 26 too. This is a decision of the lead that follows from the answer to #885: Node.js 26 is the minimum version of the repository (#977), and the isolation of the scripts is tested only on it.

The answer has a limit, and the plan keeps it: the permission model does not protect against malicious code. The isolation of the scripts that the agent writes (#870) can still need an operating system sandbox. The READMEs say so.

### D3. The package `script-process` holds the bundle

A new private package `@thrashplay/wishem-script-process` (folder `nodejs/wishem/script-process`) holds the code that runs in a script process, and the bridge worker:

- `src/process.ts`: the entry of a script process (the code of `construct-manager/src/script-host/process.ts`, moved). It installs the process guard of D6 before it handles a message.
- `src/guard.ts`: the process guard.
- `src/bridge.ts`: the bridge worker (the code of `construct-manager/src/script-host/worker.ts`, moved).
- `src/reaper.ts`: `startReaper` (moved from `construct-manager`).
- `src/protocol.ts`: the messages (moved from `construct-manager`), the messages of the bridge (`FromWorker`, `ToWorker`, `WorkerInput`, moved from `call-sync.ts`), and `isHostReply` (D8).
- `src/index.ts`: `scriptProcessFiles()`.

The package has the dev dependency `tsdown`, so `pnpm sync` gives it the managed `tsdown.config.ts`. `tsdown.config.d/10-entries.ts` sets `entry` to these six files. The base config inlines each package, so each file of `dist/` imports only `node:*` modules and files of `dist/` (a test checks it, Task 2). Its `dependencies` are `core`, `hub`, `scripts`, and `update`, so turbo builds them first and the package view shows the arrows. The turbo task `build` does not list `tsdown.config.d/` as an input, so the package has `turbo.json` with `{ "extends": ["//"], "tasks": { "build": { "inputs": ["$TURBO_DEFAULT$", "tsdown.config.d/**"] } } }`, and a change of an entry file changes the hash of the build. It has no dependency on `construct-manager`, so the two packages make no cycle: `construct-manager` depends on `script-process`.

`construct-manager` keeps the parts that run in a trusted process: `startScriptHost`, `startBridge` (with the path of the worker as an option), the proxy, and `attachScriptHost`. `src/reaper.ts` of `construct-manager` exports `startReaper` of `@thrashplay/wishem-script-process/reaper` again, so `run.mjs` and the module check keep their import. `src/script-host/protocol.ts` exports the types of `@thrashplay/wishem-script-process/protocol` again.

`watchProductScripts`, `ScriptsScan`, and `WatchProductScriptsOptions` move to `@thrashplay/wishem-scripts/node` (`src/watch-product-scripts.ts`). The parameter `port` gets the structural type `ScriptSetTarget` (`reload(set)` and `reloadFailed(message)`), which `ScriptsPort` of `update` satisfies, so `scripts` does not depend on `update`. `construct-manager/node` exports them again.

- Alternative: the bundle in `construct-manager`. Rejected: the `bundle` feature of repo-kit (the managed `tsdown.config.ts`) gives one bundle config for one package, and `construct-manager` builds with `tsc` and exports the trusted code of the host. A read path for its `dist/` would give that code to a script. A package of its own gives read paths of the bundle only.
- Alternative: `watchProductScripts` in `script-process`, imported by `construct-manager`. Rejected: the root entry of `script-process` is a bundle, so `inProcessLauncher` would get a second copy of `loadScriptSet`, with its own import tokens.

### D4. The flags of each process

| Process                                          | Flags                                                                                                                       |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Each script process                              | `--permission`, `--disable-sigusr1`, `--no-experimental-sqlite`, `--allow-fs-read=<path>` for each read path; no other flag |
| The product construct process                    | `--disable-sigusr1`                                                                                                         |
| The construct process `construct.mjs` of a build | `--disable-sigusr1` (and `--import=<preload>` for a test)                                                                   |
| The workbench process, `run.mjs`, the reaper     | No change                                                                                                                   |

The read paths of a script process are `ScriptProcessFiles.readPaths` and the real path of the scripts folder. In the checkout and in the installed workbench, `scriptProcessFiles()` gives the real paths of `dist/` and `package.json` of `script-process`. The `package.json` gives the type `module` to the `.js` files of `dist/`. In a product build, the read paths are `<build>/script-host` (with its own `package.json`) and `<build>/scripts`. The environment of each process in the table is empty, except `SystemRoot` on Windows.

No flag depends on the version of Node.js, so the option `nodeVersion` of `scriptProcessOptions`, `startScriptHost`, and `constructProcessOptions` is removed.

**`NODE_OPTIONS`.** The bridge worker, `childProcessLauncher`, `checkProductScripts`, and `run.mjs` give the environment as an explicit value, so a script process and a product construct process do not inherit `NODE_OPTIONS`. Without this rule, a value that Node.js 26 refuses (for example `--experimental-transform-types`) ends the child with exit code 9, and `--import` or `--allow-net` in the variable changes the process. Tests keep the rule (Task 3). The reaper inherits the environment of its parent. In production it runs the same executable as the parent, which accepted the same variable. A test that sets a refused `NODE_OPTIONS` in its own process has no reaper, so it ends its script process in `afterEach`.

**The database module.** The permission model does not limit `node:sqlite`: a database, `ATTACH`, `VACUUM INTO`, and `backup` read and write files outside the read paths. `--no-experimental-sqlite` removes the module from each form of import, from `require`, and from `process.getBuiltinModule`. Thus the process fails closed. No script needs the module.

**Warnings.** `--permission`, `--disable-sigusr1`, and `--no-experimental-sqlite` print no warning on Node.js 26. Only `--allow-net` prints an `ExperimentalWarning`, and no process of this change gets it. Thus no process gets `--disable-warning=ExperimentalWarning`, and the filters of that warning in the tests of `product-build` are removed (Task 12).

The product construct process and the construct process of a build lose the permission model, because they run no script (D1, D11). A permission model with `--allow-child-process` and `--allow-worker`, which they need to start the script process, gives no limit for the code of Wishem that they run, and Node.js does not apply it to the child process.

- Alternative: keep `--permission` with `--allow-child-process`, `--allow-worker`, and `--allow-net` on the product construct process. Rejected for the reason above.

### D5. The network: the permission model

The permission model of Node.js 26 denies each network call of a script process, because the process gets no `--allow-net` (the probes in "Context"). There is no network guard: a function that a script can replace is not stronger than the permission model, which also denies the internal handles.

The denial of a connection, of a name, and of a datagram is asynchronous. A script that handles the error of a call continues. An `error` event with no listener and a rejection of `fetch` with no handler end the script process with exit code 1. A server opens no port, and the author of a script sees one of three results. `listen` with no host or with a path throws `ERR_ACCESS_DENIED` from the call. This is a fault of the handler when the handler does not catch it, and the script process continues. `listen` with the IP address of a host ends the script process with exit code 1, also with a listener of `error`. `listen` with `localhost` and `bind` of a UDP socket give an `error` event. A script can add a listener of `uncaughtException` and keep its process after a denial. This gives it no network. Then the product construct is `failed`, or the workbench scripts stop, with `The <kind> script process ended with the exit code 1.` (D9, and #845 for the workbench). The standard error of the script process holds the stack with `ERR_ACCESS_DENIED`, and the terminal shows it. The answer of the call can come before or after the end of the process, so no test asserts the order.

Each guard and each limit of the isolation, with the result on Node.js 26:

| Part                                                                                                                                                       | On Node.js 26                                                                      | Decision                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------- |
| Network guard (the replacement of the functions of `net`, `tls`, `dgram`, `dns`, `http`, `https`, `http2`, and of `fetch`, `WebSocket`, and `EventSource`) | The permission model denies each call                                              | Not built                          |
| Process guard: `process.kill`, `process._kill`, `process._debugProcess`, `process._debugEnd`, `os.setPriority`                                             | Each call succeeds with the permission model                                       | Stays (D6)                         |
| `node:sqlite`                                                                                                                                              | It reads and writes files outside the read paths                                   | `--no-experimental-sqlite` (D4)    |
| `process.report`, `v8.setFlagsFromString`, `tls.getCACertificates`                                                                                         | They write a report, write a trace file, and read PEM files outside the read paths | Process guard (D6)                 |
| Each other module of `module.builtinModules` of 26.13.1                                                                                                    | It is denied, or it acts only in its own process                                   | Not built                          |
| Removal of `process.send` and `process.disconnect`                                                                                                         | The permission model does not limit the IPC channel                                | Stays (D6)                         |
| A guard of `inspector.open`                                                                                                                                | The permission model denies it                                                     | Not built                          |
| `--disable-sigusr1` of each script process, product construct process, and `construct.mjs`                                                                 | `SIGUSR1` starts the inspector without the flag                                    | Stays (D4)                         |
| The check of the links of the scripts folder                                                                                                               | A read through a symbolic link leaves the read path                                | Stays (D7)                         |
| `isHostReply`, and the limits of the text of a line                                                                                                        | A write to the file descriptor 3 reaches the parent                                | Stays (D8)                         |
| The flag list for each version of Node.js, the option `nodeVersion`, and each gate on the major version 25                                                 | One supported version                                                              | Not built, and removed from `main` |

- Alternative: keep the network guard as a second layer, so that a connection is a fault of the handler in place of the end of the process. Rejected: the owner asked to remove it, a script can go around it, and it hides the denial of the permission model from the tests.

### D6. The process guard and the IPC channel

`src/guard.ts` keeps `process.send.bind(process)` for the script process, and then replaces:

- `process.kill` and `process._kill` with a function that throws `ERR_ACCESS_DENIED` with `A script cannot send a signal to a process.`
- `process._debugProcess` and `process._debugEnd` with a function that throws `ERR_ACCESS_DENIED` with `A script cannot start an inspector.`
- `os.setPriority` with a function that throws `ERR_ACCESS_DENIED` with `A script cannot change a process.`
- `v8.setFlagsFromString` with a function that throws `ERR_ACCESS_DENIED` with `A script cannot change the flags of V8.`
- `tls.getCACertificates` with a function that throws `ERR_ACCESS_DENIED` with `A script cannot read the certificates of the computer.`
- `process.send`, `process.disconnect`, and `process.report` with `undefined`. `process.report` can write a report of a fatal error to any folder.

Each of these properties is non-writable and non-configurable, so a script cannot assign, define again, or delete it. The last step of the guard is `module.syncBuiltinESMExports()`. Without it, a named import and a namespace import of `node:process`, `node:os`, `node:v8`, and `node:tls` give the native function. With it, each form gives the guard: a member, a named import, a namespace import, `process.getBuiltinModule`, and `require`.

`process.channel` stays: it has no `send` method, and the receive of messages in the script process needs it. A probe on Node.js 26.13.1 (2026-11-30, `.superpowers/review/ipc-parent.mjs` with `ipc-child.mjs` and `ipc-child-nochan.mjs`) forks a child with `--permission` that keeps `process.send.bind(process)` and has a listener of `message`. With `process.send`, `process.disconnect`, and `process.channel` hidden, the child gets no message from its parent. With only `process.send` and `process.disconnect` hidden, `hello` and `bye` arrive and the child ends with exit code 0. The file descriptor 3 of the channel stays open, so a script can still write to it (D8).

`process.ts` sends each message through the kept function. The listener of `message` and `disconnect` of `process.ts` stays. A script can still exit the process (`process.exit`), which is a failure of the process (D9).

The product construct process and the construct process of a build start with `--disable-sigusr1` (D4). Thus a `SIGUSR1` from any source does not start their inspector. The workbench process is started by the designer, so it does not get the flag; the process guard is its only layer (Risks).

- Alternative: no IPC channel, and a pipe on standard input and output. Rejected: a pipe is an open file descriptor too, so a script can write to it in the same way.

### D7. A scripts folder holds no symbolic link

`loadScriptSet` and `loadScripts` of `scripts/node` walk the scripts folder with `lstat` before they read it, at each level, and fail with `ScriptError` `<path>: the scripts folder cannot hold a symbolic link.` for the first link in the order of the names. The scripts folder itself can be a link: `scriptProcessOptions` grants its real path. Thus a load at a start fails, and a reload gives `update/reload-failed` (#844). `checkProductScripts` and `wishem build` fail with the same message (`wishem: the product scripts are not correct: …`).

The permission model checks the path that a script gives. A link in a read path leads out of it (#911). With no link in the folder and a bundle with no link, no read path of a script process leads out of itself. The walk runs at each load (the start and each reload), not at each read. A link made between two loads works until the next scan reads the folder. A script has no write permission, so only the designer or the agent makes a link. The README of `scripts` says so.

- Alternative: grant each file of the folder in place of the folder. Rejected: a new helper file then needs a new process.

### D8. The checks of the messages of a script process

The process that starts a script process checks each message that it gets on the IPC channel with `isHostReply(message)` of `script-process/protocol`. The check accepts only the forms of `HostReply`, with each field of the right type, and for the answers `part` and `ready`, an `UpdatePart` with each key of the type of `update` (`begun`, `started`, `fault` with the optional `reference`, `missed`, `writes` with `set-field` or `clear-field` writes that hold `script` and the optional `store`, `version`, `digest`, `reloadError`). For the answer `refused`, each problem has the form of `InputProblem`. The proxy calls the check for each answer of a call, and `startScriptHost` calls it for each other message. A message that fails the check makes the host go down with `The <kind> script process sent a message that is not correct.`: the host kills the process, and the proxy applies no write of that message. This is the shape check that #913 asks for. The host stops the process in place of an ignore of the message: a script that forges a message is not correct, and an ignored answer leaves the call without an answer until its limit of 2 seconds.

Before `startScriptHost` gives the text of a `line` or `watch-line` message to `onLine`, it replaces each control character (U+0000 to U+001F except U+0009, and U+007F to U+009F) with `?`, and cuts the text to 2000 characters. Thus a script cannot write escape sequences to the terminal of the designer.

A script can still write a well-formed answer with the `id` of the pending call on the file descriptor 3, or change the update subsystem in its own process. Such an answer can write a field of a different component, which breaks the **Proposed** rule "A handler writes only the fields of its own component". It gives no network, no file, and no secret: the process that starts the script process opens no file and no connection because of a message, and the store checks each write. The READMEs say so. The check of the allowed writes stays open in #913: the text of a comment for #913 (or of a new issue) is in `.superpowers/issue-913-comment.md`, and "Follow-up" names it.

- Alternative: a check that each write of an answer names a component of the type of its script. Rejected for this change: the parent then needs the map of each version from the sidecars, which only the script process reads (#844, D10). #913 keeps the open part.
- Alternative: a secret key for each answer. Rejected: a script runs in the same process as the code that makes the answer, so it can change that code.

### D9. The product construct process with a script host

The start of the product construct process with `productScripts`:

1. `startScriptHost({ folder, kind: 'product', files: scriptProcessFiles(), byteIndex: 'bytes' (with bytes), callTimeoutMs: 2000, startTimeoutMs: 8000, onLine })`. `onLine` writes each text to the standard output of the product construct process, so the construct manager prints it after `wishem: construct <id>: `. A failed start sends `failed` with the message. `startScriptHost` listens for the end of the script process from the fork, so a script process that ends before `ready` (an uncaught error, `process.exit`, or a denied connection at the top level of a script) fails the start at once with `The product script process ended with the exit code <code>.`, not after the limit of 8 seconds. The same rule applies to `kind: 'workbench'`. The same rule applies to a bridge worker that fails or ends before `ready`: `call-sync.ts` gives the end to the listeners on the events `error` and `exit` of the worker, one time, and the message is `The <kind> script process ended with the signal unknown.`
2. Print `product scripts run in the process <pid>` to the standard output.
3. `createProductHub({ model, update: host.update, running, bytes, stepMs })`, `hub.start()`.
4. `attachScriptHost(hub, host, { prefix: '', writeLines: false, onLine, onDown })`. `onLine` writes the fault lines and the reload lines to the standard error. The lines are `the script <name> failed at the event <event>: <message>`, `the scripts are loaded again (version <n>): <names>`, and `the scripts cannot be loaded again: <message>`. `onDown` does step 6. When `host.state` is already `down` at the attach (the process ended between `ready` and the attach, for example in the call of `hub.start()`), `attachScriptHost` calls `onDown` at once.
5. `serveLink` over IPC and `ready`.
6. When the host goes down: print `the product scripts stopped: <message>` to the standard error, send `{ t: 'scripts-down', message }`, and end with exit code 1. `childProcessLauncher` sets the message as the reason of the end, so the construct manager reports `failed` with it.

The limits: a call has 2 seconds, because the launcher pings the product construct process each second and kills it when it does not answer in 5 seconds. A call blocks the main thread of the product construct process, so the call limit must be shorter than the ping limit, with a margin. The start has 8 seconds, because the launcher stops the start after 10 seconds. The texts of `kind: 'product'` are `The product script process did not answer in 2 seconds.`, `The product script process ended with the exit code <code>.`, `The product script process ended with the signal <signal>.`, `The product script process sent a message that is not correct.`, and `the product script process did not start in 8 seconds`.

The kept answers of #845 (D4) do not apply to a product construct: after a failure, the process ends.

`stop` and the disconnect close the host after the hub (`host.close()`: `close`, then `SIGKILL` after 5 seconds). The stop limit of the launcher is 2 seconds, and the reaper of the bridge kills the script process when the product construct process ends, so no script process stays.

- Alternative: keep the product construct running with the kept answers after a failure, as the workbench does. Rejected: a product construct has Stop and Run, which start a new process with new scripts. A handler that does not end gives a failed construct.

### D10. The check of the product scripts

`checkProductScripts(folder, { onLine, answerMs })` forks the bundle `process.js` with `scriptProcessOptions(folder)` and sends `{ type: 'check', folder }`. The script process loads the folder with `loadScripts`, and answers `{ type: 'checked', count }` or `{ type: 'start-failed', message }`. The check passes each `line` message and each line of the standard output and the standard error to `onLine`. The result and the texts are those of `main` (`ProductScriptsCheck`). `start-failed` gives the reason `scripts`. When the process ends before `checked`, the result is `{ ok: false, reason: 'load', message: 'The process of the construct ended with the exit code <code>.' }`, or the text with the signal. An `error` event of the child gives the reason `load` and the message of the error. The limit gives the reason `load` and `The check did not end in 5 seconds.` (or the seconds of `answerMs`). `product-construct-process.ts` loses `check-scripts`.

### D11. The product build

`wishem build` with `--product-scripts`:

- Copies each file of the product scripts folder to `<build>/scripts/`, after `checkProductScripts` passes (D7 refuses a link). The copy holds no `.wishem/` folder and keeps the names.
- Copies each `.js` file of `dist/` of `script-process` to `<build>/script-host/`, and writes `<build>/script-host/package.json` with `{ "type": "module" }`.
- Bundles `construct.mjs` with no script: the plugin `productScriptsPlugin`, the module `virtual:wishem-product-scripts`, and `src/run/product-scripts.ts` are removed.

`construct.mjs` starts a script host with `files: { process: <build>/script-host/process.js, bridge: <build>/script-host/bridge.js, readPaths: [<build>/script-host] }`, the folder `<build>/scripts`, `kind: 'product'`, `watch: false`, `byteIndex: 'bytes'` with `bytes.json`, the call limit 2 seconds, and the start limit 8 seconds. It prints `wishem: product scripts run in the process <pid>`. A failed start prints `wishem: the product scripts are not correct: <message>` and ends with exit code 1. When the host goes down, it prints `wishem: the product scripts stopped: <message>`, closes the product process, and ends with the exit code of the script process when it ended with a code, else 1. `run.mjs` then ends with that code ("The product process ends when the construct process ends").

A product build needs Node.js 26 or later (D2: a decision of the lead that follows from the answer to #885). `constructProcessOptions(buildFolder, { preload })` gives `--disable-sigusr1` and the preload of a test. The module check permits `product-construct`, `ids`, `reaper`, `script-process`, and `script-host/(host|call-sync|proxy|attach)` of `construct-manager`. `host.ts` does not import the root entry of `script-process`: the default files come from `construct-manager/src/script-files.ts`, so the bundle of `construct.mjs` holds no `new URL(…, import.meta.url)` of the files of `script-process`.

- Alternative: keep the scripts in `construct.mjs` and bundle a second process. Rejected: the bundled scripts run when the bundle loads, before the process guard, and the build then needs one more Vite build.

### D12. The workbench script process

The workbench script process is the same bundle with `kind: 'workbench'` (the default). Its behavior of #845 stays. Its read paths become those of D4, so a workbench script cannot read the packages of the workbench or the `node_modules` folder of an installed workbench. The process guard of D6 applies. `start.ts` of `workbench-app` passes no new option.

### D13. The Proposed items that this change settles

- **Script host** (glossary, **Proposed**): it starts and calls a script process for the workbench construct and for each product construct. The definition gets the product construct.
- **Workbench script process** (glossary, **Proposed**): it runs the bundle of `script-process`, reads only the bundle and the workbench scripts folder, and has the process guard and no network.
- **Product script process** (new, **Proposed**): "The Node.js child process of a product construct process that runs the scripts of the product. It runs the bundle of `script-process` with the permission model and the process guard, and it has no link and no network."
- **Script process** (new, **Proposed**): "A process that runs the code of scripts: the workbench script process, a product script process, the script process of a product build, or the check of the product scripts."

No text with the label **Agreed** changes.

## Interfaces

`@thrashplay/wishem-script-process` (root entry, Node.js):

```ts
export interface ScriptProcessFiles {
  /** The entry of a script process. */
  readonly process: string
  /** The entry of the bridge worker. */
  readonly bridge: string
  /** The read paths of the bundle: the folder of its files and the package.json that gives their module type. */
  readonly readPaths: readonly string[]
}

/** The real paths of `dist/process.js`, `dist/bridge.js`, `dist/`, and `package.json` of this package. */
export const scriptProcessFiles: () => ScriptProcessFiles
```

`@thrashplay/wishem-script-process/protocol`:

```ts
// HostRequest, HostReply, HostScan, HostState, and ApplyRequest of `main` (#845, #926), moved, with:
export type HostRequest =
  | /* … the forms of `main` */
  | {
      type: 'start'
      folder: string
      watch: boolean
      targets: readonly string[]
      byteIndex?: string
      quietMs?: number
      warnEvery?: number
    }
  | { type: 'check'; folder: string }
export type HostReply = /* … the forms of `main`, with `refused` */ | { type: 'checked'; count: number }

// FromWorker, ToWorker, and WorkerInput of call-sync.ts, moved.

/** `true` only for a message of a form of `HostReply`, with each field of the right type (D8). */
export const isHostReply: (message: unknown) => message is HostReply
```

`@thrashplay/wishem-script-process/reaper`: `startReaper(childPid: number | undefined): void` (moved, the same behavior).

`@thrashplay/wishem-scripts/node`:

```ts
/** What a watch of a scripts folder sends each scan to. `ScriptsPort` of update satisfies it. */
export interface ScriptSetTarget {
  reload(set: ScriptSet): Promise<{ ok: true; version: number; changed: readonly string[] } | { ok: false }>
  reloadFailed(message: string): Promise<{ ok: boolean }>
}
export const watchProductScripts: (
  folder: string,
  target: ScriptSetTarget,
  current: ScriptSet,
  options?: WatchProductScriptsOptions,
) => Promise<ScriptsWatch>
export type { ScriptsScan, WatchProductScriptsOptions } // moved, the same members
// loadScriptSet and loadScripts throw ScriptError `<path>: the scripts folder cannot hold a symbolic link.` (D7).
```

`@thrashplay/wishem-construct-manager/node`:

```ts
export interface ScriptProcessContext {
  /** Default: `scriptProcessFiles()`. */
  files?: ScriptProcessFiles
  platform?: NodeJS.Platform
  env?: NodeJS.ProcessEnv
}
/** `--permission`, `--disable-sigusr1`, `--no-experimental-sqlite`, and one `--allow-fs-read` for each read path of `files` and the real path of `folder`. */
export const scriptProcessOptions: (folder: string | undefined, context?: ScriptProcessContext) => ScriptProcessOptions
/** `['--disable-sigusr1']` and the empty environment (only `SystemRoot` on Windows). */
export const productConstructProcessOptions: (
  context?: Pick<ScriptProcessContext, 'platform' | 'env'>,
) => ScriptProcessOptions

export interface ScriptHostOptions {
  // … the members of `main` with no `nodeVersion`
  /** The texts of the messages. Default `workbench`. */
  kind?: 'workbench' | 'product'
  /** Default: `scriptProcessFiles()`. */
  files?: ScriptProcessFiles
  /** Default true. A product build gives false. */
  watch?: boolean
}

export interface AttachScriptHostOptions {
  // … the members of `main`
  /** The prefix of each line. Default `wishem: `. */
  prefix?: string
  /** Default true: one line for each write of a handler. */
  writeLines?: boolean
  /** Replaces the line `the workbench scripts stopped: …`. Called at once when the host is already down. */
  onDown?: (message: string) => void
}

export interface ChildProcessLauncherOptions {
  // … the members of main
  /** The limit of one call of the product script process. Default 2000. */
  scriptCallMs?: number
  /** The limit of the start of the product script process. Default 8000. */
  scriptStartMs?: number
}

export interface ProductHubOptions {
  // … the members of main
  /** The update subsystem, for example the proxy of a script host. With it, the hub has `[time, bytes?, update, createWritesStore(store)]`. Not with `scripts` or `library`. */
  update?: ModelSubsystem<UpdatePart>
}

// Exported again: startReaper (subpath ./reaper), watchProductScripts, ScriptsScan, WatchProductScriptsOptions.
```

The IPC message of the product construct process to `childProcessLauncher`: `{ t: 'scripts-down'; message: string }`.

`@thrashplay/wishem-product-build`: `constructProcessOptions(buildFolder, { platform, env, preload })` gives `--disable-sigusr1` and `--import=<preload>` (no `--permission`). `ProductProcessOptions` gets `scriptsFolder?: string` and `scriptFiles?: ScriptProcessFiles` in place of `scripts`.

## Data Model

No store of persisted data changes. The domain types that change are the options and the messages of the script host. New: `ScriptProcessFiles`, `ScriptSetTarget`, the messages `check`, `checked`, and `scripts-down`. Modified: `ScriptHostOptions`, `AttachScriptHostOptions`, `ChildProcessLauncherOptions`, and `ProductHubOptions`.

```mermaid
classDiagram
  class ScriptProcessFiles {
    process: string
    bridge: string
    readPaths: string[]
  }
  class ScriptHostOptions {
    folder: string
    kind: workbench or product
    files: ScriptProcessFiles
    watch: boolean
    callTimeoutMs: number
    startTimeoutMs: number
  }
  class ScriptHost {
    pid: number
    update: ModelSubsystem
    state: running or down
  }
  class ScriptSetTarget {
    reload(set)
    reloadFailed(message)
  }
  class ScriptsPort
  ScriptHostOptions --> ScriptProcessFiles
  ScriptHostOptions ..> ScriptHost : startScriptHost
  ScriptsPort ..|> ScriptSetTarget
```

The state of a script host of a product construct:

```mermaid
stateDiagram-v2
  [*] --> starting
  starting --> running: ready
  starting --> failed: start-failed, the process ended, or 8 seconds
  running --> down: no answer in 2 seconds, the process ended, or a message that is not correct
  running --> closed: stop of the product construct
  down --> [*]: the product construct process ends (scripts-down)
  failed --> [*]: the start of the product construct fails
  closed --> [*]
```

## The main flow

```mermaid
sequenceDiagram
  participant M as Construct manager (workbench process)
  participant P as Product construct process
  participant B as Bridge worker (in P)
  participant S as Product script process
  M->>P: fork (--disable-sigusr1), start
  P->>B: startBridge(files.bridge)
  B->>S: fork process.js (--permission, --disable-sigusr1, --no-experimental-sqlite, read paths)
  B->>B: startReaper(S)
  B->>S: start (folder, watch)
  S->>S: install the process guard, loadScriptSet, watch
  S-->>B: ready (initial, inputs, pid)
  B-->>P: ready
  P->>P: createProductHub(update: proxy), hub.start(), attachScriptHost
  P->>B: callSync(apply update/start)
  B->>S: apply
  S-->>B: part
  B-->>P: part (isHostReply)
  P-->>M: ready, then serving
  loop each tick
    P->>B: callSync(apply time/advance)
    B->>S: apply
    S-->>B: part
    B-->>P: part
  end
  alt no answer in 2 seconds, or the process ended, or a message that is not correct
    P->>S: SIGKILL
    P-->>M: scripts-down (message), exit 1
    M->>M: play failed (message)
  end
```

## The container diagram

The container level changes: two containers are new, and relationships move. This is the whole level after the change. The new elements are the product script process, the script process of a build, and their relationships. The relationship "Reads and watches [file system]" moves from the product construct process to the product script process. The cards of the workbench script process and of the check process name `script-process`. The relationship from the construct process of a build to the product build stays.

```mermaid
flowchart TB
  designer([Designer])
  endUser([End user])
  subgraph wishem [Wishem]
    page[Page<br/>workbench-app]
    wbp[Workbench process<br/>workbench-app]
    pcp[Product construct process<br/>construct-manager]
    psp[Product script process<br/>script-process]:::new
    reaper[Reaper<br/>script-process]
    check[Check process<br/>script-process]
    cmd[Wishem command process<br/>command]
    wsp[Workbench script process<br/>script-process]
    model[(Model folder)]
    blobs[(Hidden byte stores)]
    product[(Product model folder)]
    pscripts[(Product scripts folder)]
    wscripts[(Workbench scripts folder)]
    reactPage[React page]
    reactServer[React page server]
    sample[Sample construct process]
    pixiProcess[PixiJS process]
    pixiPage[PixiJS page]
    godotApp[Godot application]
    godotRunner[Godot runner]
    godotExport[Godot export]
    build[(Product build)]
    productPage[Product page]
    cp[Construct process<br/>product-build]
    bsp[Script process of a build<br/>script-process]:::new
    reaperRun[Reaper of a build<br/>script-process]
    pp[Product process<br/>product-build]
    buildGodot[Godot app of a build]
    writer[Archive writer<br/>workbench-archive]
    archive[(Workbench archive)]
  end
  designer --> wbp
  designer --> cmd
  designer -- "Edits files [text editor]" --> pscripts
  designer -- "Edits files [text editor]" --> wscripts
  page -- "Connects to the hub [WebSocket link]" --> wbp
  wbp -- "Starts, stops, and reaches the hub [child process, link over IPC]" --> pcp
  cmd -- "Starts, stops, and reaches the hub [child process, link over IPC]" --> pcp
  pcp -- "Starts, stops, and calls the handlers [child process, IPC]" --> psp
  pcp -- "Starts [child process, detached]" --> reaper
  reaper -- "Kills [SIGKILL]" --> psp
  reaper -- "Kills [SIGKILL]" --> pcp
  reaper -- "Kills [SIGKILL]" --> check
  reaper -- "Kills [SIGKILL]" --> wsp
  psp -- "Reads and watches [file system]" --> pscripts
  check -- "Reads [file system]" --> pscripts
  cmd -- "Reads [file system]" --> pscripts
  wbp -- "Reads [file system]" --> pscripts
  wbp -- "Starts, stops, and calls the handlers [child process, IPC]" --> wsp
  wsp -- "Reads and watches [file system]" --> wscripts
  wbp -- "Reads, watches, and writes [file system]" --> model
  wbp -- "Reads, watches, and writes [file system]" --> product
  wbp -- "Reads and writes [file system]" --> blobs
  cmd -- "Reads and writes [file system]" --> blobs
  cmd -- "Writes [file system]" --> build
  cmd -- "Exports [Docker]" --> godotExport
  reactPage --> reactServer
  reactServer -- "Passes the link [WebSocket]" --> sample
  pixiPage --> pixiProcess
  pixiProcess -- "Passes the link [WebSocket]" --> sample
  godotRunner -- "Starts and copies the screenshots [Docker]" --> godotApp
  godotRunner -- "Carries the link [TCP]" --> sample
  sample -- "Reads [file system]" --> product
  endUser --> pp
  endUser --> productPage
  endUser --> buildGodot
  pp -- "Starts and stops [child process, IPC]" --> cp
  pp -- "Starts [child process, detached]" --> reaperRun
  pp -- "Starts [child process]" --> buildGodot
  reaperRun -- "Kills [SIGKILL]" --> cp
  cp -- "Reads [file system]" --> build
  cp -- "Starts, stops, and calls the handlers [child process, IPC]" --> bsp
  cp -- "Starts [child process, detached]" --> reaperRun
  reaperRun -- "Kills [SIGKILL]" --> bsp
  bsp -- "Reads [file system]" --> build
  productPage -- "Connects to the hub [WebSocket link]" --> cp
  buildGodot -- "Connects to the hub [WebSocket link]" --> cp
  writer -- "Writes [file system]" --> archive
  writer -- "Starts [child process]" --> cmd
  designer -- "Installs [npm]" --> archive
  classDef new stroke-width:3px
```

The changes in `render.mjs` and `README.md` (Tasks 2, 3, 9, 10, 12):

- Task 2: the package view gets the card of `script-process` in the layer "Hosts, renderers, and products", below `construct-manager`, with the arrows to `core`, `hub`, `scripts`, and `update`, and the arrow from `construct-manager`. The table of the packages gets its row.
- Task 3: the cards of the workbench script process, of the reaper, and of the reaper of a build name `script-process`, and their rows name `script-process` (`src/process.ts`, `src/reaper.ts`). The component diagram of the workbench process: the row of the script bridge names `script-process` (`src/bridge.ts`), and the text of the workbench script process says that it reads only the bundle and the workbench scripts folder.
- Task 9: the card and the row of the product script process, its four relationships, and the move of "Reads and watches [file system]" from the product construct process. The row of the product construct process says that it never loads a product script, has no permission model, and starts with `--disable-sigusr1`. The description of the container diagram and its alt text name the product script process. The row "A product construct runs the behaviors" of the component diagram of the workbench process.
- Task 10: the card and the row of the check process name `script-process`.
- Task 12: the card and the row of the script process of a build, its three relationships and the relationship from the construct process to the reaper of a build. The row of the construct process says that it holds no script and has no permission model, and the row of the product build names `scripts/` and `script-host/`. The fix of #943.

The container diagram of `main` is dense. Each task that changes it runs the label checker of #896 (a script in `.superpowers/` that counts the lines and the paths that cross the box of each label, in each theme, for the branch and for `origin/main`). The task is done when no label is crossed that `origin/main` does not cross. The task moves the new cards and their relationships, not the elements of `main`, until the checker passes. The new cards go next to their parents: the product script process below the product construct process, and the script process of a build next to the construct process.

## Examples

The terminal of `wishem start` with the scripts of the sample product, after `constructs/start` for `play`:

```text
wishem: model /tmp/g/model
wishem: product /tmp/g/product
wishem: product scripts /tmp/g/scripts
wishem: link at ws://127.0.0.1:4747/link
wishem: construct play runs in the process 41210
wishem: construct play: product scripts run in the process 41236
wishem: construct play runs, link at ws://127.0.0.1:41377/link
```

`PROBE` is the text of a probe script for `Color.ts` of the sample product. `<CM>` is the absolute path of `nodejs/wishem/construct-manager/package.json`, and `<PORT>` is the port of a TCP server of the test. The denial of a connection is asynchronous, so the top level of the script waits for it:

```ts
import { readFileSync } from 'node:fs'
import net from 'node:net'
import type { Handlers } from './Color.script.gen.js'

const socketCode = (socket: net.Socket): Promise<string> =>
  new Promise((resolve) => {
    socket.on('connect', () => resolve('none')).on('error', (error) => resolve(String((error as { code?: unknown }).code)))
  })

const codeOf = (run: () => unknown): string => {
  try {
    run()
    return 'none'
  } catch (error) {
    return String((error as { code?: unknown }).code)
  }
}

const codes = {
  net: await socketCode(net.connect(<PORT>, '127.0.0.1')),
  fetch: await fetch('http://127.0.0.1:<PORT>/').then(
    () => 'none',
    (error: unknown) => String((error as { cause?: { code?: unknown } }).cause?.code),
  ),
}

export default {
  start: () => ({
    color: JSON.stringify({
      ...codes,
      kill: codeOf(() => process.kill(process.ppid, 0)),
      debug: codeOf(() => (process as unknown as { _debugProcess(pid: number): void })._debugProcess(process.ppid)),
      read: codeOf(() => readFileSync('<CM>')),
      send: typeof process.send,
    }),
  }),
} satisfies Handlers
```

After this change, the field `color` of `play` holds:

```json
{
  "net": "ERR_ACCESS_DENIED",
  "fetch": "ERR_ACCESS_DENIED",
  "kill": "ERR_ACCESS_DENIED",
  "debug": "ERR_ACCESS_DENIED",
  "read": "ERR_ACCESS_DENIED",
  "send": "undefined"
}
```

On `main`, the same probe in a product construct process gives the result of a real run. The implementer of Task 1 (step 1.2) runs the probe on the code of `main` before any change and writes the result in this paragraph and in step 4 of "The test guide".

A handler of `time/advance` that calls `net.connect(<PORT>, '127.0.0.1')` with no listener for `error` ends the script process. The standard error of `wishem start` holds the stack with `ERR_ACCESS_DENIED`, and the lines are:

```text
wishem: construct play: the product scripts stopped: The product script process ended with the exit code 1.
wishem: construct play failed: The product script process ended with the exit code 1.
```

`FORGE` is the text of `Color.ts` that writes a message that is not correct to the IPC channel:

```ts
import { writeSync } from 'node:fs'
import type { Handlers } from './Color.script.gen.js'

export default {
  start: () => {
    writeSync(3, '{"type":"evil"}\n')
    return undefined
  },
} satisfies Handlers
```

The lines after `constructs/start` with `FORGE`:

```text
wishem: construct play runs in the process 41301
wishem: construct play: product scripts run in the process 41327
wishem: construct play: the product scripts stopped: The product script process sent a message that is not correct.
wishem: construct play failed: The product script process sent a message that is not correct.
```

A link in the scripts folder, while `play` runs:

```text
wishem: construct play: the scripts cannot be loaded again: link.json: the scripts folder cannot hold a symbolic link.
```

A product build with the scripts of the sample product:

```text
$ ls sample-product
NOTICE.txt  README.txt  THIRD-PARTY-NOTICES.txt  construct.mjs  model  page  product.json  run.mjs  script-host  scripts
$ ls sample-product/script-host
bridge.js  index.js  package.json  process.js  protocol.js  reaper.js
$ node run.mjs --port 0
wishem: product scripts run in the process 51022
wishem: product at http://127.0.0.1:40211
wishem: link at ws://127.0.0.1:40211/link
```

The file names of `script-host/` other than `process.js`, `bridge.js`, and `package.json` are the names that `tsdown` writes (for example a shared chunk). The order of the lines of `run.mjs` after the first line is the order of `main`.

An error case of `wishem build`:

```text
$ wishem build --product product/model --product-scripts product/scripts --product-views product/views/react --out out/game
wishem: the product scripts are not correct: link.json: the scripts folder cannot hold a symbolic link.
$ echo $?
1
```

## Failure Modes

| Failure                                                                                                          | Resulting behavior                                                                                                                      | Recovery                                                  |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| A call of the product construct does not end in 2 seconds                                                        | The host kills the script process, the product construct process sends `scripts-down` and ends, and `play` is `failed` with the message | The designer corrects the script and presses Stop and Run |
| The product script process ends (`process.exit`, a crash, `SIGKILL`)                                             | The same, with the exit code or the signal in the message                                                                               | The same                                                  |
| A handler opens a connection and adds no listener for the error, or calls `listen` with the IP address of a host | The process ends with exit code 1, the standard error holds `ERR_ACCESS_DENIED`, and the rest is the same                               | The same                                                  |
| A handler calls `listen` with no host or with a path                                                             | The call throws `ERR_ACCESS_DENIED`: a fault of the handler. The script process continues, and no port opens                            | The designer corrects the script                          |
| A script imports `node:sqlite`                                                                                   | The load fails with a message that names the code file                                                                                  | The designer corrects the script                          |
| The bridge worker fails before `ready`                                                                           | The start fails at once, and `play` is `failed`                                                                                         | Stop and Run                                              |
| The script process ends before it is ready                                                                       | The start fails at once with the exit code or the signal in the message; `play` is `failed`                                             | The same                                                  |
| The script process ends between `ready` and the attach                                                           | `attachScriptHost` calls `onDown` at once; the same as an end                                                                           | The same                                                  |
| A message that is not correct on the IPC channel                                                                 | The same, with `sent a message that is not correct`; the proxy applies no write of the message                                          | The same                                                  |
| The start of the product script process does not end in 8 seconds                                                | The product construct process sends `failed`, and the launcher kills it; `play` is `failed`                                             | The same                                                  |
| The product construct process ends with `SIGKILL`                                                                | The reaper of the bridge kills the product script process about 500 milliseconds later; the reaper of the launcher is not needed        | Stop and Run                                              |
| The workbench process ends with `SIGKILL`                                                                        | The reaper of the launcher kills the product construct process, and the reaper of its bridge kills the product script process           | None needed                                               |
| A script writes a well-formed, forged answer                                                                     | The hub applies it; the store refuses a write that the model does not permit                                                            | Not detected (D8); open in #913; the READMEs name it      |
| A link in the scripts folder                                                                                     | The start or the reload fails with the message of D7                                                                                    | Remove the link                                           |
| A script process of a build fails                                                                                | `construct.mjs` prints the line, closes the product process, and ends; `run.mjs` ends with the same exit code                           | The end user runs `node run.mjs` again                    |

Each call is idempotent for the record: a call gives the part for one recorded input, and a replay calls again with the same input and gets the same part (#845, D3). A failure applies no write of the failed call, so no write is applied two times.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                                                                                                                                 |
| -------------------------------------- | -------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-script-process`    | private (new)        | minor | New package: the bundle of the script process, the process guard, `isHostReply`, `scriptProcessFiles`, and `startReaper`                                                                            |
| `@thrashplay/wishem-scripts`           | private              | minor | `watchProductScripts` in `scripts/node`; the loader refuses a symbolic link                                                                                                                         |
| `@thrashplay/wishem-construct-manager` | private              | minor | **Breaking** in 0.x: `scriptProcessOptions` has new read paths and flags and loses `link` and `packageJson`; the product script process; the check in the script process; the check of the messages |
| `@thrashplay/wishem-product-build`     | private              | minor | **Breaking** in 0.x: a build needs Node.js 26; `constructProcessOptions` gives no permission model; the build holds `scripts/` and `script-host/`, and `construct.mjs` holds no script              |
| `@thrashplay/wishem-agent`             | private              | patch | The guide of the agent gives the network and the process guard                                                                                                                                      |
| `@thrashplay/wishem-command`           | private              | patch | `wishem start` and `wishem build` run the scripts in a script process (through `construct-manager` and `product-build`)                                                                             |
| `@thrashplay/wishem-workbench-app`     | private              | patch | The workbench script process reads only the bundle and its folder, and has the process guard (through `construct-manager`)                                                                          |
| `@thrashplay/wishem`                   | private              | patch | The archive holds `script-process`; a workbench script of an installed workbench reads no file of `node_modules`                                                                                    |

No package is published to npm. The changesets (one for each change, `~/.claude/rules/changesets.md`), written by the task that makes the change:

1. `script-process` (minor): New package: the script process of Wishem, a bundle that runs the scripts of a folder with no link.
2. `construct-manager` (minor): A script process or a bridge worker that ends before it is ready fails the start at once, and `attachScriptHost` reports a host that is already down.
3. `script-process` (minor), `agent` (patch, the same change across packages): The process guard: a script cannot send a signal, start an inspector, change the flags of V8, write a diagnostic report, read the certificates of the computer, or use `process.send`. The guide of the agent gives it and the network.
4. `script-process` (minor): `isHostReply` checks a message of a script process.
5. `script-process`, `construct-manager` (minor, the same change across packages): `startReaper` and the files of the script process move to `script-process`; `construct-manager` starts the script process from the bundle (`defaultScriptProcessFiles()`).
6. `scripts` (minor): `watchProductScripts` is in `@thrashplay/wishem-scripts/node`.
7. `scripts` (minor): The loader refuses a scripts folder that holds a symbolic link.
8. `construct-manager` (minor): The script process reads only the bundle of `script-process` and its scripts folder and has no database module `node:sqlite` (new flags of `scriptProcessOptions`).
9. `construct-manager` (minor): The host stops a script process that sends a message that is not correct, and removes the control characters of a line.
10. `construct-manager` (minor): Each product construct runs its handlers in a product script process.
11. `construct-manager` (minor): `checkProductScripts` runs the check in a script process.
12. `product-build` (minor): A product build runs its scripts in a script process (`scripts/` and `script-host/`).
13. `command`, `workbench-app`, `@thrashplay/wishem` (patch, the same change across packages): the scripts run in a script process with no network and with the process guard.
14. `construct-manager`, `script-process` (minor, the same change across packages): The script host takes the options for a product construct (`kind`, `watch`, `prefix`, `writeLines`, `onDown`), and `createProductHub` takes `update`.
15. `product-build` (minor): A product build needs Node.js 26 or later: Node.js 26 is the minimum version of the repository (#977), and the isolation of the scripts is tested only on it.

## Reconciliation with main

Each delta spec of this change is written against `openspec/specs/wishem/` of `main` (commit `f25dfe11`, which holds #925 and #926). No requirement that this change modifies changed on `main` from `77e0aa07` to `f25dfe11` (`.superpowers/review/cmp.mjs`). Task 1 compares each modified requirement with `main` again. A delta that modifies a requirement holds the current text of `main` with each scenario of `main`, and then the changes of this change. OpenSpec keeps the names of the scenarios of a modified requirement, so three scenarios keep a name of `main` with a new content: "The flags of a product construct process" (now the flags of the product script process), "The read paths are the real folders of the packages" (now the bundle and the scripts folder), and "The installed workbench grants its node_modules folder" (now no `node_modules` folder). Two requirements of `main` have a scenario name that holds a version of Node.js, so the change removes each one and adds a requirement with a new name that holds its other scenarios. In `wishem/architecture/diagrams`, the scenario "A product construct process watches the product scripts" keeps its name and names the product script process.

| Requirement                                                                                                               | Change                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/script-contract`: "A reloaded script reaches no file, no process, and no secret"                                 | The script process; one new scenario                                                                                                                                                       |
| `workbench/construct-manager`: "A product construct process that ends is a failed construct"                              | The message of `process.exit(3)`; one new scenario                                                                                                                                         |
| `workbench/construct-manager`: "A product construct process that does not answer is a failed construct"                   | The message of a handler that does not end; one new scenario (`SIGSTOP`)                                                                                                                   |
| `workbench/construct-manager`: "Each process that loads product scripts runs with the permission model"                   | The product script process, the flags, and the read paths                                                                                                                                  |
| `workbench/construct-manager`: "The network flag and the Windows variable of a process that loads product scripts"        | Removed. "The flags and the Windows variable of a script process and of a product construct process" replaces it: no `--allow-net`, no version, the flags of the product construct process |
| `workbench/construct-manager`: "Each product construct process loads the product scripts at its start and at each change" | The product script process                                                                                                                                                                 |
| `workbench/construct-manager`: "A running product construct loads a changed script again"                                 | The product script process watches                                                                                                                                                         |
| `workbench/construct-manager`: "A reloaded script runs with the permission model of its process"                          | The product script process                                                                                                                                                                 |
| `workbench/workbench-scripts`: "The workbench script process runs with the permission model"                              | Removed. "The workbench script process has the isolation of a script process" replaces it: the flags, the read paths, the process guard, and no version                                    |
| `host-nodejs/cli`: "The command loads the product scripts in each product construct"                                      | The ID of the product script process in the line of a script                                                                                                                               |
| `distribution/product-process`: "The hub of the product runs in the construct process"                                    | The script process of the build                                                                                                                                                            |
| `distribution/product-process`: "The product process runs the construct in a child process"                               | The script process of the build; one new scenario                                                                                                                                          |
| `distribution/product-process`: "The construct process of a product build runs with the permission model"                 | Removed; two added requirements replace it                                                                                                                                                 |
| `distribution/product-process`: "The product process needs Node.js 24"                                                    | Renamed "The product process needs Node.js 26", with the new floor and message                                                                                                             |
| `distribution/product-build`: "The product build holds the parts of a product"                                            | `construct.mjs` holds no script; three new scenarios                                                                                                                                       |
| `distribution/product-build`: "The product build runs with no other file"                                                 | The script process; Node.js 26                                                                                                                                                             |
| `distribution/product-build`: "The product build holds nothing of the workbench"                                          | The script host modules; the trigger of the scenario "A module of the workbench gets into the build"; two new scenarios                                                                    |
| `architecture/diagrams`: "The container diagram of the runtime units"                                                     | The product script process, the script process of a build, and the package of the script processes                                                                                         |
| `architecture/diagrams`: "The component diagram of the workbench process"                                                 | The product script process loads the scripts; one new scenario                                                                                                                             |

The added requirements do not conflict with the requirements of `main`. "The terminal shows the process and the output of each product construct" of `main` stays true: the product construct process writes each line of its product script process to its own output. "The product process ends when the construct process ends" of `main` stays true: `construct.mjs` ends with the exit code of its script process (D11). "A script reaches no file, no process, and no secret" of `main` stays true: the code of a script process is its bundle. The Purpose of `wishem/scripts/script-contract` on `main` says that the process that runs the scripts gets `--allow-net` on Node.js 25 and later, and it names Node.js 24. A delta has no Purpose, so the archive step of this change replaces that paragraph in `openspec/specs/wishem/scripts/script-contract/spec.md` (see "Blueprint changes" for the text).

## Changes of the same files

#925 (PR #928) and #926 (PR #931) touch the same files. The two are on `main`, and the branch holds them (merges `5ce66ac1` and `126ad9da`). The lists below give each shared item and what this change does with it.

**#925.** The files that #925 added or changed, and that this change also changes or must check:

| Shared item                                                                      | #925                                                                                               | This change                                                                                                                                                                           |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/architecture/render.mjs`, `README.md`                                      | The component diagram of the page and the entity diagram of the model folder (and their SVG files) | The container diagram, the component diagram of the workbench process, and the package view (and their SVG files). The label check of each task runs on the `render.mjs` of `main`    |
| `docs/glossary.md`, `docs/concepts.md`                                           | New and changed terms of a component reference                                                     | **Script host**, **Workbench script process**, **Product script process**, **Script process** (D13)                                                                                   |
| `scripts/README.md`                                                              | Two lines (the type of a component field)                                                          | "The loader" (links), "The watch" (`watchProductScripts`)                                                                                                                             |
| `workbench-app/README.md`                                                        | The component field in the product panel                                                           | "Workbench scripts": the read paths, the network, and the process guard                                                                                                               |
| `command/src/cli.refs.guide.test.ts`                                             | New test of the guide of #925                                                                      | Not changed. It has no line of a script process and no flag. Task 11 runs it                                                                                                          |
| `host-nodejs/src/start-construct.ts`                                             | Warnings of the workbench                                                                          | Not changed. It starts no script process and sets no flag                                                                                                                             |
| `workbench-app/scripts/e2e-server.ts`                                            | The option `--refs`                                                                                | Not changed. The option `--scripts` starts the workbench script process with a copy of `workbench/scripts`. Task 11 runs the project that uses it, after the change of the read paths |
| `construct-manager/src/construct-manager.test.ts`, `src/product-changes.test.ts` | New tests                                                                                          | Not changed                                                                                                                                                                           |
| Spec `wishem/architecture/diagrams`                                              | Modifies "The component diagram of the page" and "The entity diagram of the model folder"          | Modifies "The container diagram of the runtime units" and "The component diagram of the workbench process". No requirement is in both                                                 |
| Spec `wishem/scripts/script-contract`                                            | Adds "The type of a component field in a script is a string"                                       | Modifies "A reloaded script reaches no file, no process, and no secret"                                                                                                               |

**Reconcile after #926.** The comparison with the code of `main` at `f25dfe11` gave these results. The last column gives the task that does the rest.

| Item of `main` (#926)                                                                                                                                                           | Result, and what this change does                                                                                                                                                                                                                                            | Task     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `script-host/protocol.ts`: `targets` is a required list in `start`; `HostState` holds `product` and `product-bytes`; `HostReply` holds `refused` (`id`, `problems`)             | The protocol moves with these fields to `script-process/src/protocol.ts`. `isHostReply` accepts `refused` with each field of the right type, the optional `reference` of a fault, and `script` and the optional `store` of a write. The protocol has no `input` in `refused` | 2, 5     |
| `script-host/process.ts`: the target stores and `invalidReference: 'refuse'`                                                                                                    | The code moves into the bundle. The bundle test shows that the bundle with the target stores imports only `node:*` modules and files of `dist/`                                                                                                                              | 2        |
| `script-host/host.ts`, `proxy.ts`: `ScriptHostOptions.targets`, `ScriptHost.onRefused`, `stateOf` with `product` and `product-bytes`, `InputRefusedError` on a `refused` answer | Task 5 checks each answer of the proxy with `isHostReply`, including `refused`. Task 6 adds `kind` and `watch` to the same options. A product script process gets no `targets` (an empty list in `start`), so its calls hold no part `product` and no part `product-bytes`   | 5, 6     |
| `script-host/attach.ts`: the write line with ` in the <store>`, and the line of a refusal                                                                                       | Task 6 adds `prefix`, `writeLines`, and `onDown`. The tests of `attach.test.ts` and `attach-test-support.ts` of `main` pass with the default options                                                                                                                         | 6        |
| `script-host/fixtures/refs/`, `refs-support.ts`, `host-refs.test.ts`, `host-refs.bytes.test.ts`                                                                                 | The fixture is a scripts folder, so it is a read path of its script process. Tasks 3 and 4 run the two test files with no change. Each new fixture of this change has its own name                                                                                           | 3, 4     |
| `src/product-construct.refs.test.ts` (`inProcessLauncher`)                                                                                                                      | Not changed. `inProcessLauncher` runs no script process                                                                                                                                                                                                                      | 7        |
| `construct-manager/README.md`: "The workbench scripts" (the part `product`)                                                                                                     | The sections of this change are other sections. "The script host" keeps the text of the part `product`                                                                                                                                                                       | 3, 6     |
| `scripts` (`src/types.ts`, `src/script-types.ts`, `src/sidecar.ts`, `README.md`)                                                                                                | Task 1 changes `src/node.ts`, the loader, and the sections "The loader" and "The watch". No text of the two changes is the same                                                                                                                                              | 1        |
| `docs/architecture/render.mjs`, `README.md`, `components-workbench-process-*.svg`                                                                                               | Task 3 changes the row of the script bridge and the text of the workbench script process on top of the description of `main`. The row keeps `product`, `product-bytes`, and the write through a reference                                                                    | 3        |
| Specs `workbench/workbench-scripts`, `scripts/script-contract`, `architecture/diagrams`                                                                                         | #926 modified no requirement that this change modifies, removes, or renames                                                                                                                                                                                                  | 1        |
| `workbench/scripts/`                                                                                                                                                            | The folder holds `AppBar.ts`, `AppBar.script.json`, and `AppBar.script.gen.ts`, the same as before. `AppBar.ts` has only a type import                                                                                                                                       | 1, 3, 11 |
| The reach of a workbench script: the call gets the part `product`                                                                                                               | The part is data of the call, not a file, so it does not conflict with the read paths                                                                                                                                                                                        | 3        |
| `workbench-app`: `scripts/start.ts`, `scripts/e2e-server.ts`, `start.refs.test.ts`, `start.refs-refuse.test.ts`                                                                 | Not changed. They start the script host with `targets: ['product']` when they have a product. Task 11 runs the two test files, after the change of the read paths                                                                                                            | 11       |

**Other changes of `main` in the same files.**

| Change                     | Shared files                                                                                                                                                                                                                                                                                                                                          | What this change does                                                                                                                                                                                                                                                                                                                                                                                  | Task     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| Node.js 26 (#977, PR #982) | `.nvmrc` and `engines` of each package, `workbench-archive/src/launcher/node-version.ts` (refuses Node.js 25 and earlier), `host-permissions.test.ts`, `product-build/src/run/ts-register.ts` (`registerHooks`; `ts-resolve-hook.ts` is gone), `product-build/src/run/main.test.ts` and `tests/support.ts` (a filter of the warning of `--allow-net`) | `pnpm sync` gives `script-process` the same `engines` and `.nvmrc`. The lines of the version that PR #982 left in the files of this change are removed ("The lines of Node.js 24 and Node.js 25"). The preload of a test of `product-build` keeps `--import=<path>`; with no permission model it needs no read path. The two filters of the warning are removed, because no process gets `--allow-net` | 2, 3, 12 |
| #959 and #947 (PR #964)    | `construct-manager.remove.child.test.ts`, `product-construct-process.test.ts`, `host-reload.test.ts`, `workbench-app/src/start.scripts.child.test.ts`                                                                                                                                                                                                 | The tests wait for their own event on `main`. This change has no step for #959. Tasks 7 and 11 keep the waits, and change only the assertions of the deltas                                                                                                                                                                                                                                            | 7, 11    |
| #978 (PR #981)             | `scripts/src/digests.ts`, `digests-vanish.test.ts`, `host-reload.test.ts`                                                                                                                                                                                                                                                                             | `readScriptDigests` skips a helper file that is gone. The walk of D7 does the same: a file that is gone between the list and the `lstat` (`ENOENT`) is not a link. Task 1 tests it                                                                                                                                                                                                                     | 1        |
| PR #984, PR #985           | `music`, `nodejs/wishem/CLAUDE.md` (one line)                                                                                                                                                                                                                                                                                                         | No shared file except `CLAUDE.md`. The lines of the packages are the same                                                                                                                                                                                                                                                                                                                              | -        |

**The lines of Node.js 24 and Node.js 25.** `git grep -nE "Node(\.js)? 2[45]|startsWith\('2[45]\.|major (<|>=) 2[45]|'2[45]\.[0-9]+\.[0-9]+'|node2[45]" -- nodejs/wishem` on `main` gives these lines. Each task changes the lines of its package.

| Lines                                                                                                                                                                                                                                                                                                                                                                                                      | Task                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `construct-manager/README.md` 188 (`link: true`), 204 ("The network is not limited on Node.js 24."), 284 (`link: false`, the flags for each version); `src/script-process.ts` 8, 109; `src/script-process.test.ts` 21 to 41; `src/script-host/host-permissions.test.ts` 129, 130, 140; `src/script-permissions.test.ts` 188 (Task 7)                                                                       | 3, 7                                             |
| `scripts/README.md` 116 (the network of a product construct process and of a check)                                                                                                                                                                                                                                                                                                                        | 3                                                |
| `workbench-app/README.md` 63 (the network of a workbench script); `docs/designer-guide.md` 182 (the network and the `node_modules` folder)                                                                                                                                                                                                                                                                 | 11                                               |
| `docs/architecture/README.md` 51 and 106                                                                                                                                                                                                                                                                                                                                                                   | 3, 9                                             |
| `product-build/src/run/node-version.ts` 3, `construct-permissions.test.ts` 190, `node-version.test.ts` 6 to 12, `main.usage.test.ts` 54 and 61, `src/run/construct-options.ts` 2, 29, `construct-options.test.ts` 5, 14, 21, 31, 33, `src/build/readme.txt` 3, 45, 49, `src/build/readme.test.ts` 11, 50, `src/build/run-config.ts` 76 and `run-config.test.ts` 55 and 59 (`node24`), `README.md` 44 to 50 | 12                                               |
| `docs/concepts.md` 559, `docs/designer-guide.md` 220 (the version that a player needs), `docs/milestones/a6-distribution.md` 147 and 358 (steps of a test guide that a person can run again)                                                                                                                                                                                                               | 12                                               |
| `workbench-archive/src/launcher/node-version.test.ts` 11, 13                                                                                                                                                                                                                                                                                                                                               | Not changed: it tests that Node.js 25 is refused |

## Issues of the same files

| Issue | Type     | What this change does                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #913  | Task     | Task 5 builds the shape check (`isHostReply`). The plan stops the script process on a message with a wrong shape in place of an ignore (D8). The check that a well-formed answer writes only the fields of its own component stays open: the text of a comment for #913 is in `.superpowers/issue-913-comment.md`, and the lead agent posts it.                                                                                                           |
| #959  | Bug      | Closed on 2026-11-29: PR #964 fixed it on `main`. This change has no step for it. Task 7 runs `construct-manager.remove.child.test.ts` with no change of its waits.                                                                                                                                                                                                                                                                                       |
| #947  | Bug      | Closed on 2026-11-29: PR #964 fixed it on `main`. Task 2 moves the reaper into `script-process` with the same behavior, and Task 11 runs `workbench-app/src/start.scripts.child.test.ts`. The new tests of this change check the end of a script process with a known event (the `close` event of the product construct process, which comes when each holder of its standard output, also the product script process, ended), not the number of reapers. |
| #943  | Bug      | Open. Fixed in Task 12. Task 12 changes the container diagram near the label "Starts [child process, detached]" of the product process, and adds two more relationships with that label. Each one gets the two-line form of the other labels, and the label checker shows that no label crosses a group boundary.                                                                                                                                         |
| #941  | Bug      | Open. Not fixed. The kept answers of the workbench proxy after a failure during a replay or a reload. A product construct does not use the kept answers (D9: it ends after a failure), so the issue stays for the workbench only.                                                                                                                                                                                                                         |
| #885  | Question | Closed on 2026-11-30: the owner answered it. D2 is the answer.                                                                                                                                                                                                                                                                                                                                                                                            |
| #870  | Feature  | Not done. #870 lets the agent write scripts; this change is the isolation that it needs first. The permission model does not protect against malicious code, so #870 can still need an operating system sandbox (D2).                                                                                                                                                                                                                                     |

## The test guide

The expected results are the results **after this change**. On `main`, the product script process does not exist, no process guard exists, and the product scripts run in the product construct process: Task 1 (step 1.2) writes the real result of the probe on `main` in "Examples". Each step uses real processes. The guide needs Node.js 26 (`node --version` prints `v26`). When `NODE_OPTIONS` holds a flag that Node.js 26 refuses, remove the variable before the setup (`unset NODE_OPTIONS`): the command itself does not start with it. Run each command from the root of the repository. Terminal 1 runs the command. Terminal 2 runs the other commands.

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
G=$(mktemp -d)
cp -r nodejs/wishem/workbench/model "$G/model"
cp -r nodejs/wishem/sample-product/model "$G/product"
cp -r nodejs/wishem/sample-product/scripts "$G/scripts"
RAW=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
CM=$PWD/nodejs/wishem/construct-manager/package.json
# Prints one part of the welcome of the output of $RAW as JSON: node $RAW --once | node -e "$PART" <part>
PART='const l=require("fs").readFileSync(0,"utf8").split("\n").find(x=>x.includes("\"t\":\"welcome\""));console.log(JSON.stringify(JSON.parse(l.slice(l.indexOf("{"))).state[process.argv[1]]))'
# Writes a text to a file in one step: node -e "$SAVE" <file> <text>
SAVE='const f=require("fs"),p=require("path"),[t,x]=process.argv.slice(1),tmp=p.join(p.dirname(p.dirname(t)),".tmp-save");f.writeFileSync(tmp,x);f.renameSync(tmp,t)'
# A TCP server that prints each connection: node -e "$LISTEN"
LISTEN='require("net").createServer((s)=>{console.log("connection");s.destroy()}).listen(47911,"127.0.0.1",()=>console.log("listening 47911"))'
```

1. Terminal 3: `node -e "$LISTEN"`. Result: `listening 47911`.
2. Save the text of `PROBE` of "Examples" as `$G/probe.ts`. Write it to `$G/scripts/Color.ts` with `<PORT>` and `<CM>` replaced: `node -e "$SAVE" "$G/scripts/Color.ts" "$(sed -e "s#<PORT>#47911#g" -e "s#<CM>#$CM#g" "$G/probe.ts")"`. Terminal 1: `node nodejs/wishem/command/dist/cli.js start "$G/model" --product "$G/product" --product-scripts "$G/scripts"`. Result: the lines `wishem: model`, `wishem: product`, `wishem: product scripts <G>/scripts`, and `wishem: link at ws://127.0.0.1:4747/link`, and no `wishem: check:` line.
3. Start `play`, paused: `node $RAW --once --send '{"type":"constructs/start","payload":{"construct":"play","running":false}}' | grep '"result"'`. Result: `"ok":true`. Terminal 1 shows `wishem: construct play runs in the process <P>`, then `wishem: construct play: product scripts run in the process <S>`, then `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`. Set `PLAY` to that address. `ps -o pid=,ppid=,args= -p <S>` prints `<S> <P>` and an `args` that holds `--permission`, `--disable-sigusr1`, `--no-experimental-sqlite`, `--allow-fs-read=<repo>/nodejs/wishem/script-process/dist`, `--allow-fs-read=<repo>/nodejs/wishem/script-process/package.json`, `--allow-fs-read=<G>/scripts`, and `script-process/dist/process.js`, and no `--allow-net`. `ps -o args= -p <P>` holds `--disable-sigusr1` and no `--permission`.
4. `node $RAW --url $PLAY --once | node -e "$PART" store | grep -o '{\\"net[^}]*}'`. Result: the JSON of "Examples" after this change (each code `ERR_ACCESS_DENIED`, and `send` `undefined`). Terminal 3 shows no `connection` line. Terminal 1 shows no line `Debugger listening`, and the command still runs.
5. Send `SIGUSR1` to the product construct process: `kill -USR1 <P>`. Result: terminal 1 shows no line `Debugger listening`. `node $RAW --url $PLAY --once | grep -c welcome` prints `1`.
6. A link in the folder: `ln -s "$G/model/state.json" "$G/scripts/link.json"`. Result: terminal 1 shows `wishem: construct play: the scripts cannot be loaded again: link.json: the scripts folder cannot hold a symbolic link.` `node $RAW --url $PLAY --once | node -e "$PART" update` prints a `reloadError` whose `message` holds that text. Remove the link: `rm "$G/scripts/link.json"`. Result: terminal 1 shows no new line, or `wishem: construct play: the scripts are loaded again (version <n>): …` when the content differs from the last load.
7. A message that is not correct: write `FORGE` of "Examples" to `$G/scripts/Color.ts` with `$SAVE`. Stop and start `play`: `node $RAW --once --send '{"type":"constructs/stop","payload":{"construct":"play"}}'` and the command of step 3. Result: the four lines of "Examples" for `FORGE`, and `node $RAW --once | node -e "$PART" constructs` shows `play` with the status `failed` and the message `The product script process sent a message that is not correct.` `ps -p <S2>` (the ID of the new line `product scripts run in the process <S2>`) prints no process.
8. A handler that does not end: write to `$G/scripts/Count.ts` the text `export default { 'time/advance': () => { for (;;) {} } }`. Stop `play`, and start it with `"running":true`. Result: at most 7 seconds later, terminal 1 shows `wishem: construct play: the product scripts stopped: The product script process did not answer in 2 seconds.` and `wishem: construct play failed: The product script process did not answer in 2 seconds.`, and the workbench link still answers: `node $RAW --once | grep -c welcome` prints `1`.
9. Stop terminal 1 with Ctrl+C. Result: exit code 0. `ps -o pid= --ppid <P>` prints nothing, and `pgrep -f "$G/scripts"` prints nothing.
10. A product build: copy the sample scripts again (`rm -r "$G/scripts" && cp -r nodejs/wishem/sample-product/scripts "$G/scripts"`), and run `node nodejs/wishem/command/dist/cli.js build --product "$G/product" --product-scripts "$G/scripts" --product-views nodejs/wishem/sample-product/views/react --out "$G/out/game"`. Result: `wishem: build at <G>/out/game` and `wishem: archive at <G>/out/game.tar.gz`, exit code 0. `ls "$G/out/game"` prints the files of "Examples", with `script-host` and `scripts`. `grep -c "COLORS" "$G/out/game/construct.mjs"` prints `0`, and `grep -c "COLORS" "$G/out/game/scripts/Color.ts"` prints `2` (two lines).
11. Terminal 1: `cd "$G/out/game" && node run.mjs --port 0`. Result: the first line is `wishem: product scripts run in the process <S3>`, then the lines of the page and of the link. `ps -o ppid=,args= -p <S3>` prints the ID of the process `construct.mjs` and an `args` that holds `--permission`, `--disable-sigusr1`, `--no-experimental-sqlite`, `--allow-fs-read=<G>/out/game/script-host`, `--allow-fs-read=<G>/out/game/scripts`, and `script-host/process.js`. `ps -o args= -p <ID of construct.mjs>` holds `--disable-sigusr1` and no `--permission`. Stop with Ctrl+C. Result: exit code 0, and no process of the build stays (`pgrep -f "$G/out/game"` prints nothing).
12. A link at the build: `ln -s "$G/model/state.json" "$G/scripts/link.json"`, and run the command of step 10 with `--out "$G/out/game2"`. Result: the error case of "Examples", exit code 1, and `ls "$G/out"` prints no `game2`.

The automated tests of the guide:

- Two files of `command/src/` run steps 2 to 9 with real processes (Task 13): `cli.isolation.guide.test.ts` (steps 2 to 6) and `cli.isolation-fail.guide.test.ts` (steps 7 to 9). Each test uses the command `dist/cli.js start` with `--port 0` on a `mkdtemp` folder, a link client of the hub library, and a TCP server of the test on port 0. It writes each file that the watch reads with a temporary file and a rename. Each wait is for a known event: a line of the output of the command (found after the position of the change), a `welcome` message of a new link client, an event of a port whose part holds the new value, the `connection` event of the server (for a check that it did not come, the test waits for the `applied` event of the input of the probe and then checks the count), or the exit of the command. No wait is a fixed delay or a poll. Margin: each wait has its own limit of 10 seconds (the expected time of each step is less than 2 seconds; the call limit of step 8 is 2 seconds, so the expected time of its wait is about 2.5 seconds, and 10 seconds is more than 3 times that). The implementer measures the times and gives them in the report. Each file holds one test: steps 2 to 6 have 7 waits and a test timeout of 90 seconds, and steps 7 to 9 have 6 waits and a test timeout of 80 seconds. Each test timeout is more than the sum of its waits and of its other actions (the start, the writes, and the cleanup). With the hooks (10 seconds each), each file ends in less than 140 seconds. `afterEach` closes each link client and the server, sends `SIGTERM` to the process group of each command that did not end and waits for its exit, checks that no process of a line `runs in the process <pid>` stays, and then sends `SIGKILL` to what stays. After the graceful end of step 9, the test checks that no process of the process group of the command stays.
- Two files of `product-build/tests/` run steps 10 to 12 (Task 12). `isolation.guide.test.ts` runs steps 10 and 11: one build in `beforeAll` (hook timeout 60 seconds; the expected time is less than 15 seconds) and one test with `node run.mjs --port 0` (4 waits of 10 seconds, test timeout 55 seconds), 115 seconds in all. `isolation-link.guide.test.ts` runs step 12: one test with the build that has a link (one wait of 30 seconds, test timeout 40 seconds).
- The tests of Tasks 1 to 12 test each scenario of the specs with `startScriptHost`, `childProcessLauncher`, `checkProductScripts`, or a real build. "Each break of the isolation is a test that fails when the isolation is removed" lists them.
- No test of this change sends a signal or an event during a start: each test waits for the line `link at`, the line `product scripts run in the process`, or the end of the start, before its first input, its first file change, or its signal. A test of a start that does not end (the start limit of 8 seconds) holds nothing: it waits for the result of the start. Thus no hold point is necessary.
- No step of this change restores a state (no rewind, no undo, no replay). The tests of #844 and #845 that rewind a product construct keep their histories, in which each restored value differs from the current value.

**Each break of the isolation is a test that fails when the isolation is removed.**

| Break                                                                                                   | Test (task)                                                                                                                                                         | The isolation that the test removes to fail                     |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| A script opens a connection                                                                             | `host-guards.test.ts` "denies each network call" and `host-guards.end.test.ts` (Task 4); `construct-isolation.test.ts` "a script opens a connection" (Task 12)      | The absence of `--allow-net` (add it to `scriptProcessOptions`) |
| A script starts a server                                                                                | `host-guards.test.ts` "a server" and `host-guards.end.test.ts` "a server with the address of a host" (Task 4)                                                       | The absence of `--allow-net`                                    |
| A reloaded script opens a connection                                                                    | `script-permissions.reload-network.test.ts` (Task 7)                                                                                                                | The absence of `--allow-net`                                    |
| A workbench script opens a connection                                                                   | `start.scripts-network.child.test.ts` (Task 11)                                                                                                                     | The absence of `--allow-net`                                    |
| A script opens a database                                                                               | `host-reach-database.test.ts` (Task 3)                                                                                                                              | `--no-experimental-sqlite`                                      |
| A script uses another form of a guarded function                                                        | `guard.test.ts` "each form" (Task 4)                                                                                                                                | `module.syncBuiltinESMExports()` of the process guard           |
| A script replaces a guarded function                                                                    | `guard.test.ts` "a replaced function" (Task 4)                                                                                                                      | The non-writable and non-configurable properties                |
| A script changes the flags of V8, writes a diagnostic report, or reads the certificates of the computer | `guard.test.ts` "a flag of V8", "a diagnostic report", "the certificates of the computer" (Task 4)                                                                  | That entry of the process guard                                 |
| A script reads a file of a package                                                                      | `host-reach.test.ts` "a script reads a file of a package" and "a package through a link of pnpm" (Task 3)                                                           | The read paths of the bundle (restore the package folders)      |
| A script reads a file through a link of its folder                                                      | `scripts/src/links.test.ts` (Task 1) and `construct-manager.links.child.test.ts` (Task 8)                                                                           | The check of the links of D7                                    |
| A script writes to the IPC descriptor                                                                   | `host-messages.test.ts` "a message that is not correct" and "an answer with a part that is not correct" (Task 5); `product-construct-faults.child.test.ts` (Task 8) | `isHostReply` in the host and the proxy                         |
| A script calls `process.send`                                                                           | `host-guards.test.ts` "a script has no send" (Task 4)                                                                                                               | The removal of `process.send` in the process guard              |
| A script calls `process._debugProcess()`                                                                | `host-guards.parent.test.ts` "a script cannot start an inspector" (Task 4)                                                                                          | The process guard                                               |
| A `SIGUSR1` to the product construct process                                                            | `product-construct-isolation.child.test.ts` "SIGUSR1 starts no inspector" (Task 7)                                                                                  | `--disable-sigusr1` of `productConstructProcessOptions`         |
| `NODE_OPTIONS` of the parent reaches a script process                                                   | `script-process.test.ts` and `host-reach-paths.test.ts` "a refused NODE_OPTIONS" (Task 3)                                                                           | The explicit environment (inherit `process.env`)                |
| A script sends a signal to its parent                                                                   | `host-guards.parent.test.ts` "a script cannot send a signal" (Task 4)                                                                                               | The process guard                                               |
| An escape sequence in a line                                                                            | `host-messages.test.ts` "a line holds no control character" (Task 5)                                                                                                | The replacement of the control characters                       |
| A script imports a package of the bundle closure                                                        | `script-process/src/bundle.test.ts` (Task 2)                                                                                                                        | The bundle (an `external` entry for a package)                  |

Each implementer shows the failing run of each of these tests with the isolation removed, and then restores it (the rules of `tasks.md`).

## Risks / Trade-offs

- [The permission model does not protect against malicious code] → The owner set this limit in the answer to #885, and the READMEs say it. The scripts of this change are scripts of the designer. The scripts that the agent writes (#870) can still need an operating system sandbox.
- [A denied connection ends a script process when the script does not handle the error] → The message of the failed construct gives only the exit code. The terminal shows the stack with `ERR_ACCESS_DENIED`. The guide of the agent and the READMEs give this result.
- [The network permission of Node.js is experimental] → Node.js prints an `ExperimentalWarning` only for `--allow-net`. A later version can change the denial. CI runs Node.js 26, so the tests of Tasks 4 and 12 fail when the network is open.
- [A later version of Node.js adds a module or a function that the permission model does not limit] → The probe of "Context" is for 26.13.1. A new major version of Node.js needs the same probe of each module of `module.builtinModules`.
- [A script can end its process with a fatal error, and the operating system can then write a core file in the working directory] → Accepted. The core file holds the memory of the script process only. The sandbox of the operating system (#870) limits it.
- [A script can learn whether a `package.json` exists outside its read paths] → `module.findPackageJSON` with a `file:` URL gives its path, and no content. Accepted.
- [A script can read the user name, the host name, and the network addresses of the computer] → `node:os` gives them, and the permission model does not limit them. A script has no network to send them. Accepted.
- [A script can keep its process after a denial with a listener of `uncaughtException`] → It gets no network and no file. The limit of one call still ends a process that does not answer. Accepted.
- [A well-formed, forged answer] → It can write a field of a different component (D8). It gives no network, no file, and no secret. The READMEs say so, and #913 keeps the open check.
- [The workbench process has no `--disable-sigusr1`] → A script can still not call `process.kill` or `process._debugProcess` (D6). The designer starts the workbench process, so a flag needs a change of the launcher of the workbench; the READMEs name it as a limit.
- [Each input of a product construct is one call between two processes] → One call takes about 1 millisecond (#845, Task 1). The clock sends 20 inputs in each second at the default step, so the cost is about 2 percent of one core. Task 7 measures it and gives the time in its report.
- [The main thread of a product construct process waits during a call] → The link and the ping wait too, for at most 2 seconds. The ping limit is 5 seconds.
- [`tsdown.config.d/` is not an input of the root turbo task `build`] → `nodejs/wishem/script-process/turbo.json` adds it as an input (D3), so no stale `dist/` stays after a change of an entry. The implementer checks that `pnpm sync` leaves the file as it is.
- [A script cannot import a value of a package] → The contract already permits only type imports and the helper files of the folder (`scripts/README.md`). A build of `main` bundled such an import; after this change, the load fails with a message that names the code file.
- [The product build needs type stripping at run time] → The build copies the `.ts` files. Node.js 26 strips types by default, and a product build needs Node.js 26 or later (Task 12).

## Migration Plan

1. No model folder and no script of the repository changes. Each script of the repository uses only type imports and the helper files of its folder.
2. A product build of `main` keeps working: it holds its scripts in `construct.mjs`. A new build has `scripts/` and `script-host/`, and needs Node.js 26 or later.
3. A scripts folder with a symbolic link does not load after this change. The fix: replace the link with a copy of the file.
4. Rollback: revert the merge commit. The package `script-process` then does not exist, and the product construct process runs the scripts again.

## Blueprint changes

- `glossary.md`: the four terms of D13.
- `concepts.md`: the section of the workbench scripts names the script process, its read paths, the process guard, and the network; the section of the product construct names the product script process.
- `rules.md`: the text of R4 names "the handlers run in a script process" in place of "the handlers run in the workbench script process".
- `nodejs/wishem/CLAUDE.md`: the line of the new package `script-process`, and the lines of `construct-manager` (the product script process, `startReaper` exported again), `scripts` (`watchProductScripts`), and `product-build` (`scripts/` and `script-host/`).
- `architecture/README.md` and `render.mjs`: "The container diagram" (Tasks 2, 3, 9, 10, 12).
- `openspec/specs/wishem/scripts/script-contract/spec.md`, the Purpose (the archive step replaces the second paragraph): "A script is the trusted code of the designer. The permission model of Node.js does not give security against code that is written to attack. The rule of #839 also forbids a network connection. Each script process runs with no link and with no `--allow-net`, so the permission model of Node.js denies the network. The permission model does not protect against malicious code."
- The READMEs of `script-process` (new), `construct-manager` ("The trust model of a process that loads product scripts", "The script host", "The trust model of the script process", "The product construct process", "The check of the product scripts"), `scripts` ("The loader", "The watch"), `product-build` (the files of a build, the flags, Node.js 26), `workbench-app` ("Workbench scripts"), `command` (the product scripts), and `workbench-archive` (the archive holds `script-process`).
- The guide of the agent (`nodejs/wishem/agent/guide/script-api.md`): a script has no network, cannot read a file outside its folder, has no database module (`node:sqlite`), and cannot use a symbolic link. It also says what the author sees for `listen` (D5).

## Open Questions

No question is for the owner. The owner answered #885 (D2). No decision of this change changes an **Agreed** item.

## Follow-up

- The lead agent posts the text of `.superpowers/issue-913-comment.md` as a comment on #913 (or opens a new issue with the label `app:wishem` and the type `Task` from it): the check that a well-formed answer writes only the fields of its own component stays open.
- The finisher adds a comment to #870: each script runs in a script process with the read paths of D4, no network (the permission model of Node.js 26), and the process guard of D6; a forged, well-formed answer can write a field of a different component (D8, #913); the permission model does not protect against malicious code, so an operating system sandbox can be necessary (D2).
- The archive step replaces the Purpose of `script-contract` (see "Blueprint changes").
