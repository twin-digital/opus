# @thrashplay/wishem-workbench-archive

The workbench archive of Wishem. This package holds the archive writer and the `wishem` launcher of an installed workbench. It is private.

## The archive writer

The writer makes one file, `wishem-workbench-<version>.tgz`. The file is an npm package with the name `@thrashplay/wishem`, `"private": true`, the bin `wishem`, and the engine Node.js 24.

```bash
pnpm build --filter "@thrashplay/wishem-workbench-archive..."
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

Each package in `node_modules/` holds `package.json` (name, version, type, exports, bin, and engines only), `dist/` (when the package has an entry point), `src/` with no test file, and the files of a table in `src/archive/copy-rules.ts` (`guide/` and `prompt/` of `agent`, `model/` of `workbench`, `godot/` and `docker/` of `renderer-godot`, and `index.html`, `vite.config.ts`, and `vite.config.d/` of `workbench-app`). The folder has no `tsconfig*.json` file.

The writer builds `scripts/start.js` of `workbench-app` with Vite (`src/archive/start-script.ts`). Node.js does not run a TypeScript file in a `node_modules` folder.

## The launcher

`bin/wishem.js` checks that Node.js has major version 24, and prints one line with exit code 1 when it has not. The check runs before the launcher modules load. The bin then imports `dist/launcher/cli.js`. The launcher prints four usage lines and ends with exit code 2 for no subcommand and for a subcommand that it does not know.

| Subcommand  | What it does                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------ |
| `new`       | `newProject` (`src/launcher/new-project.ts`) writes a project with an empty product.             |
| `workbench` | `runWorkbench` of `workbench-app` runs with the paths that `projectPaths` gives for the project. |
| `start`     | It runs through `@thrashplay/wishem-command/cli`.                                                |
| `build`     | It runs through `@thrashplay/wishem-command/cli`.                                                |

```
$ wishem new my-game
wishem: project at /home/ana/games/my-game
wishem: start the workbench with: cd my-game && wishem workbench
$ cd my-game && wishem workbench
wishem: model /home/ana/games/my-game/workbench/model
wishem: product /home/ana/games/my-game/product/model
wishem: product scripts /home/ana/games/my-game/product/scripts
wishem: product views /home/ana/games/my-game/product/views/react
wishem: product: 0 component types, 0 entities
wishem: link at ws://127.0.0.1:4747/link
wishem: workbench at http://127.0.0.1:5173/
```

A new project has the empty folders `product/model/definitions/`, `product/views/react/`, and `product/scripts/`. Its `README.txt` gives the command `wishem build --product product/model --product-scripts product/scripts --product-views product/views/react --name <name> --out build/<name>`.

A model folder of a project can hold `assets/` (the asset files) and `asset-files.json` (the map of the asset files). The hidden store of the bytes is `.wishem/blobs/` of the model folder. The `.gitignore` of a new project ignores `.wishem/`. The installed workbench holds the image reader (`image-size`) that finds the size of a picture.

`newProject` writes into `<folder>.new-<hex>` and renames it to `<folder>`. A folder that is not empty gives `wishem: <path> exists and is not empty`, and a path that is a file (or below a file) gives `wishem: <path> is not a folder, or a part of its path is a file`. Both end with exit code 1. An empty folder is replaced. After a fault, `newProject` removes the staging folder and the parent folders that it made.

`wishem workbench [<folder>] [--port <number>] [--hub-port <number>]` gives `runWorkbench` these options: `model` `<project>/workbench/model`, `product` `<project>/product/model`, `productScripts` `<project>/product/scripts` (when the folder exists), `productViews` `<project>/product/views/react`, `viewTypes: false`, `cacheDir` `<project>/.wishem/vite`, and `serveFolders` the folder of the installed workbench and the project. An unknown option or a bad port gives the error line, the four usage lines, and exit code 2. A folder with no `workbench/model/` or no `product/model/` gives `wishem: <path> is not a Wishem project: <missing folder> does not exist. Make one with: wishem new <folder>` and exit code 1, before a process starts.

## Tests

- `pnpm test`: the unit tests of the version check, of the refusals of the writer, of `newProject`, of `projectPaths`, and of the options of `wishem workbench`.
- `pnpm test:ui`: the guide tests in `tests/`. `install.guide.test.ts` writes the archive, installs it with npm in a temporary folder outside the repository, runs `wishem`, and removes the install. `project.guide.test.ts` installs the archive and runs `wishem new` and `wishem workbench` with real processes: the page and its modules, the title that stays after a restart, the tool server (the line with its address, the files `guide/script-api.md` and `prompt/system.md` of `agent`, and the answer 401 to a call with no token), the sample product with its script `Count` in `product/scripts/`, a save of an asset file that gives the new hash in the part `product`, the stop on `SIGTERM`, and the folder that is not a project. `build.guide.test.ts` builds the sample product of a new project, with the script `Count`, with `wishem build --product-scripts product/scripts`, checks the notices, and runs the extracted build. `godot.ui.test.ts` builds with a Godot view and an empty `product/scripts/`. When `docker info` fails, the test skips with a reason, and it fails when the environment variable `CI` is set. `launcher-bin.guide.test.ts` runs the bin as an old Node.js. `cleanup-on-signal.guide.test.ts` checks that a signal removes the temporary folders and kills the processes of the helpers. The tests need the network.

## Release steps

The lead agent runs these steps after a merge.

1. Check out `main`. Run `pnpm install` and `pnpm build --filter "@thrashplay/wishem-workbench-archive..."`.
2. Write the archive: `node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version 0.1.0 --out /tmp/w`.
3. Install `/tmp/w/wishem-workbench-0.1.0.tgz` outside the repository, and do the steps of the test guide of the change.
4. Make the prerelease: `gh release create wishem-workbench-v0.1.0 --prerelease --title "Wishem workbench 0.1.0" --notes-file <notes> /tmp/w/wishem-workbench-0.1.0.tgz`. The notes give the install command and a link to `nodejs/wishem/docs/designer-guide.md` on `main`.
5. Install from the URL of the release into a new prefix, and run `wishem`. This proves the download from GitHub.

The tag has the form `wishem-workbench-v<version>`. No file in `.github/workflows/` changes.
