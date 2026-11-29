---
issue: https://github.com/twin-digital/opus/issues/550
milestone: https://github.com/twin-digital/opus/milestone/20
---

# Proposal

## Why

The lead agent makes each Wishem release by hand with `gh release create`: `wishem-sample-product-v0.1.0` (#543) and `wishem-workbench-v0.1.0` (#544). A release by hand can be forgotten, and its steps can differ from one release to the next. Issue #550 asks for a release from CI when a Wishem version changes on `main`.

The repository already has the release machinery. The changesets publish in the CI run of `main` makes a tag and a GitHub release `<name>@<version>` for each package that gets a new version. The jobs `release-assets-matrix` and `release-assets` of `publish.yaml` then run the `release-assets` script of each released package and upload its files to its release. The owner wants Wishem to use this machinery, with no new package, no new workflow, and no new configuration.

## The choices of the owner

The owner chose on 2026-11-29 (the record of #851). These choices bind this change:

1. The package `@thrashplay/wishem-workbench-archive` gets the name `@thrashplay/wishem`. It stays private. The file name of the archive (`wishem-workbench-<version>.tgz`) and the bin `wishem` do not change.
2. `@thrashplay/wishem` has each Wishem package in `dependencies` (`workspace:*`), except `@thrashplay/wishem-docs-check`. A test in `nodejs/wishem/` fails when a Wishem package is not in the list. So changesets gives `@thrashplay/wishem` a patch bump when a Wishem package gets a new version. The owner adds a changeset for `@thrashplay/wishem` when a different bump is necessary. The flow gets no bump rule. No `fixed` group.
3. `@thrashplay/wishem` gets a `release-assets` script. It writes the workbench archive and the sample product build (with the page, with no Godot pack). The existing job uploads both files and `SHA256SUMS` to the release `@thrashplay/wishem@<version>`. A release or a prerelease is the same to the owner.
4. A release comes from the changesets publish in the CI run of `main`, when the Version Packages pull request merges. The changesets releases of each Wishem package stay.
5. No change to `.github/workflows/`, `.changeset/config.json`, `turbo.json`, or `docs/CICD.md`, unless the plan cannot work with no change.
6. The implementation can start now.

Each npm package of Wishem stays private. Nothing goes to npm. Each archive has the notice "All rights reserved". Wishem has no licence.

## What Changes

- The package in `nodejs/wishem/workbench-archive` gets the name `@thrashplay/wishem` and the version `0.1.0` (the version of the releases by hand). The folder does not change. Each file that names the old package changes: the pending changesets, `docs-check`, `.repo-kit.yml`, the README list of the repository, `nodejs/wishem/CLAUDE.md`, the READMEs, the architecture document, and the key of its entry in `turbo.json`.
- `@thrashplay/wishem` gets each other Wishem package in `dependencies`, except `docs-check`. A new test of `docs-check` fails when a Wishem package is not in the list.
- The archive writer starts its copy at the four packages that the launcher uses (`command`, `product-build`, `workbench`, and `workbench-app`), not at each dependency. So the archive holds the same packages as before.
- `@thrashplay/wishem` gets the script `release-assets` (`scripts/release-assets.ts`). It writes `wishem-workbench-<version>.tgz` and `sample-product.tar.gz` to `.release-assets/` of the package.
- A guide test of `@thrashplay/wishem` runs the script in the pull request CI. It checks the two files, and it installs the archive from a local server at the path of the encoded release URL.
- The package dependency view does not show `@thrashplay/wishem`: no card and no arrows (ruling of the owner on 2026-11-29, comment on #550). `docs/diagrams.md` gets the rule: a package that depends on the other packages only for a version bump is not in the package view. The container diagram shows that the archive writer starts the Wishem command process.
- The documents: the release steps of the READMEs of `workbench-archive` and `product-build`, "Install" and "Install a new version" of `docs/designer-guide.md`, the release line of `docs/autonomous-flow.md`, and the release item of `docs/concepts.md`.

## Capabilities

### New Capabilities

- `wishem/distribution/release`: the release of Wishem from CI: the version of `@thrashplay/wishem`, the files of the release `@thrashplay/wishem@<version>`, the `release-assets` script, and its test in the pull request CI.

### Modified Capabilities

- `wishem/distribution/workbench-archive`: the version of the archive is the version of `@thrashplay/wishem`; the archive holds only the packages that the launcher uses at run time; the install from the URL of a release.
- `wishem/architecture/diagrams`: the package dependency view leaves out `@thrashplay/wishem`, a package for the version only; the container diagram shows that the archive writer starts the Wishem command process.

## Impact

- `nodejs/wishem/workbench-archive` (`@thrashplay/wishem`, private): the name, the version, the dependencies, the start of the copy of the archive writer, the script `release-assets`, and a guide test.
- `nodejs/wishem/docs-check` (private): the development dependency `@thrashplay/wishem`, the new check test, and the name of the package in its architecture tests.
- `nodejs/wishem/docs/architecture/`: `render.mjs`, `README.md`, and the SVG files of the package view (one card fewer), the container diagram, and the system context diagram.
- Files outside `nodejs/wishem/`: the 11 pending changesets that name the old package (`.changeset/`), the Wishem entry of `.repo-kit.yml`, the README list of the repository (`README.md`, written by `pnpm update-readme`), `pnpm-lock.yaml`, one Wishem entry of `turbo.json` (its key and two inputs), and the bullet "Version packages" of `docs/diagrams.md`. The rename makes the change of `turbo.json` necessary (see D9 of `design.md`). The owner ruled the change of `docs/diagrams.md` (D7). No file of `.github/workflows/`, `.changeset/config.json`, or `docs/CICD.md` changes.
- CI: when the Version Packages pull request merges with a new version of `@thrashplay/wishem`, the job `release-assets` runs the script. The job `ui-tests` of a pull request that changes a Wishem package runs one more guide test file.
- The first release from CI is `@thrashplay/wishem@0.2.0`, at the merge of the Version Packages pull request (#454) after this change. The lead agent merges it one time after the merge of this change, and checks the release (`docs/autonomous-flow.md`).
