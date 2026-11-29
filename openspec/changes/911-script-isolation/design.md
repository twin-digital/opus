# Design

## Context

See `proposal.md` for the reason. The marker issue #839 gives the **Agreed** rule "no network, no file, no secret" and the **Proposed** form of a script. Issue #911 gives the scope. Question #885 holds the network part of the rule, with the options and the correction that Node.js 25 and later have a network permission.

This change builds on #843 (scripts in the product construct, PR #884), #844 (the reload, PR #890), #845 (the workbench scripts and the workbench script process, PR #893), #895 (the assets), and #896 (the byte storage, PR #908). All are on `main`. Their archives are in `openspec/changes/archive/`. Each name in this file is the name of the code of `main` (commit `77e0aa07`, which holds #925). The plan applies on top of #926 (see "Changes of the same files").

These are the facts of `main` that shape the design.

- `construct-manager/src/product-construct-process.ts` is the product construct process. `childProcessLauncher` forks `dist/product-construct-process.js` with `scriptProcessOptions(productScripts, { link: true })`, starts a reaper for it, and sends `start`. The process loads the set with `loadScriptSet`, makes the hub with `createProductHub({ model, library, running, bytes, stepMs })` (`[time, bytes?, update, store]`), calls `hub.start()`, attaches the scripts port with `attachScriptsWithLines`, starts `watchProductScripts`, serves the link over the IPC channel, and sends `ready`. On `serve` it serves the link on a port (`serveHub`) and starts the clock. The same file answers `check-scripts` for `checkProductScripts`.
- `construct-manager/src/script-process.ts`: `scriptProcessOptions(folder, { link, nodeVersion, platform, env, packageJson })` gives `--permission`, one `--allow-fs-read=<real path>` for the folder of `construct-manager` and of each package of the closure of its `dependencies` (and, for a package with no `dependencies` field in a `node_modules` folder, that `node_modules` folder), one for the real scripts folder, and `--allow-net` only for `link: true` on Node.js 25 or later. The environment is empty (on Windows, only `SystemRoot`).
- In the checkout, each granted package folder holds `node_modules/` with the links of pnpm. Node.js checks the path that a script gives, not the real path, so a script reads each linked package through them, for example `construct-manager/node_modules/@thrashplay/wishem-sample-product/model/state.json`. In the installed workbench, the whole `node_modules` folder of the workbench is a read path.
- `construct-manager/src/script-host/`: `startScriptHost({ folder, callTimeoutMs, startTimeoutMs, onLine, holdStart, byteIndex, quietMs, warnEvery, nodeVersion, platform })` forks `dist/script-host/process.js` from the bridge worker `dist/script-host/worker.js` with `scriptProcessOptions(folder, { link: false })`. `createUpdateProxy` (`proxy.ts`) makes one synchronous call for each input (`callSync` of `call-sync.ts`, `Atomics.wait` and `receiveMessageOnPort`), keeps the answers for a replay after a failure, and has the texts of the workbench (`The workbench script process did not answer in <n> seconds.`). `attachScriptHost(hub, host, { onLine, onScan, holdScriptsStart })` (`attach.ts`) attaches the scripts port, prints the lines with the prefix `wishem: `, prints one line for each write of a handler, and prints `the workbench scripts stopped: …` when the host goes down. The bridge relays only the first answer with the `id` of the pending call. `host.ts` sorts each other message by its `type` and ignores an unknown `type`. The messages are in `protocol.ts`.
- `construct-manager/src/script-host/process.ts` replaces `console.log`, `console.info`, `console.warn`, `console.error`, and `console.debug` with `line` messages, loads the folder with `loadScriptSet`, runs `createUpdateSubsystem({ store: createStore(), library, byteIndex })`, sends `ready`, and starts `watchProductScripts` with a port adapter. It reads the request parts `store`, `time`, and `bytes`.
- `construct-manager/src/reaper.ts`: `startReaper(childPid)` spawns a detached `node -e <code> <parent> <child>` with no permission model. `childProcessLauncher`, `checkProductScripts`, the bridge worker, and `run.mjs` of a product build use it.
- `construct-manager/src/watch-product-scripts.ts`: `watchProductScripts(folder, port, current, options)` uses only `port.reload(set)` and `port.reloadFailed(message)` of `ScriptsPort`. `launchers.ts` (`inProcessLauncher`), `product-construct-process.ts`, and `script-host/process.ts` import it.
- `construct-manager` builds with `tsc` (no bundle). Each test with a real child forks a built file of `dist/`.
- `product-build`: `wishem build` bundles `construct.mjs` with Vite (`runConfig({ entry: 'construct', productScripts })`). The virtual module `virtual:wishem-product-scripts` puts the code of each script into `construct.mjs`. `run.mjs` starts `construct.mjs` with `constructProcessOptions(buildFolder)`: `--permission`, `--allow-fs-read=<build folder>`, and `--allow-net` on Node.js 25 or later. `construct.mjs` checks the bundled sources with `checkScripts(sources)` and runs the hub with `startProductProcess`. The module check (`src/build/module-check.ts`) permits only `product-construct`, `ids`, and `reaper` of `construct-manager`.
- `@twin-digital/tsdown-config` gives a bundle config whose `noExternal` inlines each package. A package gets it with the `tsdown` dev dependency and `pnpm sync` (the feature `bundle` of `.repo-kit.yml`); `tsdown.config.d/*.ts` overrides keys. `tsdown` is in the catalog.
- The contract of a script (`scripts/README.md`): a code file imports types with `import type`, and a value import of a helper file of the folder uses the `.ts` path. No script of the repository imports a value of a package.
- The machine runs Node.js 24.16. These probes ran on it on 2026-11-29 (`.superpowers/probe/` of the worktree of the plan):
  - `node --permission --allow-net -e 1` prints `node: bad option: --allow-net` and ends with exit code 9.
  - A child with `--permission` and one read path called `process._debugProcess(process.ppid)`. It got no error, and the parent, which had no permission model, printed `Debugger listening on ws://127.0.0.1:9229/…`. With `--disable-sigusr1` on the parent, the parent printed nothing.
  - The same child called `process.kill(process.ppid, 0)` with no error, opened a TCP connection to `127.0.0.1:9` (`ECONNREFUSED`, so the network was open), and wrote a JSON line to the file descriptor 3 with `fs.writeSync`. The parent got that line as a `message` event, the same as a `process.send` call.
  - `process.binding('tcp_wrap')` under `--permission` throws `ERR_ACCESS_DENIED`.
  - A process with `--permission`, read paths for one entry file, one guard file, and one scripts folder, and `--import=<guard file>`, imported a `.ts` file of the scripts folder (type stripping, with no read path for a `package.json`). The guard made `net.connect`, `http.get`, `net.createServer().listen`, `fetch`, `process.kill`, and `process._debugProcess` throw `ERR_ACCESS_DENIED`. With no guard, each call worked.
  - A process with `--permission` and read paths for the `dist` folder and the `package.json` of each package (no `node_modules` folder) could not import `dist/index.js` of `construct-manager`: the resolution of `@thrashplay/wishem-hub` through `node_modules` gave `ERR_ACCESS_DENIED`. Thus read paths with no `node_modules` folder need a bundle.
  - A process with `--disable-sigusr1` got `SIGUSR1`, did not start the inspector, and continued.
- The open issues of the type `Bug` with the label `app:wishem` are #941, #943, #947, and #959 (checked on 2026-11-29). "Issues of the same files" gives what this change does with each one.

## Goals / Non-Goals

**Goals:**

