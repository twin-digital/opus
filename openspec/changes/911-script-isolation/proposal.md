---
issue: https://github.com/twin-digital/opus/issues/911
milestone: https://github.com/twin-digital/opus/milestone/24
---

# Proposal

## Why

The **Agreed** rule of #839 says that a script has "no network, no file, no secret". On `main`, the scripts of a product run in the product construct process, which serves the link, so the permission model of Node.js cannot deny the network there. The permission model is also not a boundary against code that attacks: a script can follow a symbolic link out of a read path, write to the open file descriptor of the IPC channel, or call `process._debugProcess()`. The milestone "Agent in the workbench" (#870) lets the agent write scripts, so each script must run in an isolated process first. This change builds that isolation and gives the recommended answer to Question #885 (the network part of the rule).

## What Changes

- The handlers of a product construct run in a **product script process**: a child process of the product construct process, with no link and no port. The product construct process holds the hub and the update proxy of #845, and makes one synchronous call for each input. The product construct process never imports a script.
- The construct process `construct.mjs` of a product build runs the scripts in a script process of the build in the same way. The build holds the folder `scripts/` (a copy of the product scripts) and the folder `script-host/` (the bundle of the script process) in place of the scripts in `construct.mjs`.
- The check of the product scripts (`checkProductScripts`) runs in the script process.
- A new private package `@thrashplay/wishem-script-process` holds the script process as one bundle with no import of a package. Each script process (the workbench script process, the product script process, the script process of a build, and the check) reads only the bundle and its scripts folder. **BREAKING** for a script that imports a value of a package: the import fails. The contract of a script already permits only type imports and the helper files of its folder.
- The network part of the rule (Question #885): no script process gets `--allow-net`, so Node.js 25 and later deny the network. On Node.js 24, a network guard in the script process denies the network modules of Node.js. The guard is not a boundary against code that attacks.
- A process guard in the script process: a script cannot send a signal to a process, start the inspector of a process (`process._debugProcess()`), or use `process.send`. The product construct process and the construct process of a build run with `--disable-sigusr1`.
- The loader refuses a scripts folder that holds a symbolic link.
- The process that starts a script process checks each message of the IPC channel. A message that is not correct stops the script process. This is the shape check of #913; the check of the allowed writes of a well-formed answer stays open in #913. The text of a line of a script loses its control characters.
- The product construct process and the construct process of a build run with no permission model, because they import no script.
- `watchProductScripts` moves to `@thrashplay/wishem-scripts/node`. The reaper moves to the new package. `@thrashplay/wishem-construct-manager` exports both again.
- **BREAKING** (private packages): `scriptProcessOptions` of `construct-manager` and `constructProcessOptions` of `product-build` give new flags. A handler that does not end, or that ends its process, makes the product construct `failed` with a message that names the product script process.

## Capabilities

### New Capabilities

- `wishem/scripts/script-isolation`: the script process as the only process that runs a script, its read paths, the network and the process guards, the flags for each version of Node.js, the scripts folder with no symbolic link, and the check of the messages of the IPC channel.

### Modified Capabilities

- `wishem/scripts/script-contract`: a reloaded script runs in the script process of its construct.
- `wishem/workbench/construct-manager`: the product script process of each product construct, the flags of the product construct process and of the check, the load and the reload of the scripts in the product script process, and the messages of a failed product construct.
- `wishem/workbench/workbench-scripts`: the flags and the read paths of the workbench script process, and the network on Node.js 24.
- `wishem/host-nodejs/cli`: the process that prints a line of a script at its load.
- `wishem/distribution/product-process`: the script process of a build, and the flags of the construct process.
- `wishem/distribution/product-build`: the folders `scripts/` and `script-host/` of a build, and the bundles that hold no script.
- `wishem/architecture/diagrams`: the product script process and the script process of a build in the container diagram, the new package, and the table of the component diagram of the workbench process.

## Impact

- Packages: a new private package `script-process`, and changes in `scripts`, `construct-manager`, `product-build`, `command`, `workbench-app`, and `workbench-archive` (see "Package Impact" in `design.md`).
- The plan builds on #843, #844, #845, and #896, which are on `main`. Two other changes touch the same files: #925 (component field) and #926 (write through a reference). `design.md` names each shared file and requirement.
- Each input of a product construct becomes one call between two processes. A call takes about 1 millisecond for the sample product (#845, Task 1).
- The architecture document gets two containers, one package, and changed relationships.
