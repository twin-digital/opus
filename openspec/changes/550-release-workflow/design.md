# Design

## Context

See `proposal.md` ("Why" and "The choices of the owner") for the motivation and the choices that bind this design.

These facts are from `main` at 4e250c6e. Each one was read in the repository or on GitHub on 2026-11-29.

- Each Wishem package has the version `0.0.0`. The releases by hand are `wishem-workbench-v0.1.0` (`wishem-workbench-0.1.0.tgz`, commit 563e5f41) and `wishem-sample-product-v0.1.0` (`sample-product.tar.gz` with the page and the Godot pack, commit cafc9ae1). `docs/designer-guide.md` gives the install URL of `wishem-workbench-v0.1.0`.
- `.changeset/config.json` has `privatePackages: { version: true, tag: true }` and `updateInternalDependencies: "patch"`. The publish of changesets makes a tag `<name>@<version>` and a GitHub release for each private package that gets a new version. The release is not a prerelease, and its notes are the changelog of the version.
- `publish.yaml` has the jobs `release-assets-matrix` and `release-assets`. They run only when `published` of the `publish` job is `true`. `release-asset-packages.js` selects each published package that has a `release-assets` script. For each one, the job `release-assets` (limit 20 minutes, a restored turbo cache) runs `pnpm release-assets --filter=<name>` (turbo `release-assets`, which `dependsOn` the `build` of the package), and then `upload-release-assets.js <tag> <path>`. That script uploads each top-level regular file of `<path>/.release-assets/` and a `SHA256SUMS` that it writes, with `gh release upload --clobber`. It makes the release with `--verify-tag` when the release does not exist. `docs/CICD.md` "Release assets" gives this contract.
- The turbo task `build` `dependsOn` `^build`. So the `build` of a package builds each workspace dependency first.
- `ci.yaml` runs `turbo run test:ui --affected` in the job `ui-tests` (limit 20 minutes) for each pull request. `--affected` selects each changed package and each dependent of a changed package.
- The package in `nodejs/wishem/workbench-archive` has the name `@thrashplay/wishem-workbench-archive`. Its `dependencies` are `command`, `product-build`, `workbench`, `workbench-app`, and `vite`. The archive writer (`writeWorkbenchArchive`) copies the closure of the workspace `dependencies` of the package into the archive. The npm package in the archive already has the name `@thrashplay/wishem`.
- The closure of the four Wishem dependencies holds 14 Wishem packages. It does not hold `browser-server`, `pixi-page`, `renderer-pixi`, `sample-product`, `three-renderers`, or `docs-check`. `docs-check` has each other Wishem package, also the archive package, in `devDependencies`.
- 11 pending changesets in `.changeset/` name `@thrashplay/wishem-workbench-archive`. Four of them give a minor bump (`544-archive-package`, `544-wishem-new`, `544-wishem-workbench`, and `843-workbench-archive-scripts`). The other seven give a patch bump.
- `render.mjs` reads each `nodejs/wishem/*/package.json`. It requires that the name of a package is `@thrashplay/wishem-<folder>`, and it reads a dependency as a Wishem package only when its name starts with `@thrashplay/wishem-`. The tests of `docs-check` (`src/architecture.test.ts`) use the same rule. `docs/diagrams.md` requires one arrow for each runtime dependency.
- The layout of the package view gives one card at most 15 out ports (`assignPorts` of `render.mjs`: `(ports + 1) * ROUTE.portGap <= GRID.cardW`). The plan review ran `render.mjs` on a copy with the 15 new entries of D2: it fails with "The card of workbench-archive has no room for 19 ports".
- `turbo.json` has the entry `@thrashplay/wishem-workbench-archive#test:ui`. The entry `@thrashplay/wishem-docs-check#test` has the input `$TURBO_ROOT$/nodejs/wishem/*/package.json`.
- `.repo-kit.yml` has an entry `@thrashplay/wishem-workbench-archive` (the rule `vite: false`). The README list of the repository names the package.
- The Version Packages pull request (#454) is open since 2026-11-03.
- `docs/autonomous-flow.md` ("Where a change is permitted"): the release line names #851 and the change `550-release-workflow`, and ends with "Until that change is merged, the lead agent makes a release by hand with `gh release create`." The lead agent can merge the Version Packages pull request: when a milestone is complete, and one time when this change is merged, to test the release from CI. Step 7 of "When a milestone is complete" says "Before the change `550-release-workflow` is merged, make the release by hand." (#921, #923.)
- `docs/autonomous-flow.md` ("Break-tests"): a break-test runs only for a library package, when a milestone is complete. A package in `devDependencies` only does not make a library package.
- #920 keeps `vite` only in `dependencies` of a package that runs Vite. It does not change `@thrashplay/wishem-workbench-archive` (rule `vite: false`).

## Goals / Non-Goals

**Goals:**

- Each new version of `@thrashplay/wishem` on `main` gets the workbench archive and the sample product build on its release, with no step by hand.
- Each new version of a Wishem package gives `@thrashplay/wishem` a new version.
- The pull request CI runs the `release-assets` script and checks its two files before the merge.
- The archive holds the same packages as before the change.

**Non-Goals:**

- A new package, a new workflow, a `fixed` group, a tag of Wishem, a draft, or release notes of Wishem. The release is the changesets release.
- A change to `.github/workflows/`, `.changeset/config.json`, or `docs/CICD.md`.
- A change to the releases by hand. They stay as they are.
- The Godot pack in the sample product build of a release.
- A bump rule in the flow. The owner adds a changeset for `@thrashplay/wishem` when a bump other than patch is necessary.
- A publish to npm, or a licence.

## Decisions

### D1. The rename and the first version

The package in `nodejs/wishem/workbench-archive` gets the name `@thrashplay/wishem`, the name of the npm package in the archive. It stays private. The folder does not change, so each path in the documents, the tests, and `turbo.json` inputs stays. The short name of the package in the architecture document stays `workbench-archive` (the folder).

The package gets the version `0.1.0`, the version of the releases by hand. The pending changesets give it four minor bumps and seven patch bumps, so the Version Packages pull request gives it `0.2.0`. The first release from CI is `@thrashplay/wishem@0.2.0`. No new changeset is necessary for the first version. With `0.0.0`, the first release from CI is `0.1.0`, and two different archives then have the name `wishem-workbench-0.1.0.tgz`. A changeset cannot prevent this, because a minor bump of `0.0.0` gives `0.1.0` and a major bump gives `1.0.0`.

Each pending changeset that names `@thrashplay/wishem-workbench-archive` names `@thrashplay/wishem` after the rename, with the same bump and the same text. `pnpm exec changeset status` fails when a changeset names a package that does not exist.

Alternatives: a new folder `nodejs/wishem/wishem` (each path of the documents, the tests, and the turbo inputs changes, and the architecture document still needs a rule for the name); the version `0.0.0` (two archives with the same name, see above).

### D2. The dependencies of `@thrashplay/wishem` and their check

`@thrashplay/wishem` has each other Wishem package in `dependencies` with the range `workspace:*`, except `@thrashplay/wishem-docs-check`. `docs-check` has `@thrashplay/wishem` in `devDependencies`, so an entry for `docs-check` makes a cycle. The new entries are `agent`, `browser-server`, `clock`, `construct-manager`, `core`, `host-nodejs`, `hub`, `pixi-page`, `renderer-godot`, `renderer-pixi`, `renderer-react`, `sample-product`, `scripts`, `three-renderers`, and `update`. `command`, `product-build`, `workbench`, and `workbench-app` are already in the list.

Changesets reads `workspace:*` as the exact version of the dependency. When a Wishem package gets a new version, that version is outside the range, so `determineDependents` of `@changesets/assemble-release-plan` gives the dependent `@thrashplay/wishem` a patch bump (a dependent in `dependencies` gets `patch`). `updateInternalDependencies` controls only the update of the range, not the bump type. A Wishem package in `devDependencies` gives no bump, so each entry is in `dependencies`.

The check is the test `src/wishem-dependencies.test.ts` of `docs-check`. It reads each `nodejs/wishem/*/package.json`, and it fails with the names of each Wishem package that is not in `dependencies` of `@thrashplay/wishem` with `workspace:*`. It also fails when `docs-check` is in the list. The turbo entry `@thrashplay/wishem-docs-check#test` already has the input `$TURBO_ROOT$/nodejs/wishem/*/package.json`, so a new package makes turbo run the test again with no change to `turbo.json`. `docs-check` already has each other Wishem package in `devDependencies`, so `--affected` runs its tests for a change to any Wishem package.

Alternatives: the test in `workbench-archive` (it reads files outside its folder, so its turbo entry needs a new input in `turbo.json`); a repo-kit rule (it changes `devtools/repo-kit`, and the owner chose a test).

### D3. The archive writer starts at the packages of the launcher

The archive writer copies the closure of the workspace `dependencies` of `@thrashplay/wishem`. With D2, that closure holds each Wishem package. The archive then holds `browser-server`, `pixi-page`, `renderer-pixi`, `sample-product`, and `three-renderers`, and npm installs `pixi.js` for the designer. The specification `wishem/distribution/workbench-archive` requires that the archive holds the Wishem packages that the workbench uses at run time.

So the writer starts the closure at the constant `LAUNCHER_PACKAGES` of `workbench-archive`: `@thrashplay/wishem-command`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-workbench`, and `@thrashplay/wishem-workbench-app`. These are the Wishem dependencies of the package before this change, and the launcher uses them at run time. The closure from them holds the same 14 packages as before. A unit test checks that each entry of `LAUNCHER_PACKAGES` is in `dependencies` of `package.json`.

Alternatives: the archive with each Wishem package (it holds demo packages and `pixi.js`, against the specification); the extra packages in `optionalDependencies` (the owner chose `dependencies`, and the archive writer reads only `dependencies`, so this works only by accident); a field in `package.json` with the list (a new configuration field for one list that only the writer reads).

### D4. The `release-assets` script

`@thrashplay/wishem` gets the script `"release-assets": "node scripts/release-assets.ts"`. `scripts/release-assets.ts` imports `writeWorkbenchArchive` from `../dist/index.js`, as `scripts/write-archive.ts` does. It takes no argument. It:

1. Reads `version` of `package.json` of the package.
2. Removes `.release-assets/` of the package and makes it again, empty. A run before can leave files there, and `writeWorkbenchArchive` refuses an archive that exists.
3. Runs `writeWorkbenchArchive({ version, out: <package>/.release-assets, log: console.log })`, as `scripts/write-archive.ts` does. So the script prints the line `wishem: archive at <path>`.
4. Makes a new temporary folder outside the repository. Runs the bin `wishem` of `@thrashplay/wishem-command` (the path from `bin.wishem` of its `package.json` under `node_modules/`) with `process.execPath`, `stdio: 'inherit'` (so the lines of `wishem build` go to the output of the script), and these arguments: `build --product <sample>/model --product-scripts <sample>/scripts --product-views <sample>/views/react --name sample-product --step-ms 500 --out <tmp>/sample-product`. `<sample>` is the folder of `@thrashplay/wishem-sample-product` under `node_modules/`. The arguments are the arguments of the release by hand, with no `--godot-views`. So the build has the page and no Godot pack, and it needs no Docker.
5. Copies `<tmp>/sample-product.tar.gz` to `.release-assets/sample-product.tar.gz`, and removes the temporary folder in a `finally` block.
6. Prints `wishem: release assets at <package>/.release-assets: wishem-workbench-<version>.tgz, sample-product.tar.gz`.

`.release-assets/` then holds only the two files, and no folder. When a step fails, the script prints the line of the writer or of `wishem build`, removes the temporary folder, and ends with exit code 1. The release then has no files of the failed run, because the job uploads only after the script passes.

The file name of the archive is `wishem-workbench-<version>.tgz`, as the releases by hand. The file name of the product build is `sample-product.tar.gz`, as the release by hand.

Alternatives: `buildProduct` in the script, with no `wishem build` (the release then does not test the command that a designer runs); the output folder of `wishem build` in `.release-assets/` (the job uploads no folder, so the folder is only clutter, and a hook that writes only files is the contract of `docs/CICD.md`); a script in `sample-product` for its build (two releases, and the sample product build is then on the release `@thrashplay/wishem-sample-product@<version>`).

### D5. The release and its files

The release is the changesets release `@thrashplay/wishem@<version>` of the publish of the CI run of `main`. The job `release-assets` uploads `wishem-workbench-<version>.tgz`, `sample-product.tar.gz`, and `SHA256SUMS` to it. The release is not a prerelease, and its notes are the changelog of `@thrashplay/wishem`. The changesets release of each other Wishem package stays (`privatePackages.tag` stays `true`).

The job of `publish.yaml` needs no change:

- `release-asset-packages.js` finds the folder of `@thrashplay/wishem` from `pnpm list`, and selects it because it has the script `release-assets`. The other Wishem packages have no such script, so they get no files.
- turbo `release-assets` `dependsOn` the `build` of `@thrashplay/wishem`, which `dependsOn` `^build`. With D2, `^build` builds each Wishem package except `docs-check`. The script uses `command` (its bin), `product-build`, `sample-product` (its files), `workbench-app` (the build of `start.js`), and each package of the closure of D3. Each one is a dependency of `@thrashplay/wishem`. Task 3 checks this with `pnpm exec turbo run release-assets --filter @thrashplay/wishem --dry=json`.
- The script needs no Docker and no network.
- The job has a limit of 20 minutes. It restores the cache `turbo-Linux-<sha>` of the job `lint-build-test` of the same commit. The merge of the Version Packages pull request changes `package.json` of each bumped package, so `lint-build-test` of that commit builds and caches them, and the builds of the job are mostly cache hits. The worst case is a cold build. Task 3 measures three times: the steps of a job before the build (checkout, `pnpm install`, the restore of the cache), from the step times of the job `lint-build-test` of the last CI run of `main`; a cold build of `@thrashplay/wishem` and its dependencies with `--force`; and the script. A build time of an `--affected` run is not a measure, because it holds only the packages that the run selected. When the sum is more than one third of the limit (6 minutes 40 seconds), the implementer reports it to the lead agent.

### D6. The install URL and the designer guide

The tag `@thrashplay/wishem@0.2.0` gives the download URL `https://github.com/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%400.2.0/wishem-workbench-0.2.0.tgz`. "Latest" of the repository is the last release of any package, so the guide names a version.

`docs/designer-guide.md` "Install" gives the install command with that URL. "Install a new version" tells the designer to find the newest release `@thrashplay/wishem@<version>` in the list of the releases of the repository, and to run the install command with that version in the two places of the URL. The guide is `GUIDE.md` of each archive, so a change to the guide changes the archive (a patch changeset of `@thrashplay/wishem`).

The guide names a version that exists only after the first release from CI. After the merge of this change, the lead agent merges the Version Packages pull request one time (`docs/autonomous-flow.md`), and that merge makes the release `@thrashplay/wishem@0.2.0`. Until then, the URL of the guide on `main` gives status 404. The implementation pull request says so in its body.

The guide test of D8 installs the archive from a local server at the path of this URL. It shows that npm sends the encoded path to the server as it is, and installs the archive. Test guide step 12 installs from the real URL after the first release.

(**Unverified**: that the search `https://github.com/twin-digital/opus/releases?q=%40thrashplay%2Fwishem%40` lists the releases of `@thrashplay/wishem` and not those of `@thrashplay/wishem-hub`. Test guide step 13 checks it. When it does not, the guide links to the list of the releases with no search, and names the tag form.)

### D7. The architecture document

The owner ruled on 2026-11-29 (comment on #550) that the package dependency view does not show `@thrashplay/wishem`: no card and no arrows. Reason: the 15 new entries of D2 are for the version only. The launcher does not use them at run time, and the archive does not hold them (D3). The view cannot draw them: one card has at most 15 out ports, and the card of `workbench-archive` needs 19 (see "Context").

- **The rule in `docs/diagrams.md`.** "The package dependency view" gets one bullet: "**Version packages.** A package that depends on the other packages only for a version bump is not in the package view. It has no card and no arrows. The architecture document names it below the table of the packages." The ruling of the owner permits this change outside `nodejs/wishem/` (D9).
- **`render.mjs`.** The package in the folder `workbench-archive` has the name `@thrashplay/wishem`. Each other package has the name `@thrashplay/wishem-<folder>`. The name check accepts `@thrashplay/wishem` only for the folder `workbench-archive`. The name check runs on each folder first. Then the view leaves out the package in the folder `workbench-archive` with the name `@thrashplay/wishem`, so the view has no card of it and no arrow from it. A different folder with that name fails the name check. `workbench-archive` goes out of the layer "Checks and releases". The layer keeps its name, so the label of its band does not change. The check "each package is a development dependency of `docs-check`" and the check of the table rows then do not apply to `workbench-archive`. The name `@thrashplay/wishem` does not start with `@thrashplay/wishem-`, so `readPackages` does not read it as a Wishem dependency of `docs-check`, and the line "Tests with: each other package" of `docs-check` stays.
- **The tests of `docs-check`.** `src/architecture.test.ts` compares the arrows of the view with the `dependencies` (`runtimePairs`) and the line "Tests with" with the `devDependencies`. Both helpers skip the manifest with the name `@thrashplay/wishem`. New tests: the view has no card `workbench-archive` and no arrow from it; the check fails when a different folder has the name `@thrashplay/wishem`.
- **The architecture `README.md`.** The table of the package view has no row of `workbench-archive`. One sentence below the table says: "`@thrashplay/wishem` (the folder `workbench-archive`) is not in the view. It depends on each other package except `docs-check`, only for its version (`docs/diagrams.md`)." The sentence of the README that gives the check of the name names the exception.
- **The run and the label check.** Task 1 runs `render.mjs`, and the implementer looks at `packages-light.svg` and `packages-dark.svg` in each theme. The view has one card fewer, so the layout of the bottom layer changes. A route check of `render.mjs` covers the cards and the labels of the bands, not the text of a card or the legend. So Task 1 also runs a one-off script in `.superpowers/` that counts, for each `<text>` element of `packages-light.svg`, the arrow segments that cross its box, and compares the counts with `packages-light.svg` of `origin/main`. A label with more crossings than on `origin/main` is a finding of the report. After Task 2 adds the dependencies of D2, `render.mjs --check` passes with no change to an SVG file. The fix round of the plan ran the exception on a copy of `render.mjs` and of the package files, with the new name and the 15 new entries: the script wrote the view with no card of `workbench-archive`, the card of `docs-check` kept "Tests with: each other package", and `--check` passed.
- **Container diagram.** The archive writer container covers the two scripts of the package: `scripts/write-archive.ts` and `scripts/release-assets.ts`. A new relationship goes from the archive writer to the Wishem command process with the label "Starts [child process]", because the `release-assets` script runs `wishem build`. The table row of the archive writer says that the job `release-assets` of the CI run of `main` runs `release-assets`. The cards of the archive writer and the workbench archive keep the line "Package: workbench-archive".
- **System context diagram.** The card of "GitHub releases" says that it holds the workbench archive and the sample product build. No element and no relationship changes.

Alternatives: 15 arrows from the card of `workbench-archive` (the layout has no room for them, and 5 of them fail alone); arrows only to the four launcher packages, with a field of `package.json` that holds the list (a new configuration field, and a card line for the other entries); the 15 entries in `optionalDependencies` (against choice 2 of the owner, and `optionalDependencies` means that the install can fail).

### D8. The guide test of the `release-assets` script

`tests/release-assets.guide.test.ts` of `@thrashplay/wishem` runs in `test:ui` (`node --test tests/*.guide.test.ts tests/*.ui.test.ts`), so the job `ui-tests` runs it for each pull request that changes a Wishem package. The entry `@thrashplay/wishem#test:ui` of `turbo.json` has the inputs `scripts/**` and `tests/**`, and `dependsOn` `build`. It must have an input for each file that the `release-assets` script reads. The entry already has `nodejs/wishem/*/package.json`, `nodejs/wishem/*/src/**`, `sample-product/model/**`, `sample-product/views/**`, `docs/designer-guide.md`, and the files of `workbench-app` and `workbench` that the archive writer reads. Task 1 adds the two inputs that are not there: `$TURBO_ROOT$/nodejs/wishem/sample-product/scripts/**` (the product scripts of `--product-scripts`) and `$TURBO_ROOT$/nodejs/wishem/command/bin/**` (the bin `wishem` that the script runs). The `build` of `sample-product` has only `src/**` as inputs, so `^build` does not change the hash for a change to `sample-product/scripts/`.

The file holds two tests, in this order:

1. **"the release-assets script writes the archive and the sample product build"**: runs `node scripts/release-assets.ts` in the folder of the package, as the job does. It expects exit code 0 and the line of D4. `.release-assets/` holds exactly `wishem-workbench-<version>.tgz` and `sample-product.tar.gz`, with `<version>` from `package.json`, and no folder. The test extracts `sample-product.tar.gz` in a new temporary folder. The folder `sample-product` holds `run.mjs`, `page/index.html`, `NOTICE.txt`, and `THIRD-PARTY-NOTICES.txt`, and no folder `godot`. The test runs `node run.mjs --port 0` in its own process group, waits for the line `wishem: page at http://127.0.0.1:<port>/`, gets that address with `fetch`, and expects status 200 and an HTML body. It sends `SIGTERM` and expects exit code 0.
2. **"npm installs the archive from the path of the release URL"**: starts a `node:http` server on `127.0.0.1` with port 0. The server gives the archive of test 1 only at the path `/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%40<version>/wishem-workbench-<version>.tgz`, and status 404 at each other path. It records each path that it gets. The test runs `npm install --global --prefix <tmp> http://127.0.0.1:<port><path>` in a new temporary folder outside the repository. It expects exit code 0, a recorded path that is the encoded path exactly, and `<tmp>/bin/wishem` with no argument gives exit code 2 and the four usage lines.

An `after` hook kills each process group, closes the server, removes each temporary folder, and removes `.release-assets/` of the package (a fixed path). The other test files of `test:ui` do not use `.release-assets/`, so `node --test` can run the files at the same time.

The limits: see "Rules for the automated tests".

### D9. The files outside `nodejs/wishem/`

The plan changes no file in `.github/workflows/`, `.changeset/config.json`, or `docs/CICD.md`. It changes these files outside `nodejs/wishem/`:

- `turbo.json`: the key `@thrashplay/wishem-workbench-archive#test:ui` becomes `@thrashplay/wishem#test:ui`, and its `inputs` get the two entries of D8. The plan cannot work with no change: turbo finds the entry of a task by the name of the package. With the old key, the entry does not apply to `@thrashplay/wishem`, so `test:ui` loses its `dependsOn` (`build` and `^build`) and its inputs outside the folder, and turbo can refuse a key that names no package. With no new inputs, a pull request that changes only a product script of `sample-product` replays the guide test from the cache. No other entry of `turbo.json` changes. The owner permits a change to a Wishem entry of `turbo.json` (`docs/autonomous-flow.md`).
- `docs/diagrams.md`: the bullet "Version packages" of D7. The owner ruled it on 2026-11-29 (comment on #550).
- `.changeset/*.md`: the 11 pending changesets of D1, and the changesets of this change.
- `.repo-kit.yml`: the key of the Wishem entry `@thrashplay/wishem-workbench-archive` becomes `@thrashplay/wishem`.
- `README.md` of the repository: `pnpm update-readme` writes the new name in the package list.
- `pnpm-lock.yaml`: `pnpm install` writes the new dependencies.

### D10. The release by hand when the job fails

The job `release-assets` can run again from the page of the CI run ("Re-run failed jobs"). The script empties `.release-assets/` first, and the upload uses `--clobber`, so a second run gives the same files. When a second run also fails, the lead agent runs the steps of the job by hand from the commit of the tag:

```bash
git checkout '@thrashplay/wishem@<version>'
pnpm install
pnpm release-assets --filter @thrashplay/wishem
node tooling/scripts/bin/upload-release-assets.js '@thrashplay/wishem@<version>' nodejs/wishem/workbench-archive
```

The README of `workbench-archive` gives these steps. The release steps with `gh release create` and the tags `wishem-workbench-v<version>` and `wishem-sample-product-v<version>` go away from the READMEs.

### D11. The documents

- `workbench-archive/README.md`: the name `@thrashplay/wishem` (title and filters), the dependencies of D2, the script `release-assets`, the guide test, and "Release steps" of D10.
- `product-build/README.md`: "Release steps" says that the sample product build is a file of the release `@thrashplay/wishem@<version>`, with a link to the release steps of `workbench-archive/README.md`.
- `docs/designer-guide.md`: "Install" and "Install a new version" of D6.
- `docs/autonomous-flow.md`, "Where a change is permitted": the release line already names #851 and the change `550-release-workflow` (#923). Only its last sentence changes. "Until that change is merged, the lead agent makes a release by hand with `gh release create`." becomes "The lead agent makes the files of a release by hand only when the job `release-assets` fails (the release steps of `workbench-archive/README.md`)." The bullet of the Version Packages pull request and its two items do not change.
- `docs/autonomous-flow.md`, step 7 of "When a milestone is complete": the sentence "Before the change `550-release-workflow` is merged, make the release by hand." goes away.
- `docs/concepts.md` (the release of a product build, line 520): a release of Wishem is the changesets release `@thrashplay/wishem@<version>` that the CI run of `main` makes when the Version Packages pull request merges. It holds the sample product build and the workbench archive. Marked **Agreed**, owner, 2026-11-29, with a link to #851.
- `docs/concepts.md` (the workbench archive, line 521): "A GitHub prerelease holds it, and the lead agent makes the prerelease by hand." becomes "The release `@thrashplay/wishem@<version>` holds it (see the item above)." The label of the item does not change.
- The build commands with the filter `"@thrashplay/wishem-*"`: the glob does not select `@thrashplay/wishem`. The filter becomes `"@thrashplay/wishem*"` in `docs/milestones/a1-construct.md`, `a2-time.md`, `a3-react-views.md`, `a4-workbench.md`, `a6-distribution.md`, `w1-workbench-components.md`, `workbench/README.md`, and `workbench-app/README.md`.
- `docs/milestones/a6-distribution.md`, section 4 step 4: the default version is the version of `@thrashplay/wishem` (`0.1.0` after the rename), so the archive has the name of the archive of step 1. The step runs the script with a new `--out` folder, and its result is `wishem-workbench-<version>.tgz`, with `<version>` from `package.json` of `@thrashplay/wishem`.
- `nodejs/wishem/CLAUDE.md`: the line of `workbench-archive` gives the name `@thrashplay/wishem`, the dependencies of D2, and the script `release-assets`.
- The architecture document: D7.

## C4 system context diagram after the change

Changed: the card of "GitHub releases" says that it holds the workbench archive and the sample product build. No element and no relationship is new, moved, or removed.

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  wishem[Wishem<br/>Software System]
  gh[GitHub releases<br/>External system<br/>Holds the workbench archive and the sample product build]
  npm[npm registry<br/>External system]
  designer -->|Starts it, edits files, and looks at the page<br/>terminal, text editor, web browser| wishem
  enduser -->|Runs a product build and looks at it<br/>terminal, web browser, Godot| wishem
  designer -->|Downloads the workbench archive<br/>npm, HTTPS| gh
  designer -->|Gets the third-party packages<br/>npm, HTTPS| npm
```

## C4 container diagram after the change

New: the relationship from the archive writer to the Wishem command process with the label "Starts [child process]". Changed: the row of the archive writer names the two scripts and the job `release-assets`. The other containers and relationships do not change. The diagram shows them in short form.

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  subgraph wishem[Wishem]
    page[Page<br/>React, web browser]
    wb[Workbench process<br/>Node.js]
    cmd[Wishem command process<br/>Node.js]
    pcp[Product construct process<br/>Node.js]
    mf[(Model folder<br/>JSON files)]
    pmf[(Product model folder<br/>JSON files)]
    others[The other containers of main:<br/>check process, reapers, product scripts folder, sample construct process,<br/>React page server, React page, PixiJS process, PixiJS page, Godot runner,<br/>Godot application, product process, construct process, product page, Godot app of a build]
    gexp[Godot export<br/>Godot, Docker]
    build[(Product build<br/>files)]
    writer[Archive writer<br/>Node.js]
    archive[(Workbench archive<br/>files)]
  end
  designer --> page
  designer --> wb
  designer --> cmd
  designer -->|Installs<br/>npm| archive
  page -->|Gets page code, connects to the hub| wb
  wb -->|Starts, stops, and reaches the hub| pcp
  cmd -->|Starts, stops, and reaches the hub| pcp
  wb -->|Reads, watches, and writes| mf
  wb -->|Reads, watches, and writes| pmf
  cmd -->|Writes<br/>file system| build
  cmd -->|Starts<br/>Docker| gexp
  enduser --> others
  writer -->|Writes<br/>file system| archive
  writer -->|Starts<br/>child process| cmd
```

Table rows after the change (changed):

| Element        | Type               | Responsibility                                                                                                                                                                                                                                                                                                                               |
| -------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Archive writer | Container: Node.js | Copies the run-time Wishem packages of the checkout, builds `start.js` of `workbench-app`, and writes the workbench archive with its notices. `release-assets` also starts `wishem build` for the sample product build. The job `release-assets` of the CI run of `main` runs `release-assets`. A person runs `write-archive.ts` for a test. |

The packages column of the row: `workbench-archive` (`scripts/write-archive.ts`, `scripts/release-assets.ts`, `src/archive/`), `product-build` (`writeArchive`, `writeNotices`), Vite.

## Main flow

```mermaid
sequenceDiagram
  participant CI as ci.yaml (push to main)
  participant P as publish.yaml: publish
  participant M as publish.yaml: release-assets-matrix
  participant J as publish.yaml: release-assets
  participant S as release-assets script
  participant C as wishem build (command)
  participant G as GitHub releases
  CI->>P: after lint-build-test
  P->>P: changesets publish (Version Packages merged)
  P->>G: tags and releases, also @thrashplay/wishem@0.2.0
  P-->>M: publishedPackages
  M->>M: select @thrashplay/wishem (it has release-assets)
  M-->>J: [{name, version, path, tag}]
  J->>J: turbo build of @thrashplay/wishem and its dependencies (cache)
  J->>S: pnpm release-assets --filter=@thrashplay/wishem
  S->>S: empty .release-assets/, writeWorkbenchArchive
  S->>C: build --product ... --out <tmp>/sample-product
  C-->>S: <tmp>/sample-product.tar.gz
  S->>S: copy to .release-assets/, remove <tmp>
  J->>G: upload the two files and SHA256SUMS (--clobber)
  Note over J,G: Error paths
  S--xJ: a build or a write fails: exit 1, no upload, the release has no files
  J->>G: the release does not exist: gh release create --verify-tag
  P--xM: no new version of @thrashplay/wishem: no release-assets job for it
```

## Interfaces

In `@thrashplay/wishem` (`nodejs/wishem/workbench-archive`, private). The root entry does not change. `LAUNCHER_PACKAGES` and `collectPackages` are internal to `src/archive/`.

```ts
/** The Wishem packages that the launcher imports. The archive holds their closure. */
export const LAUNCHER_PACKAGES: readonly string[]

/** The closure of the workspace dependencies of `start`, each of them a dependency of `root`. */
export const collectPackages: (root: string, start: readonly string[]) => Promise<ArchivePackage[]>

/** `writeWorkbenchArchive` for the folder `root` of a launcher package. The tests use it with a fixture. */
export const writeWorkbenchArchiveFrom: (
  root: string,
  options: WorkbenchArchiveOptions,
  launcherPackages?: readonly string[], // default LAUNCHER_PACKAGES
) => Promise<WorkbenchArchive>
```

The script contract of `release-assets` (`scripts/release-assets.ts`): no argument; output `.release-assets/wishem-workbench-<version>.tgz` and `.release-assets/sample-product.tar.gz`, with `<version>` from `package.json`; exit code 0, or 1 with the line of the failed step.

## Examples

The script in a checkout (the version is `0.2.0`):

```
$ pnpm build --filter "@thrashplay/wishem..."
$ pnpm --filter @thrashplay/wishem release-assets
wishem: archive at /work/opus/nodejs/wishem/workbench-archive/.release-assets/wishem-workbench-0.2.0.tgz
wishem: product /work/opus/nodejs/wishem/workbench-archive/node_modules/@thrashplay/wishem-sample-product/model
wishem: product scripts /work/opus/nodejs/wishem/workbench-archive/node_modules/@thrashplay/wishem-sample-product/scripts
wishem: views /work/opus/nodejs/wishem/workbench-archive/node_modules/@thrashplay/wishem-sample-product/views/react
wishem: build at /tmp/wishem-release-assets-Xk2Jd8/sample-product
wishem: archive at /tmp/wishem-release-assets-Xk2Jd8/sample-product.tar.gz
wishem: release assets at /work/opus/nodejs/wishem/workbench-archive/.release-assets: wishem-workbench-0.2.0.tgz, sample-product.tar.gz
$ ls nodejs/wishem/workbench-archive/.release-assets
sample-product.tar.gz  wishem-workbench-0.2.0.tgz
```

The install of a designer:

```
$ npm install --global https://github.com/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%400.2.0/wishem-workbench-0.2.0.tgz
added 212 packages in 9s
$ wishem
usage: wishem new <folder>
       wishem workbench [<folder>] [--port <number>] [--hub-port <number>]
       wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]
       wishem build --product <folder> --out <folder> [--product-scripts <folder>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>]
```

Error cases:

```
$ rm -rf nodejs/wishem/hub/dist
$ pnpm --filter @thrashplay/wishem release-assets
wishem: @thrashplay/wishem-hub is not built. Run pnpm build first.
$ echo $?
1
$ ls nodejs/wishem/workbench-archive/.release-assets
$ pnpm --filter @thrashplay/wishem-docs-check test   # with no hub entry in the dependencies of @thrashplay/wishem
FAIL  src/wishem-dependencies.test.ts > @thrashplay/wishem depends on each Wishem package except docs-check
AssertionError: these Wishem packages are not in the dependencies of @thrashplay/wishem: @thrashplay/wishem-hub
```

The usage lines of `wishem` are `USAGE` of `src/launcher/usage.ts` on `main`. The count of packages of npm is an example.

## UI

The change adds no user interface and changes no screen. No style guide entry changes.

## Failure Modes

| Failure                                                                        | Result                                                                                                                         | Recovery                                                                                 |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| No pending changeset names a Wishem package                                    | No new version of `@thrashplay/wishem`; no release and no job for it                                                           | None needed                                                                              |
| A Wishem package is not in `dependencies` of `@thrashplay/wishem`              | `src/wishem-dependencies.test.ts` of `docs-check` fails in the pull request and names the package                              | Add the package to `dependencies`                                                        |
| The publish of changesets fails before it makes the tags                       | `published` is not `true`; the jobs of the release assets do not run                                                           | The next CI run of `main` publishes, and the job follows                                 |
| The publish fails after it made the tag `@thrashplay/wishem@<version>`         | The jobs of the release assets do not run; the next run finds the tag and publishes nothing; the release has no files          | The release by hand of D10                                                               |
| A build of a dependency or the `release-assets` script fails in the job        | The step `Build release assets` fails with the line of the build or of the script; no upload; the release exists with no files | Correct the fault on `main`, then D10 from the commit of the tag                         |
| The job stops between the uploads, or an upload fails                          | The release has some of the files                                                                                              | "Re-run failed jobs"; the script writes the same files and `--clobber` replaces each one |
| A file of an earlier local run is in `.release-assets/`                        | The script removes the folder first, so the upload gets only the two files of this run                                         | None needed                                                                              |
| The release `@thrashplay/wishem@<version>` does not exist when the job uploads | `upload-release-assets.js` makes it with `--verify-tag`, then uploads                                                          | None needed                                                                              |
| The job takes more than 20 minutes                                             | GitHub stops the job; the release has no files or some files                                                                   | "Re-run failed jobs" (the turbo cache of the first run helps); report the time for #502  |
| The guide test of the script fails in a pull request                           | The job `ui-tests` fails, and the pull request does not merge                                                                  | Correct the script or the fault                                                          |
| npm changes the encoded path of the URL                                        | Test 2 of D8 fails and names the path that the server got                                                                      | The guide gives a different form of the URL; report it                                   |
| A Wishem package gets a minor change, and `@thrashplay/wishem` gets only patch | The release has a patch version                                                                                                | The owner adds a changeset for `@thrashplay/wishem` with the bump                        |

The upload is idempotent through `--clobber`, and the script gives the same files for the same commit. The script removes only `.release-assets/` of its package and the temporary folder that it made.

## Package Impact

| Package                         | Published or private | Bump  | Why                                                                                                                                                           |
| ------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem`            | private              | minor | The new name (from `@thrashplay/wishem-workbench-archive`), the dependencies, the start of the copy of the writer, the script `release-assets`, and the guide |
| `@thrashplay/wishem-docs-check` | private              | patch | The development dependency `@thrashplay/wishem`, the name in the architecture tests, and the new check test                                                   |

The READMEs of `product-build` change, but no file of its `src/` changes, so it gets no bump. `docs/` of `nodejs/wishem/` is not a package. The guide (`docs/designer-guide.md`) is `GUIDE.md` of the archive, so its change is a patch of `@thrashplay/wishem`. No package is published to npm. No change is breaking for a consumer: `docs-check` is the only package that names the old name, and this change updates it.

The changesets of the implementation:

1. `@thrashplay/wishem` minor (Task 1): "The package has the name `@thrashplay/wishem`, the name of the npm package in the archive."
2. `@thrashplay/wishem-docs-check` patch (Task 1): "The check of the architecture document knows the package `@thrashplay/wishem`, and the package view leaves it out."
3. `@thrashplay/wishem` patch (Task 2): "`@thrashplay/wishem` depends on each Wishem package, so that a new version of a Wishem package gives it a new version. The archive holds the same packages."
4. `@thrashplay/wishem-docs-check` patch (Task 2): "A test checks that `@thrashplay/wishem` depends on each Wishem package."
5. `@thrashplay/wishem` minor (Task 3): "The `release-assets` script writes the workbench archive and the sample product build for the release `@thrashplay/wishem@<version>`."
6. `@thrashplay/wishem` patch (Task 4): "The guide gives the install URL of the release `@thrashplay/wishem@<version>`."

The commit of this plan touches no package. It gets one empty changeset: "The plan of the CI release of Wishem (#550) uses the release assets of `@thrashplay/wishem`."

## Open bugs and issues of the same files or behavior

The search of the open issues with the label `app:wishem` on 2026-11-29 found one open issue of the type `Bug` that touches the same files:

- **#919** (Bug): the scenario "A product construct process watches the product scripts" of `openspec/specs/wishem/architecture/diagrams/spec.md` says "no relationship from the workbench process to it", and two scenarios of #874 say that the workbench process reads the product scripts folder. The delta spec `wishem/architecture/diagrams` of this change MODIFIES "The container diagram of the runtime units", so it holds a copy of that scenario. This change does not correct the scenario. Each delta spec that copies the scenario of #919 copies the text of `main` at the time of the archive. The archive step compares each MODIFIED requirement with `main` again, so that the archive does not put back the text that #919 corrects.

These open issues of other types touch the same files or behavior:

- **#847** (Feature): `npm-shrinkwrap.json` in the workbench archive. The script uses the archive writer with no other change, so a later shrinkwrap is in each release.
- **#848** (Feature): defaults of the project for `wishem build`. Not touched. The script gives each option.
- **#832** (Task): PixiJS views in a product build. When it merges, the sample product build of a release can hold them. This change does not add them.
- **#833** (Task): a single executable and a native Godot export. A later release file. Not touched.
- **#834** (Task): the stage folder of a stopped Godot export. The script exports no Godot pack, so it is not affected.
- **#502** (Task): CI performance and stability. The job `ui-tests` runs one more guide test file for each pull request that changes a Wishem package. With D2, a change to `browser-server`, `pixi-page`, `renderer-pixi`, `sample-product`, or `three-renderers` now also selects `test:ui` of `@thrashplay/wishem`. Task 3 measures the time that the file adds and writes it in the report.

## Overlaps

- **#454 (the Version Packages pull request).** After the merge of this change, the bot updates it with `@thrashplay/wishem` `0.2.0`. Its merge makes the first release from CI.
- **#543 and #544 (merged).** The file names and the options of the sample product build come from their release steps. Their releases by hand do not change.
- **#851 (the Question issue).** The record of the choices of the owner.

## The test guide

The results are the results after the change. Run each step from the root of the worktree after `pnpm install`. Steps 6 and 8 need the network (npm). Step 4 needs no network. No step needs Docker. Steps 11 to 13 are steps after the merge: the lead agent does them after the merge of this change, when it merges the Version Packages pull request one time (`docs/autonomous-flow.md`).

1. Build: `pnpm build --filter "@thrashplay/wishem..."`. Result: exit code 0.
2. The name: `node -p "require('./nodejs/wishem/workbench-archive/package.json').name"`. Result: `@thrashplay/wishem`. `git grep -n wishem-workbench-archive -- ':!openspec/changes/archive' ':!openspec/changes/550-release-workflow' ':!openspec/specs'` prints no line. (`openspec/specs/wishem/` names the old package until the archive of this change.)
3. The dependencies: `pnpm --filter @thrashplay/wishem-docs-check test`. Result: the tests pass. Remove `@thrashplay/wishem-hub` from `dependencies` of `nodejs/wishem/workbench-archive/package.json` and run the tests again. Result: a test fails, and its message names `@thrashplay/wishem-hub`. Restore the file.
4. The script: `pnpm --filter @thrashplay/wishem release-assets; ls nodejs/wishem/workbench-archive/.release-assets`. Result: the lines of "Examples" with the version of `package.json`, exit code 0, and the two files only.
5. The archive: `tar -tzf nodejs/wishem/workbench-archive/.release-assets/wishem-workbench-*.tgz | grep -c -E 'node_modules/@thrashplay/wishem-(pixi-page|three-renderers|renderer-pixi|sample-product|browser-server)/'`. Result: `0`.
6. The install outside the repository:

   ```bash
   P=$(mktemp -d)
   (cd "$P" && npm install --global --prefix "$P" "$OLDPWD"/nodejs/wishem/workbench-archive/.release-assets/wishem-workbench-*.tgz)
   "$P/bin/wishem"; echo $?
   ```

   Result: npm ends with exit code 0. `wishem` prints the four usage lines, then `2`.

7. The sample product build:

   ```bash
   E=$(mktemp -d)
   tar -xzf nodejs/wishem/workbench-archive/.release-assets/sample-product.tar.gz -C "$E"
   ls "$E/sample-product"; (cd "$E/sample-product" && node run.mjs --port 0)
   ```

   Result: the folder holds `run.mjs`, `page`, `NOTICE.txt`, and `THIRD-PARTY-NOTICES.txt`, and no `godot`. `run.mjs` prints `wishem: page at http://127.0.0.1:<port>/`. Open the address in a web browser. Result: the page of the sample product shows the color and the count, and the count goes up. Press Ctrl+C. Result: exit code 0.

8. The encoded URL: `node --test nodejs/wishem/workbench-archive/tests/release-assets.guide.test.ts`. Result: the two tests pass, and the file ends in less than 140 seconds.
9. The bump: `node .superpowers/bump-check.mjs @thrashplay/wishem-hub` and `node .superpowers/bump-check.mjs @thrashplay/wishem-browser-server`. Task 2.5 writes the script in `.superpowers/` of the worktree of the change (not committed). The script resolves `@changesets/assemble-release-plan`, `@changesets/config`, and `@manypkg/get-packages` from `@changesets/cli` (with `createRequire`). It reads the packages of the workspace with `getPackages` and the configuration with `readConfig`, and calls `assembleReleasePlan` with one synthetic changeset only (a patch of the package of the argument) and no pending changeset of `.changeset/`. It prints the release of `@thrashplay/wishem`. Result for each package: `@thrashplay/wishem` has the type `patch`. (`pnpm exec changeset status` cannot show this: four pending changesets give `@thrashplay/wishem` a minor bump.)
10. The task graph of the job: `pnpm exec turbo run release-assets --filter @thrashplay/wishem --dry=json`. Result: the tasks hold `@thrashplay/wishem#release-assets` and the `build` of `@thrashplay/wishem`, `@thrashplay/wishem-command`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-sample-product`, and `@thrashplay/wishem-workbench-app`.
    Steps after the merge (the lead agent, after the merge of this change):

11. The first release from CI: merge the Version Packages pull request one time (`docs/autonomous-flow.md`, with its check that each bumped package is private). Open the CI run of `main` of that merge. Result: the jobs `publish`, `release-assets-matrix`, and `release-assets (@thrashplay/wishem)` pass.
12. The files of the release:

    ```bash
    V=$(git show origin/main:nodejs/wishem/workbench-archive/package.json | node -p "JSON.parse(require('fs').readFileSync(0, 'utf8')).version")
    D=$(mktemp -d)
    GH_ORG=twin-digital gh release download "@thrashplay/wishem@$V" -R twin-digital/opus -D "$D"
    ls "$D"; (cd "$D" && sha256sum -c SHA256SUMS)
    P=$(mktemp -d)
    npm install --global --prefix "$P" "https://github.com/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%40$V/wishem-workbench-$V.tgz"
    "$P/bin/wishem"; echo $?
    E=$(mktemp -d); tar -xzf "$D/sample-product.tar.gz" -C "$E"
    (cd "$E/sample-product" && node run.mjs --port 0)
    ```

    Result: the release holds exactly `wishem-workbench-<version>.tgz`, `sample-product.tar.gz`, and `SHA256SUMS`. `sha256sum -c` prints two lines with `OK`. npm installs from the encoded URL with exit code 0, and `wishem` prints the four usage lines, then `2`. `run.mjs` prints `wishem: page at http://127.0.0.1:<port>/`, and that address gives the page. Press Ctrl+C. Result: exit code 0. Record the result on #550.

13. The list of the releases: open `https://github.com/twin-digital/opus/releases?q=%40thrashplay%2Fwishem%40`. Result: the list shows `@thrashplay/wishem@<version>`, and no release of a different package. If it shows a different package, record it on #550 (D6).

Automated tests of these steps:

- `docs-check/src/wishem-dependencies.test.ts` (vitest, Task 2): step 3.
- `docs-check/src/architecture.test.ts` (vitest, Task 1): the name rule of D7, and the package view with no card of `@thrashplay/wishem`.
- `workbench-archive/src/archive/write-workbench-archive.test.ts` and `packages.test.ts` (vitest, Task 2): the start of the closure (D3), and each entry of `LAUNCHER_PACKAGES` in `dependencies`.
- `workbench-archive/tests/release-assets.guide.test.ts` (`node --test`, real processes, Task 3): steps 4, 6, 7, and 8.
- `workbench-archive/tests/install.guide.test.ts` (`node --test`, Task 2): step 5 (no demo package in the archive).

Steps 9 and 10 are checks of the implementer. Steps 11 to 13 use GitHub, and the lead agent does them after the merge.

### Rules for the automated tests

- **Margin.** Each time limit is at least 3 times the time that the implementer measures. Each wait has its own limit, below the timeout of its test, and the timeout of each test is above the sum of its waits. The limits of `tests/release-assets.guide.test.ts`: the script 40 seconds, the listing and the extract 10 seconds, the page line 15 seconds, the fetch of the page 5 seconds, the end after `SIGTERM` 10 seconds (test 1: timeout 85 seconds); the install 30 seconds, the launcher 10 seconds (test 2: timeout 45 seconds). The sum of the timeouts is 130 seconds, so the file ends in less than 150 seconds, and also in less than the 140 seconds of `heavy.mjs`. The measured times of `install.guide.test.ts` (the install 3 to 8.4 seconds, the start of a build 1 second) give the first values. When 3 times a measured time is above its limit, the implementer stops and reports it.
- **Processes.** Each test starts the script, `run.mjs`, and npm in their own process group (the `start` and `run` helpers of `tests/support.ts`), and the `after` hook kills each group, on a pass and on a failure.
- **Ports.** `run.mjs` runs with `--port 0`, and the server of test 2 listens on port 0 of `127.0.0.1`. The `after` hook closes the server. The change adds no fixed port, so the port table of `autonomous-flow.md` does not change.
- **Folders.** Each install prefix and each extract folder is a new temporary folder outside the repository (`tempFolder` of `tests/support.ts`). The `after` hook removes them and `.release-assets/` of the package.
- **GitHub.** No automated test calls GitHub.
- **Turbo.** Each file outside `src/` that a test reads is an input of its turbo task. `scripts/**`, `tests/**`, `sample-product/model/**`, and `sample-product/views/**` are already inputs of `@thrashplay/wishem#test:ui`. Task 1 adds `sample-product/scripts/**` and `command/bin/**` (D8). `nodejs/wishem/*/package.json` is already an input of `@thrashplay/wishem-docs-check#test`.
- **Break the code.** For each test with real processes, the implementer breaks the code on purpose (for example, the script adds `--godot-views`, writes the build folder into `.release-assets/`, or skips the copy of `sample-product.tar.gz`; the server decodes the path), shows that a test fails, and restores the code. The report gives the failing run.

## Risks / Trade-offs

- [Each new version of a Wishem package gives `@thrashplay/wishem` a new version and a release with a Godot-free build, also for a change that no designer sees, such as a change to `pixi-page`] → accepted by the owner. The bump is a patch.
- [The bump of `@thrashplay/wishem` is always patch] → the owner adds a changeset with the bump (choice 2).
- [The package dependency view does not show `@thrashplay/wishem`, so a reader of the view does not see its dependencies] → ruling of the owner (D7). The sentence below the table of the packages names it, and `docs/diagrams.md` gives the rule.
- [The job `release-assets` has a limit of 20 minutes, and a cold build of the Wishem packages can take long] → the job restores the turbo cache of the CI run. Task 3 measures and reports.
- [The release has no files when the job fails] → D10. A designer who opens the release before the job ends sees no files for a few minutes.
- [The release is not a prerelease, so it can become "Latest" of the repository] → the owner accepts a release or a prerelease. The guide names a version and does not use "latest".
- [A release by hand and a release from CI have different tags] → the releases by hand stay with the tags `wishem-workbench-v0.1.0` and `wishem-sample-product-v0.1.0`. The first release from CI is `0.2.0` (D1), so each version names one archive.
- [The URL search of D6 shows other packages] → step 13 and the fallback of D6.
- [`docs/flow-scripts/break-test-issue.mjs` writes the package name `@thrashplay/wishem-<folder>`, so a break-test issue of the folder `workbench-archive` gets a name that does not exist] → known, and not changed. `@thrashplay/wishem` is not a library package ("Break-tests" of `docs/autonomous-flow.md`: only `docs-check` has it, in `devDependencies`), so it gets no break-test issue. When a package of `nodejs/wishem/` adds it to `dependencies`, the script needs the exception of D7.

## Migration Plan

1. The implementation pull request renames the package, adds the dependencies, the check, the script, the guide test, and the documents.
2. After the merge, the bot updates #454 with `@thrashplay/wishem` `0.2.0`. The lead agent merges #454 one time (`docs/autonomous-flow.md`).
3. The CI run of that merge makes the release `@thrashplay/wishem@0.2.0` with the two files. The lead agent does test guide steps 11 to 13 and records the result on #550.
4. Until #454 merges, the install command of the guide on `main` names `0.2.0`, which does not exist yet, and the URL gives status 404. The body of the implementation pull request says so. The release by hand `wishem-workbench-v0.1.0` stays, and its notes give its own install command.
5. Rollback: remove the script `release-assets` from `package.json` of `@thrashplay/wishem`. The job then attaches no files. The releases that exist do not change.
