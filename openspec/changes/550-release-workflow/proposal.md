---
issue: https://github.com/twin-digital/opus/issues/550
milestone: https://github.com/twin-digital/opus/milestone/20
---

# Proposal

## Why

The lead agent makes each Wishem release by hand with `gh release create`: `wishem-sample-product-v0.1.0` (#543) and `wishem-workbench-v0.1.0` (#544). A release by hand can be forgotten, and its steps can differ from one release to the next. Issue #550 asks for the plan of a CI workflow that makes a GitHub release when a Wishem version changes on `main`. This is option B of #545.

## The conditions of the owner

The owner gave these conditions in #545 on 2026-11-27. This change obeys them.

- This change is a plan only. The implementation starts only after the owner gives permission.
- The implementation is not scheduled before collaborators test a few releases that the lead agent makes by hand.
- The implementation changes files in `.github/workflows/`, in `.changeset/`, and in `docs/CICD.md`. These files need the permission of the owner.
- Each npm package of Wishem stays private. Nothing goes to npm. Each archive has the notice "All rights reserved". Wishem has no licence.

## What Changes

After the permission of the owner, the implementation of this plan makes these changes:

- A new private package `@thrashplay/wishem-release` (`nodejs/wishem/release`) with the command `wishem-release`. The command has three subcommands:
  - `plan` reads the packages that the publish of changesets released. It gives the Wishem releases to make, and it skips each release whose tag exists.
  - `make` writes the files and the notes of each release. It also checks each file: it installs the workbench archive with npm and runs `wishem`, and it extracts the product build and runs `node run.mjs`. It refuses a release when a Wishem package is not private. It writes the repository of each release into the release folder.
  - `publish` checks each file against `SHA256SUMS`, makes each release as a draft in the repository of the release folder, uploads the files, makes sure that each file is on the draft, and then sets `draft=false` on the draft (the draft is a prerelease from its creation). It never changes a release that exists.
- Two releases for each Wishem version, as the releases by hand: the workbench (`wishem-workbench-v<version>`, file `wishem-workbench-<version>.tgz`) and the sample product (`wishem-sample-product-v<version>`, file `sample-product.tar.gz` with the page and the Godot pack). Each release also has `SHA256SUMS`.
- A new reusable workflow `.github/workflows/wishem-release.yaml` with the jobs `plan`, `make`, and `publish`. The publish workflow calls it after a publish of changesets on `main`. The `make` job builds and checks the files with a read token and gives them to the `publish` job as an artifact. Only the `publish` job has `contents: write`, and it runs no install of the archive and no Docker.
- One version for all Wishem packages: a `fixed` group of `@thrashplay/wishem-*` in `.changeset/config.json`. A changeset of any Wishem package then makes a new Wishem version.
- The turbo inputs of the tests of `release` in the Wishem entries of `turbo.json`.
- The documents: the release steps in the READMEs of `workbench-archive` and `product-build`, the release line of `docs/autonomous-flow.md`, "Install a new version" in `docs/designer-guide.md`, the architecture document, and a section in `docs/CICD.md`.

The choices that are for the owner (the trigger, the version, the tag form, and the releases) are in `design.md`, with a recommendation and the alternatives. The plan follows each recommendation.

## Capabilities

### New Capabilities

- `wishem/distribution/release`: the release of Wishem from CI: when a release is made, the releases and their files, the checks before a release, the private packages, the rule that an existing release does not change, and the token of the workflow.

### Modified Capabilities

- `wishem/architecture/diagrams`: the system context diagram shows that Wishem makes the prereleases on GitHub releases. The container diagram shows the release workflow and its relationship to the npm registry.

## Impact

- New package `nodejs/wishem/release` (private), with dependencies on `workbench-archive`, `product-build`, `sample-product`, and `renderer-godot`. It goes into the layer "Checks and releases" of the package dependency view. `docs-check` gets it as a development dependency.
- Files outside `nodejs/wishem/` that need the permission of the owner: `.github/workflows/wishem-release.yaml` (new), `.github/workflows/publish.yaml` (one new job), `.changeset/config.json` (the `fixed` group), and `docs/CICD.md` (a new section).
- `turbo.json`: new Wishem entries `@thrashplay/wishem-release#test` and `@thrashplay/wishem-release#test:ui`. The owner permits changes to the Wishem entries.
- A pull request that changes `release`, `workbench-archive`, `product-build`, `sample-product`, or `renderer-godot` runs `test:ui` of `release` in the job `ui-tests`: one more Godot export and one npm install of the archive.
- Each release of Wishem after the merge is a prerelease that CI makes. The lead agent makes a release by hand only when the workflow fails.
- When the Version Packages pull request merges, the CI run of `main` takes longer: the `make` job builds the Godot pack in Docker and installs the archive with npm.
