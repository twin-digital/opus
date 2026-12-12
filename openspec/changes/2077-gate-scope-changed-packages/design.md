# Design

## Context

See proposal.md "Why". The scope of `check-change.mjs` comes from `needFor(io, packages, options, commit)`, which `run` and `verify` both call. `needFor` takes the merge base and the changed file names, and gives them to `classify(io, packages, files, mergeBase)`. In `classify`, a file that no package owns, that is not in `.changeset/`, not in `READERS`, not a flow script, and not documentation (`DOC_FILE`), selects all packages. `pnpm-lock.yaml` takes that branch. The root `README.md` already matches `DOC_FILE` and selects nothing.

`pnpm-lock.yaml` (lockfile version 9) has top-level keys at column 0: `lockfileVersion`, `settings`, `catalogs`, `overrides`, `packageExtensionsChecksum`, `importers`, `packages`, `snapshots`. Under `importers:`, each key at an indent of 2 spaces is the folder of an importer (`.` for the root, `nodejs/wishem/designer-driver` for a package). Each importer block pins the versions of its own dependencies. Under `packages:` and `snapshots:`, each key at an indent of 2 spaces is one resolved package. In PR #2066 (README and lock) and PR #1998 (lock), only importer blocks changed.

## Goals / Non-Goals

**Goals:**

- A change of the lock file selects only the packages of the importer blocks that it changes, and their dependents.
- `run` and `verify` give the same scope.

**Non-Goals:**

- No change to the rule of other root files (`turbo.json`, `pnpm-workspace.yaml`, `.repo-kit.yml`, `.github/**`).
- No YAML library: the flow scripts use only Node.js built-in modules.

## Decisions

### D1: Compare the lock file section by section

`lockScope(io, packages, mergeBase, commit)` reads the lock file with `io.git(['show', '<ref>:pnpm-lock.yaml'])` at the merge base and at the commit. It splits each text into top-level sections (a line at column 0 that is not blank and does not start with `#` or a space starts a section; the key is the text before the first `:`). In `importers`, `packages`, and `snapshots`, it splits each section into entries (a line with exactly 2 spaces of indent starts an entry; the key is the text before the last `:` at the end of that line, with the quotes removed). Blank lines do not count in a comparison.

The result is one of:

- `{ names: [...], reason }`: the packages of the changed importers.
- `{ all: true, reason }`: all packages.

Rules, in this order:

1. When `git show` fails at one ref, or a text has no `importers` section: all (`pnpm-lock.yaml: cannot compare the lock file, so all packages are needed`).
2. A top-level section other than `importers`, `packages`, `snapshots` that is added, removed, or has a different text: all (`pnpm-lock.yaml: section <key> changed, so all packages are needed`).
3. An entry of `packages` or `snapshots` with the same key at both refs and a different text: all (`pnpm-lock.yaml: entry <key> of <section> changed, so all packages are needed`). An added or removed entry adds nothing: only an importer block can use it, and that block also changed.
4. Each importer that is added, removed, or has a different text:
   - `.`: all (`pnpm-lock.yaml: root importer changed, so all packages are needed`).
   - A folder that is the `dir` of a package of the commit: that package.
   - Else, a folder that is the `dir` of a package at the merge base (`basePackages`): the dependents of that package at the merge base (as the rule of a deleted package).
   - Else: all (`pnpm-lock.yaml: importer <folder> is not a package, so all packages are needed`).
5. Else: the names of rule 4, with the reason `pnpm-lock.yaml: importers of <names> changed`. With no names, the reason is `pnpm-lock.yaml: no importer changed`.

Alternative: a YAML parser from the workspace. Rejected, because the flow scripts run with no install of packages.

### D2: The seam in classify

`needFor` passes `commit` to `classify`. In `classify`, the file `pnpm-lock.yaml` goes to `lockScope` before the branch of a file that no package owns. Its names go into `direct`, its `all` sets `all`, and its reason goes into `reasons`. `classify` puts the reason of `pnpm-lock.yaml`, and each reason that selects all packages, before the other reasons. The line `CHECK scope` of `scopeLine` shows only the first 3 reasons, so the lock file reason is always shown. `withDependents` of `classify` adds the dependents of the current workspace. Because `verify` calls the same `needFor` with the commit of the receipt, the scope of `verify` is the same.

