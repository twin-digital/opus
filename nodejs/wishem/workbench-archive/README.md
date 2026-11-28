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
| `THIRD-PARTY-NOTICES.txt` | No third-party package                                                                                              |
| `GUIDE.md`                | A copy of `nodejs/wishem/docs/designer-guide.md`                                                                    |
| `node_modules/<package>/` | Each workspace package that the launcher uses at run time                                                           |

Each package in `node_modules/` holds `package.json` (name, version, type, exports, bin, and engines only), `dist/` (when the package has an entry point), `src/` with no test file, and the files of a table in `src/archive/copy-rules.ts` (`model/` of `workbench`, `godot/` and `docker/` of `renderer-godot`, and `index.html`, `vite.config.ts`, and `vite.config.d/` of `workbench-app`). The folder has no `tsconfig*.json` file.

The writer builds `scripts/start.js` of `workbench-app` with Vite (`src/archive/start-script.ts`). Node.js does not run a TypeScript file in a `node_modules` folder.

## The launcher

`bin/wishem.js` imports `dist/launcher/cli.js`. The launcher checks that Node.js has major version 24. It runs `start` and `build` through `@thrashplay/wishem-command/cli`. It prints four usage lines and ends with exit code 2 for no subcommand and for a subcommand that it does not know.

## Tests

- `pnpm test`: the unit tests of the version check and of the refusals of the writer.
- `pnpm test:ui`: `tests/install.guide.test.ts`. It writes the archive, installs it with npm in a temporary folder outside the repository, runs `wishem`, and removes the install. It needs the network.

## Release steps

The lead agent runs these steps after a merge.

1. Check out `main`. Run `pnpm install` and `pnpm build --filter "@thrashplay/wishem-workbench-archive..."`.
2. Write the archive: `node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version 0.1.0 --out /tmp/w`.
3. Install `/tmp/w/wishem-workbench-0.1.0.tgz` outside the repository, and do the steps of the test guide of the change.
4. Make the prerelease: `gh release create wishem-workbench-v0.1.0 --prerelease --title "Wishem workbench 0.1.0" --notes-file <notes> /tmp/w/wishem-workbench-0.1.0.tgz`. The notes give the install command and a link to `nodejs/wishem/docs/designer-guide.md` on `main`.
5. Install from the URL of the release into a new prefix, and run `wishem`. This proves the download from GitHub.

The tag has the form `wishem-workbench-v<version>`. No file in `.github/workflows/` changes.
