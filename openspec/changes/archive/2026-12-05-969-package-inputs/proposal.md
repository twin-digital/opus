---
issue: https://github.com/twin-digital/opus/issues/969
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

A designer can add a package only by an edit of a `package.json` and a restart of the workbench. The brief #967 asks for one path for the designer and the agent: the inputs `packages/add` and `packages/remove`, the package files as state that undo restores, and a Packages panel in the workbench shell. This change makes that path. The tools of the agent (#971) send the same inputs.

## What Changes

- A new model subsystem `packages` holds the texts of `workbench/package.json`, `product/package.json`, and `pnpm-lock.yaml`, the install state, and the installed versions. Its inputs are `packages/add { name, range, side }`, `packages/remove { name, side }`, and `packages/install { force? }` from a wish or a person, and `packages/set-files`, `packages/lock`, and `packages/report` from the package storage only.
- The input refuses a name that is not an npm package name, a range that is not a version range of the registry (no URL, no git source, no path, no `file:`, `link:`, `workspace:`, or `npm:`), and a side that is not `workbench` or `product`. No name and no range goes on a command line.
- A package storage in the workbench process reads, watches, and writes the three files, and runs the pinned pnpm with the options of the start install. An install is not an input: the storage installs after each change of the package files and after a rewind that changes them. A change during an install waits, and one more install follows.
- A hand edit of a package file becomes `packages/set-files`, and the panel shows "Needs install" with an **Install** button.
- A rewind (and so one undo of a wish) restores the files, keeps a copy of a hand edit that it replaces in `.wishem/replaced/`, and installs again. The later changes of an undo name the package changes.
- A failed install shows the error and the last lines of pnpm in the panel. The workbench keeps running. Each install refuses a version that is younger than 24 hours (`--config.minimum-release-age-strict=true`), so pnpm never changes `pnpm-workspace.yaml`. Before each install while the workbench runs, the storage refuses a root `package.json` and a line of `pnpm-workspace.yaml` that the workbench did not write.
- After each install, the workbench makes the package folders, and a link out of the project stops the workbench.
- The Packages panel in the main area of the workbench page lists the packages of each side with their range and installed version, and has **Add package**, **Remove** (which first shows the scripts that import the package), **Reinstall all**, and **Install**. It needs no approval. Each new component is in the style guide.

## Capabilities

### New Capabilities

- `wishem/core/packages`: the part `packages`, its inputs, and the rules of a name, a range, and a side.
- `wishem/workbench/package-state`: the package storage, the install while the workbench runs, the rewind of the package files, and the failures.
- `wishem/workbench/packages-panel`: the Packages panel of the workbench page.

### Modified Capabilities

- `wishem/agent/agent-subsystem`: the later changes of an undo name the package changes, and the refusal names the copies of the package files.
- `wishem/design-system/component-catalog`: the style guide shows the components of the Packages panel.
- `wishem/distribution/project-packages`: the options of an install hold the strict `minimumReleaseAge` option, and the warning sentences name the start install.
- `wishem/architecture/diagrams`: the container diagram, the component diagram of the page, and the diagrams of the workbench process show the package storage and the install while the workbench runs.

## Impact

- `core`: new `src/packages.ts`. `scripts`: `packageImports` in the root entry. `host-nodejs`: new package storage, `startConstruct` option `packages`. `agent`: `runner/undo.ts`. `workbench-app`: `scripts/start.ts`, the panel components, `PackagesTool`, `Page.tsx`, the style guide, `e2e-server.ts`. `workbench-archive`: `pnpm.ts` (`force`, kept lines), the launcher option `packages`, a local registry for the tests, the guide test.
- No new package and no new dependency between packages. The architecture document changes (relationships of the workbench process).
- Docs: `nodejs/wishem/CLAUDE.md`, `docs/designer-guide.md`, `docs/glossary.md`, the READMEs of the changed packages.