### D3: The flow text

`flow/scripts.md` "check-change.mjs", item **Packages**: a new sub-item for the lock file with the rules of D1 in short form, and the lock file is removed from the list of the item "Each other file that no package owns". `flow/briefs-and-reviews.md` (the item about the checks of a change, line 35): one sentence: "A change of `pnpm-lock.yaml` adds only the packages of the importer blocks that it changes (see `flow/scripts.md`)."

## Interfaces

Internal to `nodejs/wishem/docs/flow-scripts/check-change.mjs` (no package):

```js
/** Returns the scope of a change of pnpm-lock.yaml between the merge base and the commit. */
export const lockScope = (io, packages, mergeBase, commit) =>
  /* { names: string[], reason: string } | { all: true, reason: string } */ undefined
```

`classify(io, packages, files, mergeBase, commit)` gets the new last argument.

## Examples

A change that adds `nodejs/wishem/designer-driver`:

```
$ node nodejs/wishem/docs/flow-scripts/check-change.mjs run --ui
CHECK scope: pnpm-lock.yaml: importers of @thrashplay/wishem-designer-driver changed; README.md: documentation that no test reads
```

A change of a catalog version:

```
CHECK scope: pnpm-lock.yaml: section catalogs changed, so all packages are needed
```

## Tests and fixtures

In `check-change.test.mjs`. The fake `world.git` answers `show <ref>:pnpm-lock.yaml` from a new option `world.locks` (`{ [ref]: text }`, keys `'f'.repeat(40)` for the merge base and the test constant `HEAD` (`'a'.repeat(40)`) for the commit, because `run` gives the output of `rev-parse HEAD` to `lockScope`); a missing key gives `status: 1`. The fake answers for `show` come before the branch of `baseFiles`, so `world.locks` is checked first for the path `pnpm-lock.yaml`. Each other `show` keeps its present answer. A small helper builds a lock text from sections. Cases (one test each):

- Unit tests of `lockScope`: a new importer; a changed importer; a removed importer of a deleted package (its dependents at the base, from `world.baseFiles`); an added `packages:` and `snapshots:` entry (nothing); a changed `packages:` entry (all); a changed `catalogs:` section (all); the root importer (all); an importer that is no package (all); a lock that `git show` cannot read (all); blank-line differences only (nothing).
- `run` with `changed: ['nodejs/g/a/package.json', 'pnpm-lock.yaml', 'README.md']` and a new importer `nodejs/g/a`: the build group has only `@t/a` and its dependents; the `CHECK scope` line names the importer; `verify` of the receipt exits 0.
- `run` with `changed`: 4 files `.md` of `openspec/changes/x/`, `README.md`, and `pnpm-lock.yaml` with a new importer: the `CHECK scope` line contains `pnpm-lock.yaml: importers of`.
- The present test "a file that no package owns needs all packages" keeps `pnpm-lock.yaml` with no `world.locks` (the case "cannot compare").

## The test guide

The `CHECK scope` line is output that the gate runner reads. Test it on the branch with a change of the lock file only (one new dependency line in one importer block):

1. Run `node nodejs/wishem/docs/flow-scripts/check-change.mjs run`.
2. Expected, after the change: `CHECK scope: pnpm-lock.yaml: importers of <package> changed`, and only that package and its dependents in the build group.
3. Before the change, the same run gives all packages.

Step 1.3 of tasks.md checks the same rule on the real lock files of PR #2066 and PR #1998.

## Package Impact

No package: `nodejs/wishem/docs/flow-scripts/` is in no package. The changeset of the plan commit is empty.

## Risks / Trade-offs

- [A changed entry of `packages:` that only one importer uses selects all packages] → Safe and rare; a change of a version of a third-party package can affect each importer.
- [A lock format that pnpm changes in a later major] → Rule 1 and rule 2 (`lockfileVersion` changes) select all packages.
- [Change 2067 also edits `check-change.mjs`] → This change edits only `classify`, `needFor`, and the new function. A rebase can need a merge of the test file.

## Migration Plan

None. The next run of `check-change.mjs` uses the rule. A receipt of an earlier run stays valid when its scope covers the new scope.
