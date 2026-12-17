# @thrashplay/wishem

The workbench archive of Wishem. This package holds the archive writer, the `wishem` launcher of an installed workbench, and the script `release-assets` that writes the files of a release. It is private.

## The archive writer

The writer makes one file, `wishem-workbench-<version>.tgz`. The file is an npm package with the name `@thrashplay/wishem`, `"private": true`, the bin `wishem`, and the engine Node.js 26 or later (`>=26`).

```bash
pnpm build --filter "@thrashplay/wishem..."
node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version 0.1.0 --out <folder>
```

```
wishem: archive at <folder>/wishem-workbench-0.1.0.tgz
```

`--version` is optional. The default is the version of this package. The writer changes no file of the checkout. It builds in a temporary folder and removes the folder at the end.

| Condition                                     | Line                                                                               | Exit code |
| --------------------------------------------- | ---------------------------------------------------------------------------------- | --------- |
| The version is not a version such as 0.1.0    | `wishem: --version must be a version such as 0.1.0, not "<version>"`               | 2         |
| A package has no `dist/`                      | `wishem: <package> is not built. Run pnpm build first.`                            | 1         |
| The archive file exists                       | `wishem: <file> exists`                                                            | 1         |
| Two packages need two versions of one package | `wishem: <name> has two versions: <version> (<package>) and <version> (<package>)` | 1         |

`writeWorkbenchArchive` (`src/archive/`) is the function behind the script. It throws a `WorkbenchArchiveError` with the reason `version`, `not-built`, `exists`, or `version-conflict`.

## The layout of the archive

The top folder of the archive is `wishem-workbench-<version>`. npm removes the first folder of each path of a package file.

| Path                      | Content                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `package.json`            | `dependencies` with an exact version for each third-party package, and `bundleDependencies` for the Wishem packages |
| `bin/wishem.js`, `dist/`  | The launcher                                                                                                        |
| `NOTICE.txt`              | `All rights reserved.`, the name Wishem, and the sentence about the licences of the other packages                  |
| `THIRD-PARTY-NOTICES.txt` | A note that the archive holds no third-party package and that npm installs them with their licences                 |
| `GUIDE.md`                | A copy of `nodejs/wishem/docs/designer-guide.md`                                                                    |
| `node_modules/<package>/` | Each workspace package that the launcher uses at run time, with `agent` and its guide and system prompt             |

Each package in `node_modules/` holds `package.json` (name, version, type, exports, bin, and engines only), `dist/` (when the package has an entry point), `src/` with no test file, and the files of a table in `src/archive/copy-rules.ts` (`guide/` and `prompt/` of `agent`, `stages/` of `image-pipeline`, `model/` and `scripts/` of `workbench`, `godot/` and `docker/` of `renderer-godot`, `shell/` of `windows-export`, and `index.html`, `vite.config.ts`, and `vite.config.d/` of `workbench-app`). The folder has no `tsconfig*.json` file.

The writer builds `scripts/start.js` of `workbench-app` with Vite (`src/archive/start-script.ts`). Node.js does not run a TypeScript file in a `node_modules` folder.

## The launcher

`bin/wishem.js` checks that Node.js has major version 26 or later, and prints one line with exit code 1 when it has not. The check runs before the launcher modules load. The bin then imports `dist/launcher/cli.js`. The launcher prints eight usage lines and ends with exit code 2 for no subcommand and for a subcommand that it does not know.

