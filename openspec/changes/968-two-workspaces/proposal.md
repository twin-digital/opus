---
issue: https://github.com/twin-digital/opus/issues/968
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

A script cannot import a package from the npm registry. The brief #967 gives the decisions of the owner: a project is a pnpm workspace with the packages `workbench/` and `product/`, and Wishem provides a pinned pnpm. This change makes that base. The inputs, the Packages panel, the product build, and the tools of the agent (#969 to #971) build on it.

## What Changes

- `@thrashplay/wishem` depends on the npm package `pnpm` with the exact version `11.25.0`. The workbench runs `pnpm.mjs` of that package with its own Node.js (`process.execPath`). The designer installs no package manager.
- `wishem new` also writes `pnpm-workspace.yaml`, `workbench/package.json`, and `product/package.json`, and puts `node_modules/` in `.gitignore`.
- `wishem workbench` in a project with no `pnpm-workspace.yaml` writes the three files (no file that exists is replaced) and prints one line.
- `wishem workbench` prints a warning for each `package-lock.json` or `yarn.lock` in the project.
- At each start, `wishem workbench` runs `pnpm install` once, before the workbench starts. The install runs no install script and no pnpmfile of the project: the workspace file has an empty `allowBuilds` (the pnpm 11 name of `onlyBuiltDependencies`), and the workbench adds `--ignore-scripts` and `--ignore-pnpmfile`. The workbench also pins the layout of `node_modules` on the command line, and the workspace file has `hoistWorkspacePackages: false`, so a setting of the user cannot move a package out of the read paths. A failed install prints the error and a warning, and the workbench starts.
- A process that loads the scripts of a project (the workbench script process, the product construct process, and the check process) reads `<side>/node_modules` and `node_modules/.pnpm` of the project. A link of `node_modules` that leaves the project gives that side no package read path, and the start prints a warning. Node.js resolves a script import from `<side>/node_modules` only, so a product script finds only the packages of `product/`, and a workbench script only the packages of `workbench/`.
- `checkScript` checks a script against the packages and the types of its side. An import of a package of the other side is a problem with its own text. A value import of a package of `devDependencies` is a problem.
- `wishem build` of a product whose `product/package.json` has `dependencies` stops with a line that names #970, until the build holds packages.
- Question 1 of #967 (the store of pnpm): the store of the user, which is the default of pnpm. Wishem sets no store.
- Question 2 of #967 (the network): the workbench does not read `.npmrc`. pnpm reads the `.npmrc` files of the user and of the project, as for each pnpm workspace. With no network, the start install uses the store and fails fast for a package that is not in it.
- `designer-guide.md`, `concepts.md`, `glossary.md`, and the architecture document describe the two workspaces and the package manager.

## Capabilities

### New Capabilities

- `wishem/distribution/project-packages`: the pnpm workspace of a project, the pinned pnpm, the start install, the upgrade of an earlier project, the lockfile warning, and how the scripts of each side resolve and check their packages.

### Modified Capabilities

- `wishem/distribution/project`: `wishem new` writes the workspace files and the line `node_modules/` of `.gitignore`.
- `wishem/agent/code-check`: a script also reaches the packages of its side, and a name of a Node.js module is never a package.
- `wishem/workbench/construct-manager`: the read paths of a process that loads product scripts hold the package read paths of a project.
- `wishem/agent/guide`: the topic `script-api` gives what a script can import, with the packages.
- `wishem/distribution/workbench-archive`: the install needs no pnpm to install, and the archive pins pnpm.
- `wishem/architecture/diagrams`: the system context diagram shows that Wishem gets packages from the npm registry, and the container diagram shows the pnpm process and the project packages.

## Impact

- Packages (all private): `workbench-archive` (`@thrashplay/wishem`), `scripts`, `construct-manager`, `agent`. `command` and `workbench-app` change behavior through `construct-manager`.
- A new third-party dependency: `pnpm@11.25.0` (MIT, no dependencies, no install script). `pnpm-lock.yaml` of the repository changes. The archive install of the guide tests gets one more package from the npm registry.
- Open work in the same files: #1015 (agent tools, docs) and #911 (script isolation, deferred). See `design.md` "Open work and issues".
