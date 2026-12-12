---
issue: https://github.com/twin-digital/opus/issues/911
milestone: https://github.com/twin-digital/opus/milestone/24
---

# Proposal

## Why

The **Agreed** rule of #839 says that a script has "no network, no file, no secret". On `main`, the scripts of a product run in the product construct process, which serves the link, so the permission model of Node.js cannot deny the network there. The permission model is also not a boundary against code that attacks: a script can follow a symbolic link out of a read path, write to the open file descriptor of the IPC channel, or call `process._debugProcess()`. The milestone "Agent in the workbench" (#870) lets the agent write scripts, so each script must run in an isolated process first. This change builds that isolation, with the answer of the owner to Question #885 (the network part of the rule).

## What Changes

- The handlers of a product construct run in a **product script process**: a child process of the product construct process, with no link and no port. The product construct process holds the hub and the update proxy of #845, and makes one synchronous call for each input. The product construct process never imports a script.
- The construct process `construct.mjs` of a product build runs the scripts in a script process of the build in the same way. The build holds the folder `scripts/` (a copy of the product scripts) and the folder `script-host/` (the bundle of the script process) in place of the scripts in `construct.mjs`.
- The check of the product scripts (`checkProductScripts`) runs in the script process.
- A new private package `@thrashplay/wishem-script-process` holds the script process as one bundle with no import of a package. Each script process (the workbench script process, the product script process, the script process of a build, and the check) reads only the bundle and its scripts folder. **BREAKING** for a script that imports a value of a package: the import fails. The contract of a script already permits only type imports and the helper files of its folder.
- The network part of the rule (Question #885, answered by the owner on 2026-11-30): each script runs in a script process that serves no link and gets no `--allow-net`, so the permission model of Node.js 26 denies the network. The permission model does not protect against malicious code. The scripts that the agent writes (#870) can still need an operating system sandbox.
- **BREAKING** for a player: a product build needs Node.js 26 or later, as the repository does (#977). This is a decision of the lead that follows from the answer to #885.
- A process guard in the script process: a script cannot send a signal to a process, start the inspector of a process (`process._debugProcess()`), change the flags of V8, write a diagnostic report, read the certificates of the computer, or use `process.send`. A script process has no database module (`--no-experimental-sqlite`), because the permission model does not limit `node:sqlite`. The product construct process and the construct process of a build run with `--disable-sigusr1`.
- The loader refuses a scripts folder that holds a symbolic link.
- The process that starts a script process checks each message of the IPC channel. A message that is not correct stops the script process. This is the shape check of #913; the check of the allowed writes of a well-formed answer stays open in #913. No field of a message selects a process, a file, or a connection of the parent: the ID of the script process comes from the process that started it.
- The streams of a script process are pipes. One filter removes the control characters of each printed text of a script and bounds its length.
- A script process ignores `SIGINT` and `SIGTERM`, and a requested stop prints no failure.
- The product construct process and the construct process of a build run with no permission model, because they import no script.
- `watchProductScripts` moves to `@thrashplay/wishem-scripts/node`. The reaper moves to the new package. `@thrashplay/wishem-construct-manager` exports both again.
- **BREAKING** (private packages): `scriptProcessOptions` of `construct-manager` and `constructProcessOptions` of `product-build` give new flags. A handler that does not end, or that ends its process, makes the product construct `failed` with a message that names the product script process.

## Capabilities

### New Capabilities

- `wishem/scripts/script-isolation`: the script process as the only process that runs a script, its read paths, its flags, that it has no network, the process guard, the scripts folder with no symbolic link, and the check of the messages of the IPC channel.

### Modified Capabilities

- `wishem/scripts/script-contract`: a reloaded script runs in the script process of its construct.
- `wishem/workbench/construct-manager`: the product script process of each product construct, the flags of the product construct process and of the check, the load and the reload of the scripts in the product script process, and the messages of a failed product construct.
- `wishem/workbench/workbench-scripts`: the flags and the read paths of the workbench script process, and that it has no network.
- `wishem/host-nodejs/cli`: the process that prints a line of a script at its load.
- `wishem/distribution/product-process`: the script process of a build, the flags of the construct process, and Node.js 26.
- `wishem/distribution/product-build`: the folders `scripts/` and `script-host/` of a build, the bundles that hold no script, and Node.js 26.
- `wishem/architecture/diagrams`: the product script process and the script process of a build in the container diagram, the new package, and the table of the component diagram of the workbench process.

## Impact

- Packages: a new private package `script-process`, and changes in `scripts`, `construct-manager`, `product-build`, `command`, `workbench-app`, and `workbench-archive` (see "Package Impact" in `design.md`).
- The plan builds on #843, #844, #845, and #896, which are on `main`. #925 (component field), #926 (write through a reference), and #977 (Node.js 26) changed the same files, and are on `main`. `design.md` names each shared file and requirement.
- Each input of a product construct becomes one call between two processes. A call takes about 1 millisecond for the sample product (#845, Task 1).
- The architecture document gets two containers, one package, and changed relationships.