| Subcommand  | What it does                                                                                                                                                                                                                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new`       | `newProject` (`src/launcher/new-project.ts`) writes a project with the component types `Image` and `Position` and no entity, the scripts of the workbench, and the workspace files.                                                                                                                                                          |
| `workbench` | `prepareProject` makes the project a workspace and installs its packages. Then `runWorkbench` of `workbench-app` runs with the paths that `projectPaths` gives for the project.                                                                                                                                                              |
| `start`     | It runs through `@thrashplay/wishem-command/cli`.                                                                                                                                                                                                                                                                                            |
| `build`     | It runs through `@thrashplay/wishem-command/cli`.                                                                                                                                                                                                                                                                                            |
| `export`    | It runs through `@thrashplay/wishem-command/cli`.                                                                                                                                                                                                                                                                                            |
| `id`        | `runId` (`src/launcher/new-id.ts`) prints one new ID: `<prefix>_<UUID>` for the kind `entity` (`e`), `component` (`c`), `component-type` (`ct`), `field` (`fld`), or `asset` (`a`). It reads and writes no file. A kind that is not known, no kind, or more than one argument gives the line of the kinds, the usage lines, and exit code 2. |

```
$ wishem new my-game
wishem: project at /home/ana/games/my-game
wishem: start the workbench with: cd my-game && wishem workbench
$ cd my-game && wishem workbench
wishem: install the packages with pnpm 11.25.0
wishem: the packages are installed
wishem: model /home/ana/games/my-game/workbench/model
wishem: scripts /home/ana/games/my-game/workbench/scripts
wishem: workbench views /home/ana/games/my-game/workbench/views/react
wishem: product /home/ana/games/my-game/product/model
wishem: product scripts /home/ana/games/my-game/product/scripts
wishem: product views /home/ana/games/my-game/product/views/react
wishem: product tests /home/ana/games/my-game/product/tests
wishem: product: 2 component types, 0 entities
wishem: link at ws://127.0.0.1:4747/link
wishem: workbench at http://127.0.0.1:5173/
```

A new project has `workbench/model/` and `workbench/scripts/` (copies of the model folder and of the scripts folder of the base workbench: `AppBar.ts`, `AppBar.script.json`, and `AppBar.script.gen.ts`, which the designer edits), the file `product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json` (the component type `Image`, with the fields `bytes`, `width`, and `height`), `product/model/definitions/ct_5994c154-8574-4b2e-a8ce-732c5d4c3159.json` (the component type `Position`), `product/model/state.json` with no entity, the empty folders `workbench/views/react/` (the views folder of the workbench of the project), `product/views/react/`, `product/scripts/`, and `product/tests/`, the file `PROJECT-GUIDE.md` (a copy of `project-guide/PROJECT-GUIDE.md` of the package `@thrashplay/wishem-agent`: `writeLayout` takes its path as a third parameter, default `PROJECT_GUIDE_FILE`, and a copy that fails removes the staging folder, so no project is made), and the workspace files (see "The workspace and the install"). Its `README.txt` names `PROJECT-GUIDE.md` and `wishem id <kind>`, and gives the commands `wishem workbench`, `wishem test`, and `wishem build --product product/model --product-scripts product/scripts --product-views product/views/react --name <name> --out build/<name>`.

A model folder of a project can hold `assets/` (the asset files), `asset-files.json` (the map of the asset files), and `bytes/` (the byte files, which git holds). The hidden store of the bytes is `.wishem/blobs/` of the model folder. The `.gitignore` of a new project ignores `.wishem/`, `build/`, and `node_modules/`. The installed workbench holds the image reader (`image-size`) that finds the size of a picture.

The copy of a folder of the workbench holds no file of the code storage: no folder `.wishem/`, no file `.<name>.<8 hex>.wishem-old`, and no file `.<name>.<8 hex>.tmp`. `copyPackage` and `wishem new` leave these files out. `wishem workbench` gives `runWorkbench` the option `views` with the folder `workbench/views/react/` of the project, and `writeViews: true`. The agent writes the views of the project there, and a rewind restores them. The views folder of the installed workbench is in no code storage, so no write reaches it. The command makes `workbench/views/react/` when a project of an earlier version has no such folder.

`newProject` writes into `<folder>.new-<hex>` and renames it to `<folder>`. A folder that is not empty gives `wishem: <path> exists and is not empty`, and a path that is a file (or below a file) gives `wishem: <path> is not a folder, or a part of its path is a file`. Both end with exit code 1. An empty folder is replaced. After a fault, `newProject` removes the staging folder and the parent folders that it made.

`wishem workbench [<folder>] [--port <number>] [--hub-port <number>]` gives `runWorkbench` these options: `model` `<project>/workbench/model`, `product` `<project>/product/model`, `productScripts` `<project>/product/scripts` (when the folder exists), `productViews` `<project>/product/views/react`, `productTests` `<project>/product/tests`, `scripts` `<project>/workbench/scripts` (when the folder exists), `viewTypes: false` (the sidecars of the product views still get their prop maps), `cacheDir` `<project>/.wishem/vite`, `sessions` `<project>/.wishem/sessions`, and `serveFolders` the folder of the installed workbench and the project. The command makes `product/tests/` when it does not exist. An unknown option or a bad port gives the error line, the eight usage lines, and exit code 2. A project of an earlier version has no `workbench/scripts/`: the workbench starts with no script and prints no line of scripts. A folder with no `workbench/model/` or no `product/model/` gives `wishem: <path> is not a Wishem project: <missing folder> does not exist. Make one with: wishem new <folder>` and exit code 1, before a process starts.

## wishem test

`wishem test [<folder>]` runs each kept play-test of the project in `<folder>`, or in the current folder. It finds the project with `projectPaths`, sets `process.argv` to `test --product <project>/product/model [--product-scripts <project>/product/scripts] --tests <project>/product/tests`, and imports `@thrashplay/wishem-command/cli`, which prints the lines and sets the exit code (see the README of `command`). A folder that is not a project gives the `ProjectError` line and exit code 1. A second folder or an option gives the error line, the usage lines, and exit code 2.

`wishem actions [<folder>] [--session <id>] [--json]` prints the summary of the newest session log in `<project>/.wishem/sessions`, or of the session `<id>`. It finds the project with `projectPaths`, lists the logs with `listSessions` (the IDs sort as text), and prints `formatSummary` of `summarizeSession`, or the summary as JSON with `--json` (`@thrashplay/wishem-host-nodejs/session-log`). `runActions` gives the exit code: `0` for a summary; `1` with one line on stderr for a folder that is not a project, for no session log (`wishem: <project>/.wishem/sessions has no session log. Start the workbench with: wishem workbench`), and for an unknown `--session`; `2` with the error line and the usage for an unknown option or a second folder. A line of the log that is not correct is skipped, and the command prints `wishem: 1 line of the session log is not correct and is skipped` to stderr.

## Tests

- `pnpm test`: the unit tests of the version check, of the refusals of the writer, of `newProject`, of `projectPaths`, of the files of the archive, of the options of `wishem workbench`, of the workspace files, and of the install (`workspace.test.ts`, `pnpm.test.ts`, `workbench.test.ts`: the pinned pnpm runs on the `file:` fixtures with a temporary store and a closed registry port).
- `pnpm test:ui`: the guide tests in `tests/`. `install.guide.test.ts` writes the archive, installs it with npm in a temporary folder outside the repository, runs `wishem`, and removes the install. `project.guide.test.ts` installs the archive and runs `wishem new` and `wishem workbench` with real processes: the page and its modules, the title that stays after a restart, the tool server (the line with its address, the files `guide/script-api.md` and `prompt/system.md` of `agent`, and the answer 401 to a call with no token), the sample product with its script `Count` in `product/scripts/`, the stop on `SIGTERM`, and the folder that is not a project. `release-assets.guide.test.ts` runs the script `release-assets`, extracts the sample product build, serves it, and installs the archive from a local server at the path of the release URL. `scripts.guide.test.ts` installs the archive, runs `wishem new`, checks the copy of the scripts, starts `wishem workbench` with a script that reads `workbench/model/state.json` of the project, and checks the fault `ERR_ACCESS_DENIED` in the part `update`. `build.guide.test.ts` builds the sample product of a new project, with the script `Count`, with `wishem build --product-scripts product/scripts`, checks the notices, and runs the extracted build. `build-packages.guide.test.ts` makes a project with a folder `packages/` of `file:` fixtures, installs it with the pinned pnpm (`pnpmBin()` and `INSTALL_ARGS`, a temporary store, a closed registry port), and runs `command/dist/cli.js` for the ten steps of the test guide of `970-product-packages`: a build with the package `noise` and its notice, the extracted build on each Node.js binary of `WISHEM_TEST_NODES` (separated by `path.delimiter`; the default is the Node.js of the test), and the stops for a package that imports the model as text, reads its own file, needs a browser, holds a native addon, throws at the load, is not installed, and is a link out of the project. It needs `pnpm build --filter @thrashplay/wishem-command...` first, and it installs no archive and calls no registry. `package-inputs.guide.test.ts` runs `bin/wishem.js` of the checkout (build the package first) with Node.js 26 and a local registry, and does the steps of the test guide of `969-package-inputs`: the add, the hand edit, the undo and the redo, the refusals before pnpm, the failed installs, `Reinstall all`, and the stop during an install. It needs `pnpm build --filter ./nodejs/wishem/workbench-archive` first. `agent-packages.guide.test.ts` runs `bin/wishem.js` of the checkout with Node.js 26, a local registry (`noise`, `typed`, `with-script`, `fresh`, and `png`), and a first `claude` command in the `PATH` that runs `agent/tests/fake-claude.mjs`. It does the steps 1 to 12 of the test guide of `971-agent-package-tools`: the request with its metadata, Allow, Deny, the errors of a young version and of a missing package, the expired request, Stop, the undo and the rewind of a wish with a request, two calls at once, `removePackage`, and the wait with `pending` and the join of a call. A link client answers the requests. Step 13 (the real model) is manual. With Node.js 24, the steps 1 to 12 skip, and one test runs `viewPackage` with the real pnpm. It needs `pnpm build --filter @thrashplay/wishem...` first. `local-registry.test.ts` tests the registry of `local-registry.ts`; `pnpm test:ui` runs it too. `godot.ui.test.ts` builds with a Godot view and an empty `product/scripts/`. When `docker info` fails, the test skips with a reason, and it fails when the environment variable `CI` is set. Before the test, a hook installs the archive and builds a missing Godot image from the `docker/` folder of the installed `renderer-godot`. The limit of the test does not include these steps. `launcher-bin.guide.test.ts` runs the bin as an old Node.js. `cleanup-on-signal.guide.test.ts` checks that a signal removes the temporary folders and kills the processes of the helpers. The tests need the network.

## The workspace and the install

A project is a pnpm workspace with the packages `workbench` and `product`. `WORKSPACE_FILES` (`src/launcher/workspace.ts`) holds the text of `pnpm-workspace.yaml`, `workbench/package.json`, and `product/package.json`. The workspace file has `allowBuilds: {}`, `strictDepBuilds: false`, and `hoistWorkspacePackages: false`. `writeWorkspace` writes the three files with the flag `wx`. `wishem new` calls it.

`wishem workbench` calls `prepareProject` before it starts the workbench:

1. `upgradeProject` writes the missing files of the workspace, in the order `workbench/package.json`, `product/package.json`, `.gitignore` (the line `node_modules/`), `pnpm-workspace.yaml`. It does nothing when `pnpm-workspace.yaml` exists. It prints `wishem: the project is a pnpm workspace now: wrote <paths>`.
2. `foreignLockfiles` finds `package-lock.json` and `yarn.lock` in the root, `workbench/`, and `product/`. The command prints one warning for each file and changes no file.
3. `installPackages` (`src/launcher/pnpm.ts`) runs `node <pnpm>/bin/pnpm.mjs install` with `INSTALL_ARGS` in the root of the project. `pnpmBin` finds the pinned `pnpm` package (the exact version in `dependencies`) with `findPackageJSON`, so no `pnpm` on the `PATH` is needed. The options give no install script, no pnpmfile, and a fixed layout of `node_modules`. The options include `--config.minimum-release-age-strict=true`, so pnpm refuses a version that is younger than 24 hours and changes no file. The install has a limit of 300 seconds. `InstallOptions.force` adds `--force` after `install`. `InstallOptions.phase` is `start` (default) or `run`: the last sentence of each warning is `The workbench starts with the packages that node_modules holds.` or `The workbench keeps the packages that node_modules holds.` Each result that is not ok holds `lines`, the last 20 lines of pnpm that are not empty, and `installMessage(result)` gives its message.

While the workbench runs, `projectPackages` (`src/launcher/workbench.ts`) gives `runWorkbench` the option `packages`: the root, the text of `pnpm-workspace.yaml`, the result of the start install, and an `install` function that runs `installPackages` with `phase: 'run'`, and a `view` function that runs `viewPackage`. The workbench of a project keeps the part `packages` with it.

`viewPackage` (`src/launcher/pnpm.ts`) reads the metadata of a package. It runs `node <pnpm>/bin/pnpm.mjs view <name>@<range> --json --config.ignore-pnpmfile=true --config.fetch-retries=0` in the root of the project, with no shell and in its own process group. One limit of 30 seconds covers the call. The result is `{ ok: true, version, size, dependencies, installScript, published }` or `{ ok: false, reason, young? }`. The version is the highest version of the range that is at least `MINIMUM_RELEASE_AGE_MS` (24 hours) old, because the install refuses a younger version. When that version is not the version that `pnpm view` shows, `viewPackage` runs a second `view` of `<name>@<version>`. `young` is set when no version of the range is old enough. `size` is `dist.unpackedSize` or `null`. `WISHEM_TEST_PNPM` replaces `bin/pnpm.mjs` for `viewPackage` too.

An install that fails, does not end in time, or does not start prints a warning, and the workbench starts. A `SIGINT` or `SIGTERM` during the install stops pnpm, and the command ends with exit code 0.

Only tests set these variables: `WISHEM_TEST_PNPM` (a file that runs in place of `bin/pnpm.mjs`) and `WISHEM_TEST_INSTALL_LIMIT_MS` (the limit of the install). `tests/fixtures/test-pnpm.mjs` is a test pnpm that prints `test pnpm holds` and waits. `tests/fixtures/record-pnpm.mjs` appends its arguments as one JSON line to the file in `WISHEM_TEST_PNPM_ARGS`, and then runs the real pnpm. `tests/fixtures/hold-force-pnpm.mjs` holds like `test-pnpm.mjs` when `--force` is an argument, and ends with exit code 0 in each other case. The packages in `tests/fixtures/packages/` are `file:` packages, or packages that `tests/local-registry.ts` serves on `127.0.0.1`. No test calls the npm registry.

`tests/local-registry.ts` packs the folders of `tests/fixtures/packages/` and serves them as a registry. `startRegistry(folders, { port })` answers `GET /<name>` and `GET /@scope%2fname` with the document of the name (each version, `dist-tags.latest`, `dist.tarball`, `dist.integrity`, `dist.shasum`, and `time`), answers each tarball, and answers 404 for each other path. The `time` of a version is `2020-01-01T00:00:00.000Z`. A package with `"fresh": true` in its `package.json` has the time of the request, so the minimum release age refuses it. `requests` lists the path of each request. `add(folder)` serves one more folder. `pause()` and `resume()` close the port and open it again with the same port number. The command `node tests/local-registry.ts <folder>...` prints `registry at <url>`. The fixture `noise-2` is `noise` 2.0.0.

## The release files

The script `release-assets` writes the two files of a release into `.release-assets/` of this package: `wishem-workbench-<version>.tgz` and `sample-product.tar.gz`. It takes no argument. It empties `.release-assets/` first, writes the archive with `writeWorkbenchArchive`, and then runs `wishem build` for the sample product (the page and no Godot pack, so it needs no Docker).

```bash
pnpm build --filter "@thrashplay/wishem..."
pnpm --filter @thrashplay/wishem release-assets
```

The archive writer starts at the packages in `LAUNCHER_PACKAGES` (`src/archive/packages.ts`). `dependencies` of this package holds each Wishem package except `docs-check`, `lint-rules`, `bench`, and `trial-game`, so a new version of a Wishem package gives this package a new version. The archive holds only the closure of `LAUNCHER_PACKAGES`. The test `src/wishem-dependencies.test.ts` of `docs-check` checks `dependencies`.

## The packages of the code check

The installed `@thrashplay/wishem-agent` checks the code of a script and of a view with `typescript`. The check reads the type packages `@types/react` and `@types/react-dom`, and `csstype` of `@types/react`. The archive holds none of these packages. `dependencies` of the archive gives an exact version of `typescript`, `@types/react`, and `@types/react-dom`, and npm installs them with their licences (`typescript` Apache-2.0, the others MIT). They add about 26 MB to an install.

`typescript` is in `dependencies` of `agent`. The writer takes the versions of `@types/react` and `@types/react-dom` from the folder of `agent`, because `agent` lists them in `devDependencies`. The constant `TYPE_PACKAGES` in `src/archive/packages.ts` names them. The writer refuses two versions of one package with the reason `version-conflict`. A product build does not hold these packages.

## Release steps

The release `@thrashplay/wishem@<version>` is a changesets release. The CI run of `main` makes it when the Version Packages pull request merges. The job `release-assets` of `publish.yaml` runs the script `release-assets` and uploads `wishem-workbench-<version>.tgz`, `sample-product.tar.gz`, and `SHA256SUMS` to it.

When the job fails, run it again from the page of the CI run (`Re-run failed jobs`). The script empties `.release-assets/` first, and the upload replaces the files, so a second run gives the same files.

When a second run also fails, the lead agent runs the steps of the job by hand from the commit of the tag:

```bash
git checkout '@thrashplay/wishem@<version>'
pnpm install
pnpm release-assets --filter @thrashplay/wishem
node tooling/scripts/bin/upload-release-assets.js '@thrashplay/wishem@<version>' nodejs/wishem/workbench-archive
```

No file in `.github/workflows/` changes for a release by hand.
