---
issue: https://github.com/twin-digital/opus/issues/1199
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

A script of one side can read each package of the other side by its path, because each script process reads all of `node_modules/.pnpm`. The final review of #968 found this (F-I3). The rulings of 2026-12-08 on #1199 give the check of the product scripts, the workbench script process, and its task process read access only to the package folders of the closure of their side, and set the rule for a package that an install adds while the workbench script process runs. Issue #1616 gives the same read access to `play` and to its task process.

## What Changes

- The check of the product scripts, the workbench script process, and its task process read `<side>/node_modules` and one slot folder `node_modules/.pnpm/<slot>/node_modules` for each package of the closure of the side. They do not read the rest of `node_modules/.pnpm`. The closure comes from the links of `node_modules` (`sidePackageFolders`), after the link check.
- `play` and its task process keep the read paths of today: `product/node_modules` and the whole `node_modules/.pnpm`. `play` loads a package that an install adds after its start with no restart, as today.
- When the slot read paths do not fit on the command line, the process reads the whole `node_modules/.pnpm`, and the start of the workbench script process prints one warning.
- The workbench script process starts again at the first load of the scripts after an install that adds or changes a package folder of the workbench side, when no task of its task process runs and the part `update` holds no fault. The hub, the record, and the version of the scripts stay. While a task runs, the old process stays, and a failed load says `The package <name> was installed after the start of the workbench scripts. Restart the workbench to load <name>.`
- After a rewind across that restart, the workbench reloads the set of the new process, also when no file changes.
- A restart of the workbench script process removes the workbench entries from the callout `New versions`. The workbench line of the callout says `Save a workbench script to load <it|them> in the workbench scripts.`

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/project-packages`: the slot read paths of the check, the workbench script process, and its task process; the read of a package of the other side by its path is refused in these processes and stays possible in `play`; the folders of the read paths; the limit of the command line.
- `wishem/workbench/workbench-scripts`: the restart of the workbench script process after an install, and the rewind across it.
- `wishem/workbench/packages-panel`: the workbench line of the callout `New versions`, and the callout after a restart of the workbench script process.
- `wishem/update/update-subsystem`: a reload from a version whose code the process does not hold, when the process holds the digests of that version.

## Impact

- `@thrashplay/wishem-scripts`: `packageReadPaths`, `isStorePackageFolder`, a new helper for a refused package read.
- `@thrashplay/wishem-construct-manager`: `scriptProcessOptions`, the watch of the scripts, the script host, its protocol, the proxy, the task process, `attachScriptHost`.
- `@thrashplay/wishem-update`: the script library and the reload.
- `@thrashplay/wishem-host-nodejs`: the package storage removes the workbench entries of the install status after a restart.
- `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem` (`workbench-archive`): the callout `New versions`, the tests of the test guide, the READMEs.
- Docs: `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/milestones/script-packages.md`.
- PR #1581 (#1567) changed some of the same files. It is merged on `main`, and the branch of this change holds it (see design "Changes of the same files").