- The isolation that #911 asks for: the handlers of each product construct run in a script process with no link and no network, as the workbench script process of #845 does for the workbench.
- The same isolation for each other process that runs a script: the workbench script process, the script process of a product build, and the check.
- A test for each break of #911 (the network, a file out of the read paths, the IPC descriptor, `process._debugProcess()`) that fails when its part of the isolation is removed.
- The recommended answer to Question #885, and the flags for Node.js 24 and for Node.js 25 and later.
- The behavior of `main` for the events, the order, the fault, the reload, the lines, and the records of a product construct.

**Non-Goals:**

- A boundary against code that attacks on Node.js 24. The network guard stops a script that does not attack. The permission model of Node.js is not a boundary against code that attacks (Node.js documentation), and this change does not make it one. "Risks" gives the limits that stay.
- An operating system sandbox (option 3 of #885). It is the subject of the open question.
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
| The script process (`script-host/process.ts`)                                                                                  | D3: it moves into the bundle; D5, D6: the guards run first; D10: the mode `check`                       |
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

1. **The permission model in the product construct process.** Rejected: the process serves the link, so on Node.js 25 and later it needs `--allow-net`, and a script then has the network. A script can also call `process._debugProcess()` on the workbench process, which has no permission model.
2. **A script process with no link, and an update proxy in the product construct process (selected).** It is the design of #845 for the workbench, so one script host serves the two constructs. On Node.js 25 and later, the script process has no network. The product construct process runs no script, so it needs no permission model and can start the script process.
3. **An operating system sandbox (a network namespace) for each product construct process.** Rejected for this change: it works only on Linux, and it needs privileges or a tool on the computer of the end user. It is option 3 of #885, and the open question keeps it.
4. **A `node:vm` context for each script in the product construct process.** Rejected: a context is not a boundary in Node.js, and the process still serves the link.

Two ways to make the read paths small were considered.

1. **A self-contained bundle of the script process (selected).** The read paths are the folder of the bundle, its `package.json`, and the scripts folder. No read path holds a link of pnpm.
2. **Exact read paths for the `dist` folder and the `package.json` of each package.** Rejected: the probe in "Context" shows that the resolution of a package goes through `node_modules`, so the process cannot start with these read paths, and a read path of `node_modules` gives back the links.

## Decisions

Each decision here is a decision of the planner. None is **Agreed**. The **Agreed** items of #839 bind each decision.

### D1. The product script process

The product construct process starts one script host (`startScriptHost` with `kind: 'product'`) when it has product scripts. Its hub is `[time, bytes?, host.update, createWritesStore(store)]` (`createProductHub` with the option `update`). The script process runs the update subsystem of `@thrashplay/wishem-update`, as for the workbench. Each call holds the parts `update`, `store`, `time`, and `bytes` when they exist, and no other part (#845, D3). The product construct process imports no script. It serves the link over IPC and on its port. With no product scripts, the product construct process starts no host, and `createProductHub` uses `createUpdate` with no script.

- Alternative: the construct manager in the workbench process starts the product script process and gives its channel to the product construct process. Rejected: the call must be synchronous in the process of the hub, and a channel of a different parent cannot do that.

### D2. The answer to Question #885 (recommended; the question stays with the owner)

The recommended answer is option 2 with option 4 of #885, which are both available now: each script runs in a script process that serves no link and gets no `--allow-net`. On Node.js 25 and later, the permission model then denies the network to each script process. On Node.js 24, which has no network permission, the network guard of D5 denies the network modules of Node.js in each script process. The guard stops a script of an author who does not attack. It is not a boundary against code that attacks, and the READMEs say so. Wishem keeps Node.js 24 as its minimum version in this change.

Reason: the isolation that #911 asks for gives the full network part of the rule on Node.js 25 and later with no extra work, and the guard gives the rule to each author on Node.js 24. An operating system sandbox works on one operating system only, and a minimum version of Node.js 25 or later changes the engines of the whole repository, which is outside `nodejs/wishem/`.

The plan works with this answer. "Open Questions" gives the other options for the owner.

### D3. The package `script-process` holds the bundle

A new private package `@thrashplay/wishem-script-process` (folder `nodejs/wishem/script-process`) holds the code that runs in a script process, and the bridge worker:

- `src/process.ts`: the entry of a script process (the code of `construct-manager/src/script-host/process.ts`, moved). It installs the guards of D5 and D6 before it handles a message.
- `src/guard.ts`: the network guard and the process guard.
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

| Process                                          | Node.js 24                                                                                      | Node.js 25 and later |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- | -------------------- |
| Each script process                              | `--permission`, `--disable-sigusr1`, `--allow-fs-read=<path>` for each read path; no other flag | The same flags       |
| The product construct process                    | `--disable-sigusr1`                                                                             | The same flags       |
| The construct process `construct.mjs` of a build | `--disable-sigusr1` (and `--import=<preload>` for a test)                                       | The same flags       |
| The workbench process, `run.mjs`, the reaper     | No change                                                                                       | No change            |

The read paths of a script process are `ScriptProcessFiles.readPaths` and the real path of the scripts folder. In the checkout and in the installed workbench, `scriptProcessFiles()` gives the real paths of `dist/` and `package.json` of `script-process`. The `package.json` gives the type `module` to the `.js` files of `dist/`. In a product build, the read paths are `<build>/script-host` (with its own `package.json`) and `<build>/scripts`. The environment of each process in the table is empty, except `SystemRoot` on Windows.

No flag depends on the version of Node.js. Node.js 24 rejects `--allow-net` (exit code 9), and on Node.js 25 and later its absence denies the network. Thus `scriptProcessOptions` keeps the option `nodeVersion` only so that a test can show that the lists for `24.16.0` and `26.1.0` are equal.

The product construct process and the construct process of a build lose the permission model, because they run no script (D1, D11). A permission model with `--allow-child-process` and `--allow-worker`, which they need to start the script process, gives no limit for the code of Wishem that they run, and Node.js does not apply it to the child process.

- Alternative: keep `--permission` with `--allow-child-process`, `--allow-worker`, and `--allow-net` on the product construct process. Rejected for the reason above, and because the flags then differ for each version again.

### D5. The network guard

`src/guard.ts` replaces each function that opens or uses a connection or a socket with a function that throws `Object.assign(new Error('A script has no network.'), { code: 'ERR_ACCESS_DENIED' })`. The list: `net.connect`, `net.createConnection`, `net.createServer`, `net.Socket.prototype.connect`, `net.Server.prototype.listen`, `tls.connect`, `tls.createServer`, `dgram.createSocket`, `dgram.Socket.prototype.bind`, `dgram.Socket.prototype.send`, `dgram.Socket.prototype.connect`, `dns.lookup`, `dns.lookupService`, `dns.resolve*`, `dns.reverse`, `dns.Resolver.prototype.*` (the same names), `dns.promises.*` (the same names), `http.request`, `http.get`, `http.createServer`, `https.request`, `https.get`, `https.createServer`, `http2.connect`, `http2.createServer`, `http2.createSecureServer`, and the globals `fetch`, `WebSocket`, and `EventSource`. Each replacement has `writable: false` and `configurable: false`, so an assignment of a script throws a `TypeError` in a module (strict mode), and `Object.defineProperty` throws too. A script imports the same module objects of Node.js, so it gets the guarded functions.

The guard runs on each version of Node.js. On Node.js 25 and later, the permission model also denies the network, so the guard is a second layer there.

- Alternative: the guard as a preload (`--import`). Rejected: the script process loads each script with a dynamic `import()` after its `start` message (also in a build, D11), so the first statements of `process.ts` run before any script. A preload is one more read path and one more file.

### D6. The process guard and the IPC channel

`src/guard.ts` keeps `process.send.bind(process)` for the script process, and then replaces:

- `process.kill` and `process._kill` with a function that throws `ERR_ACCESS_DENIED` with `A script cannot send a signal to a process.`
- `process._debugProcess` and `process._debugEnd` with a function that throws `ERR_ACCESS_DENIED` with `A script cannot start an inspector.`
- `os.setPriority` with a function that throws `ERR_ACCESS_DENIED` with `A script cannot change a process.`
- `process.send` and `process.disconnect` with `undefined` (non-writable, non-configurable).

`process.channel` stays: it has no `send` method, and the receive of messages in the script process needs it. A probe on Node.js 24.16 (2026-11-29, `.superpowers/review/ipc-parent.mjs` with `ipc-child.mjs` and `ipc-child-nochan.mjs`) forks a child with `--permission` that keeps `process.send.bind(process)` and has a listener of `message`. With `process.send`, `process.disconnect`, and `process.channel` hidden, the child gets no message from its parent. With only `process.send` and `process.disconnect` hidden, `hello` and `bye` arrive and the child ends with exit code 0. The file descriptor 3 of the channel stays open, so a script can still write to it (D8).

`process.ts` sends each message through the kept function. The listener of `message` and `disconnect` of `process.ts` stays. A script can still exit the process (`process.exit`), which is a failure of the process (D9).

The product construct process and the construct process of a build start with `--disable-sigusr1` (D4). Thus a `SIGUSR1` from any source does not start their inspector. The workbench process is started by the designer, so it does not get the flag; the process guard is its only layer (Risks).

- Alternative: no IPC channel, and a pipe on standard input and output. Rejected: a pipe is an open file descriptor too, so a script can write to it in the same way.

### D7. A scripts folder holds no symbolic link

`loadScriptSet` and `loadScripts` of `scripts/node` walk the scripts folder with `lstat` before they read it, at each level, and fail with `ScriptError` `<path>: the scripts folder cannot hold a symbolic link.` for the first link in the order of the names. The scripts folder itself can be a link: `scriptProcessOptions` grants its real path. Thus a load at a start fails, and a reload gives `update/reload-failed` (#844). `checkProductScripts` and `wishem build` fail with the same message (`wishem: the product scripts are not correct: …`).

The permission model checks the path that a script gives. A link in a read path leads out of it (#911). With no link in the folder and a bundle with no link, no read path of a script process leads out of itself. The walk runs at each load (the start and each reload), not at each read. A link made between two loads works until the next scan reads the folder. A script has no write permission, so only the designer or the agent makes a link. The README of `scripts` says so.

- Alternative: grant each file of the folder in place of the folder. Rejected: a new helper file then needs a new process.

### D8. The checks of the messages of a script process

The process that starts a script process checks each message that it gets on the IPC channel with `isHostReply(message)` of `script-process/protocol`. The check accepts only the forms of `HostReply`, with each field of the right type, and for the answers `part` and `ready`, an `UpdatePart` with each key of the type of `update` (`begun`, `started`, `fault`, `missed`, `writes` with `set-field` or `clear-field` writes, `version`, `digest`, `reloadError`). The proxy calls the check for each answer of a call, and `startScriptHost` calls it for each other message. A message that fails the check makes the host go down with `The <kind> script process sent a message that is not correct.`: the host kills the process, and the proxy applies no write of that message. This is the shape check that #913 asks for. The host stops the process in place of an ignore of the message: a script that forges a message is not correct, and an ignored answer leaves the call without an answer until its limit of 2 seconds.

Before `startScriptHost` gives the text of a `line` or `watch-line` message to `onLine`, it replaces each control character (U+0000 to U+001F except U+0009, and U+007F to U+009F) with `?`, and cuts the text to 2000 characters. Thus a script cannot write escape sequences to the terminal of the designer.

A script can still write a well-formed answer with the `id` of the pending call on the file descriptor 3, or change the update subsystem in its own process. Such an answer can write a field of a different component, which breaks the **Proposed** rule "A handler writes only the fields of its own component". It gives no network, no file, and no secret: the process that starts the script process opens no file and no connection because of a message, and the store checks each write. The READMEs say so. The check of the allowed writes stays open in #913: the text of a comment for #913 (or of a new issue) is in `.superpowers/issue-913-comment.md`, and "Follow-up" names it.

- Alternative: a check that each write of an answer names a component of the type of its script. Rejected for this change: the parent then needs the map of each version from the sidecars, which only the script process reads (#844, D10). #913 keeps the open part.
- Alternative: a secret key for each answer. Rejected: a script runs in the same process as the code that makes the answer, so it can change that code.

### D9. The product construct process with a script host

The start of the product construct process with `productScripts`:

1. `startScriptHost({ folder, kind: 'product', files: scriptProcessFiles(), byteIndex: 'bytes' (with bytes), callTimeoutMs: 2000, startTimeoutMs: 8000, onLine })`. `onLine` writes each text to the standard output of the product construct process, so the construct manager prints it after `wishem: construct <id>: `. A failed start sends `failed` with the message.
2. Print `product scripts run in the process <pid>` to the standard output.
3. `createProductHub({ model, update: host.update, running, bytes, stepMs })`, `hub.start()`.
4. `attachScriptHost(hub, host, { prefix: '', writeLines: false, onLine, onDown })`. `onLine` writes the fault lines and the reload lines to the standard error. The lines are `the script <name> failed at the event <event>: <message>`, `the scripts are loaded again (version <n>): <names>`, and `the scripts cannot be loaded again: <message>`. `onDown` does step 6.
5. `serveLink` over IPC and `ready`.
6. When the host goes down: print `the product scripts stopped: <message>` to the standard error, send `{ t: 'scripts-down', message }`, and end with exit code 1. `childProcessLauncher` sets the message as the reason of the end, so the construct manager reports `failed` with it.

The limits: a call has 2 seconds, because the launcher pings the product construct process each second and kills it when it does not answer in 5 seconds. A call blocks the main thread of the product construct process, so the call limit must be shorter than the ping limit, with a margin. The start has 8 seconds, because the launcher stops the start after 10 seconds. The texts of `kind: 'product'` are `The product script process did not answer in 2 seconds.`, `The product script process ended with the exit code <code>.`, `The product script process ended with the signal <signal>.`, `The product script process sent a message that is not correct.`, and `the product script process did not start in 8 seconds`.

The kept answers of #845 (D4) do not apply to a product construct: after a failure, the process ends.

`stop` and the disconnect close the host after the hub (`host.close()`: `close`, then `SIGKILL` after 5 seconds). The stop limit of the launcher is 2 seconds, and the reaper of the bridge kills the script process when the product construct process ends, so no script process stays.

- Alternative: keep the product construct running with the kept answers after a failure, as the workbench does. Rejected: a product construct has Stop and Run, which start a new process with new scripts. A handler that does not end gives a failed construct.

### D10. The check of the product scripts

`checkProductScripts(folder, { onLine, answerMs })` forks the bundle `process.js` with `scriptProcessOptions(folder)` and sends `{ type: 'check', folder }`. The script process loads the folder with `loadScripts`, and answers `{ type: 'checked', count }` or `{ type: 'start-failed', message }`. The check passes each `line` message and each line of the standard output and the standard error to `onLine`. The result and the texts are those of `main` (`ProductScriptsCheck`). `product-construct-process.ts` loses `check-scripts`.

### D11. The product build

`wishem build` with `--product-scripts`:

- Copies each file of the product scripts folder to `<build>/scripts/`, after `checkProductScripts` passes (D7 refuses a link). The copy holds no `.wishem/` folder and keeps the names.
- Copies each `.js` file of `dist/` of `script-process` to `<build>/script-host/`, and writes `<build>/script-host/package.json` with `{ "type": "module" }`.
- Bundles `construct.mjs` with no script: the plugin `productScriptsPlugin`, the module `virtual:wishem-product-scripts`, and `src/run/product-scripts.ts` are removed.

`construct.mjs` starts a script host with `files: { process: <build>/script-host/process.js, bridge: <build>/script-host/bridge.js, readPaths: [<build>/script-host] }`, the folder `<build>/scripts`, `kind: 'product'`, `watch: false`, `byteIndex: 'bytes'` with `bytes.json`, the call limit 2 seconds, and the start limit 8 seconds. It prints `wishem: product scripts run in the process <pid>`. A failed start prints `wishem: the product scripts are not correct: <message>` and ends with exit code 1. When the host goes down, it prints `wishem: the product scripts stopped: <message>`, closes the product process, and ends with the exit code of the script process when it ended with a code, else 1. `run.mjs` then ends with that code ("The product process ends when the construct process ends").

`constructProcessOptions(buildFolder, { preload })` gives `--disable-sigusr1` and the preload of a test. The module check permits `product-construct`, `ids`, `reaper`, `script-process`, and `script-host/(host|call-sync|proxy|attach)` of `construct-manager`. `host.ts` does not import the root entry of `script-process`: the default files come from `construct-manager/src/script-files.ts`, so the bundle of `construct.mjs` holds no `new URL(…, import.meta.url)` of the files of `script-process`.

- Alternative: keep the scripts in `construct.mjs` and bundle a second process. Rejected: the bundled scripts run when the bundle loads, before a guard could run, and the build then needs one more Vite build.

### D12. The workbench script process

The workbench script process is the same bundle with `kind: 'workbench'` (the default). Its behavior of #845 stays. Its read paths become those of D4, so a workbench script cannot read the packages of the workbench or the `node_modules` folder of an installed workbench. The guards of D5 and D6 apply. `start.ts` of `workbench-app` passes no new option.

### D13. The Proposed items that this change settles

- **Script host** (glossary, **Proposed**): it starts and calls a script process for the workbench construct and for each product construct. The definition gets the product construct.
- **Workbench script process** (glossary, **Proposed**): it runs the bundle of `script-process`, reads only the bundle and the workbench scripts folder, and has the guards.
- **Product script process** (new, **Proposed**): "The Node.js child process of a product construct process that runs the scripts of the product. It runs the bundle of `script-process` with the permission model and the guards, and it has no link."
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
// HostRequest, HostReply, HostScan, HostState, and ApplyRequest of #845, moved, with:
export type HostRequest =
  | /* … the forms of #845 */
  | { type: 'start'; folder: string; watch: boolean; byteIndex?: string; quietMs?: number; warnEvery?: number }
  | { type: 'check'; folder: string }
export type HostReply = /* … the forms of #845 */ | { type: 'checked'; count: number }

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
  /** Default: `process.versions.node`. The flags do not depend on it. */
  nodeVersion?: string
  platform?: NodeJS.Platform
  env?: NodeJS.ProcessEnv
}
/** `--permission`, `--disable-sigusr1`, and one `--allow-fs-read` for each read path of `files` and the real path of `folder`. */
export const scriptProcessOptions: (folder: string | undefined, context?: ScriptProcessContext) => ScriptProcessOptions
/** `['--disable-sigusr1']` and the empty environment (only `SystemRoot` on Windows). */
export const productConstructProcessOptions: (
  context?: Pick<ScriptProcessContext, 'platform' | 'env'>,
) => ScriptProcessOptions

export interface ScriptHostOptions {
  // … the members of #845 and #896
  /** The texts of the messages. Default `workbench`. */
  kind?: 'workbench' | 'product'
  /** Default: `scriptProcessFiles()`. */
  files?: ScriptProcessFiles
  /** Default true. A product build gives false. */
  watch?: boolean
}

export interface AttachScriptHostOptions {
  // … the members of #845
  /** The prefix of each line. Default `wishem: `. */
  prefix?: string
  /** Default true: one line for each write of a handler. */
  writeLines?: boolean
  /** Replaces the line `the workbench scripts stopped: …`. */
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

`@thrashplay/wishem-product-build`: `constructProcessOptions(buildFolder, { nodeVersion, platform, env, preload })` gives `--disable-sigusr1` and `--import=<preload>` (no `--permission`). `ProductProcessOptions` gets `scriptsFolder?: string` and `scriptFiles?: ScriptProcessFiles` in place of `scripts`.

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
  starting --> failed: start-failed or 8 seconds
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
  B->>S: fork process.js (--permission, --disable-sigusr1, read paths)
  B->>B: startReaper(S)
  B->>S: start (folder, watch)
  S->>S: install the guards, loadScriptSet, watch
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

`PROBE` is the text of a probe script for `Color.ts` of the sample product. `<CM>` is the absolute path of `nodejs/wishem/construct-manager/package.json`, and `<PORT>` is the port of a TCP server of the test:

```ts
import { readFileSync } from 'node:fs'
import net from 'node:net'
import type { Handlers } from './Color.script.gen.js'

const codeOf = (run: () => unknown): string => {
  try {
    const result = run()
    if (result instanceof Promise) {
      result.catch(() => undefined)
    }
    return 'none'
  } catch (error) {
    return String((error as { code?: unknown }).code)
  }
}

export default {
  start: () => ({
    color: JSON.stringify({
      net: codeOf(() => net.connect(<PORT>, '127.0.0.1')),
      fetch: codeOf(() => fetch('http://127.0.0.1:<PORT>/')),
      kill: codeOf(() => process.kill(process.ppid, 'SIGTERM')),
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

| Failure                                                              | Resulting behavior                                                                                                                      | Recovery                                                  |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| A call of the product construct does not end in 2 seconds            | The host kills the script process, the product construct process sends `scripts-down` and ends, and `play` is `failed` with the message | The designer corrects the script and presses Stop and Run |
| The product script process ends (`process.exit`, a crash, `SIGKILL`) | The same, with the exit code or the signal in the message                                                                               | The same                                                  |
| A message that is not correct on the IPC channel                     | The same, with `sent a message that is not correct`; the proxy applies no write of the message                                          | The same                                                  |
| The start of the product script process does not end in 8 seconds    | The product construct process sends `failed`, and the launcher kills it; `play` is `failed`                                             | The same                                                  |
| The product construct process ends with `SIGKILL`                    | The reaper of the bridge kills the product script process about 500 milliseconds later; the reaper of the launcher is not needed        | Stop and Run                                              |
| The workbench process ends with `SIGKILL`                            | The reaper of the launcher kills the product construct process, and the reaper of its bridge kills the product script process           | None needed                                               |
| A script writes a well-formed, forged answer                         | The hub applies it; the store refuses a write that the model does not permit                                                            | Not detected (D8); open in #913; the READMEs name it      |
| A link in the scripts folder                                         | The start or the reload fails with the message of D7                                                                                    | Remove the link                                           |
| A script process of a build fails                                    | `construct.mjs` prints the line, closes the product process, and ends; `run.mjs` ends with the same exit code                           | The end user runs `node run.mjs` again                    |

Each call is idempotent for the record: a call gives the part for one recorded input, and a replay calls again with the same input and gets the same part (#845, D3). A failure applies no write of the failed call, so no write is applied two times.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                                                                                                                                 |
| -------------------------------------- | -------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-script-process`    | private (new)        | minor | New package: the bundle of the script process, the network guard, the process guard, `isHostReply`, `scriptProcessFiles`, and `startReaper`                                                         |
| `@thrashplay/wishem-scripts`           | private              | minor | `watchProductScripts` in `scripts/node`; the loader refuses a symbolic link                                                                                                                         |
| `@thrashplay/wishem-construct-manager` | private              | minor | **Breaking** in 0.x: `scriptProcessOptions` has new read paths and flags and loses `link` and `packageJson`; the product script process; the check in the script process; the check of the messages |
| `@thrashplay/wishem-product-build`     | private              | minor | **Breaking** in 0.x: `constructProcessOptions` gives no permission model; the build holds `scripts/` and `script-host/`, and `construct.mjs` holds no script                                        |
| `@thrashplay/wishem-command`           | private              | patch | `wishem start` and `wishem build` run the scripts in a script process (through `construct-manager` and `product-build`)                                                                             |
| `@thrashplay/wishem-workbench-app`     | private              | patch | The workbench script process reads only the bundle and its folder, and has the guards (through `construct-manager`)                                                                                 |
| `@thrashplay/wishem`                   | private              | patch | The archive holds `script-process`; a workbench script of an installed workbench reads no file of `node_modules`                                                                                    |

No package is published to npm. The changesets (one for each change, `~/.claude/rules/changesets.md`), written by the task that makes the change:

1. `script-process` (minor): New package: the script process of Wishem, a bundle that runs the scripts of a folder with no link.
2. `script-process` (minor): The network guard: each network module of Node.js throws `ERR_ACCESS_DENIED` in a script process.
3. `script-process` (minor): The process guard: a script cannot send a signal, start an inspector, or use `process.send`.
4. `script-process` (minor): `isHostReply` checks a message of a script process.
5. `script-process`, `construct-manager` (minor, the same change across packages): `startReaper` and the files of the script process move to `script-process`; `construct-manager` starts the script process from the bundle (`defaultScriptProcessFiles()`).
6. `scripts` (minor): `watchProductScripts` is in `@thrashplay/wishem-scripts/node`.
7. `scripts` (minor): The loader refuses a scripts folder that holds a symbolic link.
8. `construct-manager` (minor): The script process reads only the bundle of `script-process` and its scripts folder (new flags of `scriptProcessOptions`).
9. `construct-manager` (minor): The host stops a script process that sends a message that is not correct, and removes the control characters of a line.
10. `construct-manager` (minor): Each product construct runs its handlers in a product script process.
11. `construct-manager` (minor): `checkProductScripts` runs the check in a script process.
12. `product-build` (minor): A product build runs its scripts in a script process (`scripts/` and `script-host/`).
13. `command`, `workbench-app`, `@thrashplay/wishem` (patch, the same change across packages): the scripts run in a script process with the guards.
14. `construct-manager`, `script-process` (minor, the same change across packages): The script host takes the options for a product construct (`kind`, `watch`, `prefix`, `writeLines`, `onDown`), and `createProductHub` takes `update`.

## Reconciliation with main

Each delta spec of this change is written against `openspec/specs/wishem/` of `main` (commit `77e0aa07`, which holds #925). Task 1 compares each modified requirement with `main` again after #926. A delta that modifies a requirement holds the current text of `main` with each scenario of `main`, and then the changes of this change. OpenSpec keeps the names of the scenarios of a modified requirement, so three scenarios keep a name of `main` with a new content: "The flags of a product construct process" (now the flags of the product script process), "The read paths are the real folders of the packages" (now the bundle and the scripts folder), and "The installed workbench grants its node_modules folder" (now no `node_modules` folder). In `wishem/architecture/diagrams`, the scenario "A product construct process watches the product scripts" keeps its name and names the product script process.

| Requirement                                                                                                               | Change                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `scripts/script-contract`: "A reloaded script reaches no file, no process, and no secret"                                 | The script process; one new scenario                                                                                    |
| `workbench/construct-manager`: "A product construct process that ends is a failed construct"                              | The message of `process.exit(3)`; one new scenario                                                                      |
| `workbench/construct-manager`: "A product construct process that does not answer is a failed construct"                   | The message of a handler that does not end; one new scenario (`SIGSTOP`)                                                |
| `workbench/construct-manager`: "Each process that loads product scripts runs with the permission model"                   | The product script process, the flags, and the read paths                                                               |
| `workbench/construct-manager`: "The network flag and the Windows variable of a process that loads product scripts"        | No `--allow-net`; the flags of the product construct process                                                            |
| `workbench/construct-manager`: "Each product construct process loads the product scripts at its start and at each change" | The product script process                                                                                              |
| `workbench/construct-manager`: "A running product construct loads a changed script again"                                 | The product script process watches                                                                                      |
| `workbench/construct-manager`: "A reloaded script runs with the permission model of its process"                          | The product script process                                                                                              |
| `workbench/workbench-scripts`: "The workbench script process runs with the permission model"                              | The flags, the read paths, and the guards; two new scenarios                                                            |
| `host-nodejs/cli`: "The command loads the product scripts in each product construct"                                      | The ID of the product script process in the line of a script                                                            |
| `distribution/product-process`: "The hub of the product runs in the construct process"                                    | The script process of the build                                                                                         |
| `distribution/product-process`: "The product process runs the construct in a child process"                               | The script process of the build; one new scenario                                                                       |
| `distribution/product-process`: "The construct process of a product build runs with the permission model"                 | Removed; two added requirements replace it                                                                              |
| `distribution/product-build`: "The product build holds the parts of a product"                                            | `construct.mjs` holds no script; three new scenarios                                                                    |
| `distribution/product-build`: "The product build runs with no other file"                                                 | The script process                                                                                                      |
| `distribution/product-build`: "The product build holds nothing of the workbench"                                          | The script host modules; the trigger of the scenario "A module of the workbench gets into the build"; two new scenarios |
| `architecture/diagrams`: "The container diagram of the runtime units"                                                     | The product script process, the script process of a build, and the package of the script processes                      |
| `architecture/diagrams`: "The component diagram of the workbench process"                                                 | The product script process loads the scripts; one new scenario                                                          |

The added requirements do not conflict with the requirements of `main`. "The terminal shows the process and the output of each product construct" of `main` stays true: the product construct process writes each line of its product script process to its own output. "The product process ends when the construct process ends" of `main` stays true: `construct.mjs` ends with the exit code of its script process (D11). "A script reaches no file, no process, and no secret" of `main` stays true: the code of a script process is its bundle. The Purpose of `wishem/scripts/script-contract` on `main` says that the process that runs the scripts gets `--allow-net` on Node.js 25 and later. A delta has no Purpose, so the archive step of this change replaces that paragraph in `openspec/specs/wishem/scripts/script-contract/spec.md` (see "Blueprint changes" for the text).

## Changes of the same files

Two changes touch the same files. #925 is on `main` (PR #928, commit `77e0aa07`), and the branch holds it. #926 (PR #931, branch `origin/worktree-926-write-through-reference`, plan in `openspec/changes/926-write-through-reference/`) merges first, and this change applies on top of it. Task 1 checks that #926 is on `main`, and stops when it is not.

**#925 (merged).** The files that #925 added or changed, and that this change also changes or must check:

| Shared item                                                                      | #925                                                                                               | This change                                                                                                                                                                           |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/architecture/render.mjs`, `README.md`                                      | The component diagram of the page and the entity diagram of the model folder (and their SVG files) | The container diagram, the component diagram of the workbench process, and the package view (and their SVG files). The label check of each task runs on the `render.mjs` of `main`    |
| `docs/glossary.md`, `docs/concepts.md`                                           | New and changed terms of a component reference                                                     | **Script host**, **Workbench script process**, **Product script process**, **Script process** (D13)                                                                                   |
| `scripts/README.md`                                                              | Two lines (the type of a component field)                                                          | "The loader" (links), "The watch" (`watchProductScripts`)                                                                                                                             |
| `workbench-app/README.md`                                                        | The component field in the product panel                                                           | "Workbench scripts": the read paths and the guards                                                                                                                                    |
| `command/src/cli.refs.guide.test.ts`                                             | New test of the guide of #925                                                                      | Not changed. It has no line of a script process and no flag. Task 11 runs it                                                                                                          |
| `host-nodejs/src/start-construct.ts`                                             | Warnings of the workbench                                                                          | Not changed. It starts no script process and sets no flag                                                                                                                             |
| `workbench-app/scripts/e2e-server.ts`                                            | The option `--refs`                                                                                | Not changed. The option `--scripts` starts the workbench script process with a copy of `workbench/scripts`. Task 11 runs the project that uses it, after the change of the read paths |
| `construct-manager/src/construct-manager.test.ts`, `src/product-changes.test.ts` | New tests                                                                                          | Not changed                                                                                                                                                                           |
| Spec `wishem/architecture/diagrams`                                              | Modifies "The component diagram of the page" and "The entity diagram of the model folder"          | Modifies "The container diagram of the runtime units" and "The component diagram of the workbench process". No requirement is in both                                                 |
| Spec `wishem/scripts/script-contract`                                            | Adds "The type of a component field in a script is a string"                                       | Modifies "A reloaded script reaches no file, no process, and no secret"                                                                                                               |

**Reconcile after #926.** #926 Task 4 changes the files of the script host that this change moves and changes. Because #926 merges first, this change reconciles each item of the list. The last column gives the task that does it.

| Item of #926                                                                                                                                                                                                                            | What this change does                                                                                                                                                                                                                                              | Task     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| `script-host/protocol.ts`: `targets` in `start`, `product` in the state of `apply`, and the reply `refused` (with the input and the problems) in `HostReply`, `HostRequest`, and `HostState`                                            | The protocol moves with these fields to `script-process/src/protocol.ts`. `isHostReply` accepts `refused` with each field of the right type. The check accepts `targets` in `start` and `product` in the state. The test of `isHostReply` lists the form `refused` | 2, 5     |
| `script-host/process.ts`: the target stores and the mode `refuse`                                                                                                                                                                       | The code moves into the bundle. The bundle test shows that the bundle with the second store of the product still imports only `node:*` modules and files of `dist/`                                                                                                | 2        |
| `script-host/host.ts`, `proxy.ts`: `ScriptHostOptions.targets`, `ScriptHost.onRefused`, `stateOf` with `product`, `InputRefusedError` on a `refused` answer                                                                             | Task 5 checks each answer of the proxy with `isHostReply`, including `refused`. Task 6 adds `kind` and `watch` to the same options. A product script process gets no `targets`, so its calls hold no part `product`                                                | 5, 6     |
| `script-host/attach.ts`: the lines of a write into the product and of a refusal                                                                                                                                                         | Task 6 adds `prefix`, `writeLines`, and `onDown`. The tests of #926 for the lines of a write and of a refusal pass with the default options                                                                                                                        | 6        |
| `script-host/fixtures/` (the `Generator` script), `host-refs.test.ts`                                                                                                                                                                   | The fixture is a scripts folder, so it is a read path of its script process. Task 3 runs `host-refs.test.ts` with the new read paths, and Task 4 runs it with the guards. It changes nothing in it. Each new fixture of this change has its own name               | 3, 4     |
| `src/product-construct.refs.test.ts` (`inProcessLauncher`)                                                                                                                                                                              | Not changed. `inProcessLauncher` runs no script process                                                                                                                                                                                                            | 7        |
| `construct-manager/README.md`: "The workbench scripts" (the part `product`)                                                                                                                                                             | The sections of this change are other sections ("The script host", "The trust model of the script process", "The product construct process"). "The script host" keeps the text of the part `product`                                                               | 3, 6     |
| `scripts` (`src/types.ts`, `src/sidecar.ts`, `README.md`)                                                                                                                                                                               | Task 1 changes `src/node.ts`, the loader, and the sections "The loader" and "The watch". The generated file `workbench/scripts/AppBar.script.gen.ts` comes from the generator of #926. The loader of this change reads it as a code file                           | 1        |
| `docs/architecture/render.mjs`, `README.md`, `components-workbench-process-*.svg`: the description of the component diagram of the workbench process (#926 Task 8)                                                                      | Task 3 changes the row of the script bridge and the text of the workbench script process on top of the description of #926. The label check runs after the render                                                                                                  | 3        |
| Spec `wishem/workbench/workbench-scripts`: modifies "The workbench process calls the script process one time for each input", "A handler of the workbench writes the authored state", "A fault of a workbench script holds the scripts" | This change modifies "The workbench script process runs with the permission model". No requirement is in both. Task 1 compares the copied text with `main` again                                                                                                   | 1        |
| Spec `wishem/scripts/script-contract`: modifies five requirements of the sidecar, the context, the handlers, and the generator                                                                                                          | This change modifies "A reloaded script reaches no file, no process, and no secret". No requirement is in both                                                                                                                                                     | 1        |
| Spec `wishem/architecture/diagrams`: adds "The diagrams show the writes through a reference"                                                                                                                                            | This change modifies two other requirements                                                                                                                                                                                                                        | 1        |
| The scripts of `workbench/scripts/`                                                                                                                                                                                                     | The tests of Task 3 and Task 11 that use a workbench script (the installed workbench, the option `--scripts` of `e2e-server.ts`) read the folder after #926 and use a script that exists there. Task 1 lists the folder and reports a removed script               | 1, 3, 11 |
| The reach of a workbench script: the call gets the part `product` (the product model)                                                                                                                                                   | The part `product` is data of the call, not a file, so it does not conflict with the read paths and the guards                                                                                                                                                     | 3        |
| `workbench-app`: `scripts/e2e-server.ts`, `playwright.config.ts`, and the tests `start.refs*.test.ts` of #926                                                                                                                           | Run each of these tests after the merge of #926, and report each change that they need                                                                                                                                                                             | 11       |

## Issues of the same files

| Issue | Type     | What this change does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| #913  | Task     | Task 5 builds the shape check (`isHostReply`). The plan stops the script process on a message with a wrong shape in place of an ignore (D8). The check that a well-formed answer writes only the fields of its own component stays open: the text of a comment for #913 is in `.superpowers/issue-913-comment.md`, and the lead agent posts it.                                                                                                                                                                                                                                                                                |
| #959  | Bug      | Fixed in Task 8. The test "stops the removed script and keeps the other script" of `construct-manager/src/construct-manager.remove.child.test.ts` checks a terminal line right after it waits for the version. Task 8 changes the path of that line (the product script process sends it over IPC), so Task 8 makes the test wait for the line as a known event, with its own limit, before it checks the version, and shows that a break (no line) fails the test.                                                                                                                                                            |
| #947  | Bug      | Not fixed. The test of `workbench-app/src/start.scripts.child.test.ts` checks the reapers of the workbench script process. Task 2 moves the reaper into `script-process` with the same behavior, and the bridge worker still starts it before the script process sends `ready`. The cause of the failure is not known, so the fix needs its own investigation. The new tests of this change check the end of a script process with a known event (the `close` event of the product construct process, which comes when each holder of its standard output, also the product script process, ended), not the number of reapers. |
| #943  | Bug      | Fixed in Task 12. Task 12 changes the container diagram near the label "Starts [child process, detached]" of the product process, and adds two more relationships with that label. Each one gets the two-line form of the other labels, and the label checker shows that no label crosses a group boundary.                                                                                                                                                                                                                                                                                                                    |
| #941  | Bug      | Not fixed. The kept answers of the workbench proxy after a failure during a replay or a reload. A product construct does not use the kept answers (D9: it ends after a failure), so the issue stays for the workbench only.                                                                                                                                                                                                                                                                                                                                                                                                    |
| #885  | Question | The recommended answer is D2. The lead agent updates #885.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| #870  | Feature  | Not done. #870 lets the agent write scripts; this change is the isolation that it needs. The open question decides the version of Node.js for the scripts of the agent.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## The test guide

The expected results are the results **after this change**. On `main`, the product script process does not exist, no guard exists, and the product scripts run in the product construct process: Task 1 (step 1.2) writes the real result of the probe on `main` in "Examples". Each step uses real processes. Run each command from the root of the repository. Terminal 1 runs the command. Terminal 2 runs the other commands.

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
3. Start `play`, paused: `node $RAW --once --send '{"type":"constructs/start","payload":{"construct":"play","running":false}}' | grep '"result"'`. Result: `"ok":true`. Terminal 1 shows `wishem: construct play runs in the process <P>`, then `wishem: construct play: product scripts run in the process <S>`, then `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`. Set `PLAY` to that address. `ps -o pid=,ppid=,args= -p <S>` prints `<S> <P>` and an `args` that holds `--permission`, `--disable-sigusr1`, `--allow-fs-read=<repo>/nodejs/wishem/script-process/dist`, `--allow-fs-read=<repo>/nodejs/wishem/script-process/package.json`, `--allow-fs-read=<G>/scripts`, and `script-process/dist/process.js`, and no `--allow-net`. `ps -o args= -p <P>` holds `--disable-sigusr1` and no `--permission`.
4. `node $RAW --url $PLAY --once | node -e "$PART" store | grep -o '{\\"net[^}]*}'`. Result: the JSON of "Examples" after this change (each code `ERR_ACCESS_DENIED`, and `send` `undefined`). Terminal 3 shows no `connection` line. Terminal 1 shows no line `Debugger listening`, and the command still runs.
5. Send `SIGUSR1` to the product construct process: `kill -USR1 <P>`. Result: terminal 1 shows no line `Debugger listening`. `node $RAW --url $PLAY --once | grep -c welcome` prints `1`.
6. A link in the folder: `ln -s "$G/model/state.json" "$G/scripts/link.json"`. Result: terminal 1 shows `wishem: construct play: the scripts cannot be loaded again: link.json: the scripts folder cannot hold a symbolic link.` `node $RAW --url $PLAY --once | node -e "$PART" update` prints a `reloadError` whose `message` holds that text. Remove the link: `rm "$G/scripts/link.json"`. Result: terminal 1 shows no new line, or `wishem: construct play: the scripts are loaded again (version <n>): …` when the content differs from the last load.
7. A message that is not correct: write `FORGE` of "Examples" to `$G/scripts/Color.ts` with `$SAVE`. Stop and start `play`: `node $RAW --once --send '{"type":"constructs/stop","payload":{"construct":"play"}}'` and the command of step 3. Result: the four lines of "Examples" for `FORGE`, and `node $RAW --once | node -e "$PART" constructs` shows `play` with the status `failed` and the message `The product script process sent a message that is not correct.` `ps -p <S2>` (the ID of the new line `product scripts run in the process <S2>`) prints no process.
8. A handler that does not end: write to `$G/scripts/Count.ts` the text `export default { 'time/advance': () => { for (;;) {} } }`. Stop `play`, and start it with `"running":true`. Result: at most 7 seconds later, terminal 1 shows `wishem: construct play: the product scripts stopped: The product script process did not answer in 2 seconds.` and `wishem: construct play failed: The product script process did not answer in 2 seconds.`, and the workbench link still answers: `node $RAW --once | grep -c welcome` prints `1`.
9. Stop terminal 1 with Ctrl+C. Result: exit code 0. `ps -o pid= --ppid <P>` prints nothing, and `pgrep -f "$G/scripts"` prints nothing.
10. A product build: copy the sample scripts again (`rm -r "$G/scripts" && cp -r nodejs/wishem/sample-product/scripts "$G/scripts"`), and run `node nodejs/wishem/command/dist/cli.js build --product "$G/product" --product-scripts "$G/scripts" --product-views nodejs/wishem/sample-product/views/react --out "$G/out/game"`. Result: `wishem: build at <G>/out/game` and `wishem: archive at <G>/out/game.tar.gz`, exit code 0. `ls "$G/out/game"` prints the files of "Examples", with `script-host` and `scripts`. `grep -c "COLORS" "$G/out/game/construct.mjs"` prints `0`, and `grep -c "COLORS" "$G/out/game/scripts/Color.ts"` prints `2` (two lines).
11. Terminal 1: `cd "$G/out/game" && node run.mjs --port 0`. Result: the first line is `wishem: product scripts run in the process <S3>`, then the lines of the page and of the link. `ps -o ppid=,args= -p <S3>` prints the ID of the process `construct.mjs` and an `args` that holds `--permission`, `--disable-sigusr1`, `--allow-fs-read=<G>/out/game/script-host`, `--allow-fs-read=<G>/out/game/scripts`, and `script-host/process.js`. `ps -o args= -p <ID of construct.mjs>` holds `--disable-sigusr1` and no `--permission`. Stop with Ctrl+C. Result: exit code 0, and no process of the build stays (`pgrep -f "$G/out/game"` prints nothing).
12. A link at the build: `ln -s "$G/model/state.json" "$G/scripts/link.json"`, and run the command of step 10 with `--out "$G/out/game2"`. Result: the error case of "Examples", exit code 1, and `ls "$G/out"` prints no `game2`.

The automated tests of the guide:

- Two files of `command/src/` run steps 2 to 9 with real processes (Task 13): `cli.isolation.guide.test.ts` (steps 2 to 6) and `cli.isolation-fail.guide.test.ts` (steps 7 to 9). Each test uses the command `dist/cli.js start` with `--port 0` on a `mkdtemp` folder, a link client of the hub library, and a TCP server of the test on port 0. It writes each file that the watch reads with a temporary file and a rename. Each wait is for a known event: a line of the output of the command (found after the position of the change), a `welcome` message of a new link client, an event of a port whose part holds the new value, the `connection` event of the server (for a check that it did not come, the test waits for the `applied` event of the input of the probe and then checks the count), or the exit of the command. No wait is a fixed delay or a poll. Margin: each wait has its own limit of 10 seconds (the expected time of each step is less than 2 seconds; the call limit of step 8 is 2 seconds, so the expected time of its wait is about 2.5 seconds, and 10 seconds is more than 3 times that). The implementer measures the times and gives them in the report. Each file holds one test: steps 2 to 6 have 7 waits and a test timeout of 90 seconds, and steps 7 to 9 have 6 waits and a test timeout of 80 seconds. Each test timeout is more than the sum of its waits and of its other actions (the start, the writes, and the cleanup). With the hooks (10 seconds each), each file ends in less than 140 seconds. `afterEach` closes each link client and the server, sends `SIGTERM` to the process group of each command that did not end and waits for its exit, checks that no process of a line `runs in the process <pid>` stays, and then sends `SIGKILL` to what stays. After the graceful end of step 9, the test checks that no process of the process group of the command stays.
- Two files of `product-build/tests/` run steps 10 to 12 (Task 12). `isolation.guide.test.ts` runs steps 10 and 11: one build in `beforeAll` (hook timeout 60 seconds; the expected time is less than 15 seconds) and one test with `node run.mjs --port 0` (4 waits of 10 seconds, test timeout 55 seconds), 115 seconds in all. `isolation-link.guide.test.ts` runs step 12: one test with the build that has a link (one wait of 30 seconds, test timeout 40 seconds).
- The tests of Tasks 1 to 12 test each scenario of the specs with `startScriptHost`, `childProcessLauncher`, `checkProductScripts`, or a real build. "Each break of the isolation is a test that fails when the isolation is removed" lists them.
- No test of this change sends a signal or an event during a start: each test waits for the line `link at`, the line `product scripts run in the process`, or the end of the start, before its first input, its first file change, or its signal. A test of a start that does not end (the start limit of 8 seconds) holds nothing: it waits for the result of the start. Thus no hold point is necessary.
- No step of this change restores a state (no rewind, no undo, no replay). The tests of #844 and #845 that rewind a product construct keep their histories, in which each restored value differs from the current value.

**Each break of the isolation is a test that fails when the isolation is removed.**

| Break                                              | Test (task)                                                                                                                                                           | The isolation that the test removes to fail                |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| A script opens a connection (Node.js 24)           | `host-guards.test.ts` "denies each network module" and "the guard cannot be replaced" (Task 4); `construct-isolation.test.ts` "a script opens a connection" (Task 12) | The network guard (`installNetworkGuard`)                  |
| A script reads a file of a package                 | `host-reach.test.ts` "a script reads a file of a package" and "a package through a link of pnpm" (Task 3)                                                             | The read paths of the bundle (restore the package folders) |
| A script reads a file through a link of its folder | `scripts/src/links.test.ts` (Task 1) and `construct-manager.links.child.test.ts` (Task 8)                                                                             | The check of the links of D7                               |
| A script writes to the IPC descriptor              | `host-messages.test.ts` "a message that is not correct" and "an answer with a part that is not correct" (Task 5); `product-construct-faults.child.test.ts` (Task 8)   | `isHostReply` in the host and the proxy                    |
| A script calls `process.send`                      | `host-guards.test.ts` "a script has no send" (Task 4)                                                                                                                 | The removal of `process.send` in the guard                 |
| A script calls `process._debugProcess()`           | `host-guards.parent.test.ts` "a script cannot start an inspector" (Task 4)                                                                                            | The process guard                                          |
| A `SIGUSR1` to the product construct process       | `product-construct-isolation.child.test.ts` "SIGUSR1 starts no inspector" (Task 7)                                                                                    | `--disable-sigusr1` of `productConstructProcessOptions`    |
| A script sends a signal to its parent              | `host-guards.parent.test.ts` "a script cannot send a signal" (Task 4)                                                                                                 | The process guard                                          |
| An escape sequence in a line                       | `host-messages.test.ts` "a line holds no control character" (Task 5)                                                                                                  | The replacement of the control characters                  |
| A script imports a package of the bundle closure   | `script-process/src/bundle.test.ts` (Task 2)                                                                                                                          | The bundle (an `external` entry for a package)             |

Each implementer shows the failing run of each of these tests with the isolation removed, and then restores it (the rules of `tasks.md`).

## Risks / Trade-offs

- [Node.js 24 has no boundary for the network] → The network guard stops each public API, but a script that attacks can find an internal handle (for example of its standard output) and open a socket with it. The READMEs say that only Node.js 25 and later deny the network to code that attacks. The open question gives the options.
- [The Node.js 25 path has no automated test] → CI and the machine run Node.js 24. The flag test shows that no list has `--allow-net`, and the probe of #885 shows the behavior of Node.js 25. A person with Node.js 25 or later can run steps 2 to 4 of the guide, which give the same result there.
- [A well-formed, forged answer] → It can write a field of a different component (D8). It gives no network, no file, and no secret. The READMEs say so, and #913 keeps the open check.
- [The workbench process has no `--disable-sigusr1`] → A script can still not call `process.kill` or `process._debugProcess` (D6). The designer starts the workbench process, so a flag needs a change of the launcher of the workbench; the READMEs name it as a limit.
- [Each input of a product construct is one call between two processes] → One call takes about 1 millisecond (#845, Task 1). The clock sends 20 inputs in each second at the default step, so the cost is about 2 percent of one core. Task 7 measures it and gives the time in its report.
- [The main thread of a product construct process waits during a call] → The link and the ping wait too, for at most 2 seconds. The ping limit is 5 seconds.
- [`tsdown.config.d/` is not an input of the root turbo task `build`] → `nodejs/wishem/script-process/turbo.json` adds it as an input (D3), so no stale `dist/` stays after a change of an entry. The implementer checks that `pnpm sync` leaves the file as it is.
- [A script cannot import a value of a package] → The contract already permits only type imports and the helper files of the folder (`scripts/README.md`). A build of `main` bundled such an import; after this change, the load fails with a message that names the code file.
- [The product build needs type stripping at run time] → The build copies the `.ts` files. Node.js 24 strips types by default, and the product build needs Node.js 24 or later (`main`).

## Migration Plan

1. No model folder and no script of the repository changes. Each script of the repository uses only type imports and the helper files of its folder.
2. A product build of `main` keeps working: it holds its scripts in `construct.mjs`. A new build has `scripts/` and `script-host/`.
3. A scripts folder with a symbolic link does not load after this change. The fix: replace the link with a copy of the file.
4. Rollback: revert the merge commit. The package `script-process` then does not exist, and the product construct process runs the scripts again.

## Blueprint changes

- `glossary.md`: the four terms of D13.
- `concepts.md`: the section of the workbench scripts names the script process, its read paths, and the guards; the section of the product construct names the product script process.
- `rules.md`: the text of R4 names "the handlers run in a script process" in place of "the handlers run in the workbench script process".
- `nodejs/wishem/CLAUDE.md`: the line of the new package `script-process`, and the lines of `construct-manager` (the product script process, `startReaper` exported again), `scripts` (`watchProductScripts`), and `product-build` (`scripts/` and `script-host/`).
- `architecture/README.md` and `render.mjs`: "The container diagram" (Tasks 2, 3, 9, 10, 12).
- `openspec/specs/wishem/scripts/script-contract/spec.md`, the Purpose (the archive step replaces the second paragraph): "A script is the trusted code of the designer. The permission model of Node.js does not give security against code that is written to attack. The rule of #839 also forbids a network connection. Each script process runs with no link and with no `--allow-net`, so on Node.js 25 and later the permission model denies the network. On Node.js 24, which has no permission for the network, the network guard of the script process denies the network modules of Node.js. The guard is not a boundary against code that attacks."
- The READMEs of `script-process` (new), `construct-manager` ("The trust model of a process that loads product scripts", "The script host", "The trust model of the script process", "The product construct process", "The check of the product scripts"), `scripts` ("The loader", "The watch"), `product-build` (the files of a build, the flags), `workbench-app` ("Workbench scripts"), `command` (the product scripts), and `workbench-archive` (the archive holds `script-process`).
- The guide of the agent (`nodejs/wishem/agent/guide/script-api.md`): a script has no network on each version, cannot read a file outside its folder, and cannot use a symbolic link.

## Open Questions

1. **Question #885: the network part of the rule (for the owner).** The recommended answer is D2 (options 2 and 4 of #885, with the network guard on Node.js 24), and the plan follows it. The options:
   1. **(Recommended)** The isolation of this change. Node.js 25 and later deny the network to each script process. On Node.js 24, the network guard gives the rule to an author who does not attack. Wishem keeps Node.js 24 as its minimum. #870 decides if the scripts of the agent need Node.js 25 or later.
   2. The isolation of this change, and a minimum version of Node.js 25 or later (for example Node.js 26) for the workbench and for a product build with scripts. It gives the full rule on each supported version. It changes the engines and the CI of the repository, which is outside `nodejs/wishem/` and needs the permission of the owner.
   3. The isolation of this change, and a Linux network namespace (option 3 of #885) for each script process on Node.js 24 when the computer permits it. It works only on Linux and needs privileges or a tool on the computer of the end user.
   4. Option 1 of #885 only (the rule for the author, with no enforcement). Rejected by the plan: #911 asks for the isolation.

No other question is for the owner. No decision of this change changes an **Agreed** item.

## Follow-up

- The lead agent updates #885 with D2 and the options.
- The lead agent posts the text of `.superpowers/issue-913-comment.md` as a comment on #913 (or opens a new issue with the label `app:wishem` and the type `Task` from it): the check that a well-formed answer writes only the fields of its own component stays open.
- The finisher adds a comment to #870: each script runs in a script process with the read paths of D4 and the guards of D5 and D6; a forged, well-formed answer can write a field of a different component (D8, #913); the open question decides the version of Node.js.
- The archive step replaces the Purpose of `script-contract` (see "Blueprint changes").
- The finisher adds a comment to #947: the reaper moved to `script-process` with the same behavior (Task 2).
