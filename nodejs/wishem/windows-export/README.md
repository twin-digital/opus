# @thrashplay/wishem-windows-export

The package makes a Windows application from a product build: one zip file that a player extracts and starts. It runs on Linux, and it runs no Windows program and no system `zip` or `unzip` program.

The package is private. It runs in Node.js.

## The export

```ts
const { file, bytes } = await exportWindows({ build: 'build/my-game', out: 'build/my-game-windows.zip' })
```

The zip holds one folder `<name>/`. The name is `name` of `product.json` of the build, or the option `name`.

| Path in `<name>/`                                   | Content                                                                                              |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `<name>.exe`                                        | `electron.exe` of the release, with the name of the game in its version text and the version 1.0.0.0 |
| Each other file of the release                      | Unchanged. `resources/default_app.asar` is not in the zip.                                           |
| `resources/app/package.json`                        | The manifest of the game window                                                                      |
| `resources/app/main.cjs`, `shell.cjs`, `launch.mjs` | The files of `shell/`                                                                                |
| `resources/app/build/`                              | The product build, unchanged                                                                         |

The export writes `<out>.partial` and renames it to `<out>` at the end. A failure removes `<out>.partial` and does not change `<out>`. Without `replace`, an existing `<out>` stops the export. The option `onStep` gets `electron` before the export gets the release, and `zip` before it writes the zip.

## The Electron release

The export uses one pinned release, `ELECTRON_RELEASE`: Electron 45.7.0 for Windows x64, with its SHA-256. A new release is a change of the version, the file name, the URL, and the SHA-256 together.

The release stays in the cache folder. The export uses the file of the cache when its SHA-256 is the pinned value. Else it downloads the file over HTTPS into the cache and checks the SHA-256 before it uses the file. A file with a different SHA-256 does not stay in the cache.

The cache folder is the folder that `WISHEM_ELECTRON_CACHE` names, as an absolute path. With no value, it is `%LOCALAPPDATA%\wishem\electron` on Windows, else `$XDG_CACHE_HOME/wishem/electron` or `~/.cache/wishem/electron`.

## Failures

A failure is an `ExportError` with a `reason` and the `lines` for the person.

| Reason     | Cause                                                                                                                |
| ---------- | -------------------------------------------------------------------------------------------------------------------- |
| `out`      | `<out>` does not end with `.zip`, or it exists and `replace` is not set.                                             |
| `build`    | The folder is not a product build, the build has no page, or the build holds a link.                                 |
| `name`     | Windows cannot use the name as a file name (`windowsNameProblem`).                                                   |
| `download` | The download failed or got no data for 60 seconds, the SHA-256 is different, or `WISHEM_ELECTRON_CACHE` is relative. |
| `zip`      | The write of the zip failed.                                                                                         |

## Tests

The subpath `./testing` gives `writeFakeRelease(folder)`: a small release with a `file:` URL and its SHA-256. `releaseFromEnv` reads an `ElectronRelease` from the JSON file that `WISHEM_TEST_ELECTRON_RELEASE` names. Only tests set this variable. No test downloads the real release.
