---
issue: https://github.com/twin-digital/opus/issues/1199
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

A script of one side can read each package of the other side by its path, because each script process reads all of `node_modules/.pnpm`. The final review of #968 found this (F-I3). The ruling of 2026-12-08 on #1199 (option B) gives each side read access only to the package folders of its own closure, and sets the rule for a package that an install adds while a script process runs.

## What Changes

- Each process that loads the scripts of a project side reads `<side>/node_modules` and one slot folder `node_modules/.pnpm/<slot>/node_modules` for each package of the closure of the side. It does not read the rest of `node_modules/.pnpm`. The closure comes from the links of `node_modules` (`sidePackageFolders`), after the link check.
- When the read paths do not fit on the command line, the process reads the whole `node_modules/.pnpm`, and the start prints one warning.
- **BREAKING (behavior):** `play` does not load a package that an install adds after the start of `play`. A script that imports it does not load, and the part `update` of `play` holds the reload error `The package <name> was installed after the start of play. Press Stop and Run to load <name>.` After **Stop** and **Run**, the import works.
- The workbench script process starts again at the first load of the scripts after an install that adds a package folder of the workbench side, when no task of its task process runs. The hub, the record, and the version of the scripts stay. While a task runs, the old process stays, and a failed load says `Restart the workbench to load <name>.`
- The check of the product scripts and the task process of `play` start a new process for each use, so they get the read paths of the time of their start.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/project-packages`: the read paths of a side are its slot folders; the read of a package of the other side by its path is refused; the folders of the read paths; the limit of the command line.
- `wishem/workbench/package-state`: a product script that imports a package that was added during `play` loads after Stop and Run; a workbench script loads it after the automatic restart.
- `wishem/workbench/workbench-scripts`: the restart of the workbench script process after an install.
- `wishem/update/update-subsystem`: a reload from a version whose code the process does not hold, when the process holds the digests of that version.

## Impact

- `@thrashplay/wishem-scripts`: `packageReadPaths`, `isStorePackageFolder`, a new helper for a refused package read.
- `@thrashplay/wishem-construct-manager`: `scriptProcessOptions`, the watch of the scripts, the script host, its protocol, the proxy, the task process, `attachScriptHost`.
- `@thrashplay/wishem-update`: the script library and the reload.
- `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem-workbench-archive`: the tests of the test guide, the READMEs.
- Docs: `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/milestones/script-packages.md`.
- Draft PR #1581 (#1567) changes some of the same files. It merges before the apply (see design "Changes of the same files").
