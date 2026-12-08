---
issue: https://github.com/twin-digital/opus/issues/1616
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

After #1199, the product construct of `play` and its task process still read each package of both sides by its path, because they read all of `node_modules/.pnpm`. They keep this read access only because Node.js fixes the read paths at the start of a process, and a package that a wish adds while `play` runs must load with no manual step (result step 1 of #967). This change gives `play` and its task process only the slot folders of the product side, and starts `play` again automatically with its state when an install adds a package that it does not read.

## What Changes

- The product construct process of `play` and its task process read `product/node_modules` and one slot folder for each package of the closure of the product, as the check and the workbench processes do after #1199. A product script cannot read a package of the workbench by its path.
- At a load of the product scripts in `play`, when the product has a package whose slot folder `play` does not read, no task runs, and the part `update` holds no fault, the workbench starts a new product construct process. The new process gets the store, the time, the bytes, the tasks, the version of the scripts, and the port of the link of the earlier process. It loads the new package. The process id changes. The count, the time, and the link address stay.
- When a task runs or a fault is held at that load, the load fails with `The package <name> was installed after the start of play. Play starts again to load <name> when no task runs and no fault is held.`, and `play` starts again at the first moment when no task runs and no fault is held. No save is necessary.
- The step back of `play` reaches back only to the restart.
- A renderer on the link of `play` (the stage of the workbench, or a page that uses `connectLink`) connects again to the same address.
- A restart of `play` removes the entries of the product from `restart` of the install status, so the callout `New versions` shows no false text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/project-packages`: the slot read paths go to each process that loads the scripts of a project; no script reads a package of the other side by its path; the warning of a long command line in `play`; the message of a new package in `play`.
- `wishem/workbench/construct-manager`: the restart of `play` after an install, the state that it keeps, its failures, and the step back after it.
- `wishem/workbench/package-state`: "A product script imports the new package" starts `play` again with its state.
- `wishem/workbench/stage`: the stage connects again after a restart of `play`.
- `wishem/workbench/packages-panel`: the callout `New versions` after a restart of `play`.

## Impact

- `@thrashplay/wishem-hub` and `@thrashplay/wishem-host-nodejs`: the close of the link server with no stop of the hub.
- `@thrashplay/wishem-scripts`: the product text of `deniedPackage` in `readScriptSources`.
- `@thrashplay/wishem-construct-manager`: the launcher of `play`, the product construct process, `createProductHub`, the task relay, the construct manager.
- `@thrashplay/wishem-workbench-app`: `start.ts` connects the restart to the package storage; the stage test; README.
- `@thrashplay/wishem` (`workbench-archive`): the guide test.
- Docs: `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/milestones/script-packages.md`, `nodejs/wishem/docs/architecture/README.md` (text only).
- It needs the change of #1199 (`1199-side-read-paths`) merged and archived before the apply.
