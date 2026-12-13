# @thrashplay/wishem-windows-export

The package makes a Windows application from a product build: one zip file that a player extracts and starts. It runs on Linux, and it runs no Windows program and no system `zip` or `unzip` program.

The package is private. The export runs in Node.js, and the game window runs in Electron.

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

## The part export

The subpath `./part` gives the model subsystem `export` of the workbench. It uses no API of Node.js, so that a page can import it. The part is `{ state }`:

| `state.status` | Other fields                                    |
| -------------- | ----------------------------------------------- |
| `idle`         | None. This is the first state.                  |
| `running`      | `startSeq`, `step` (`build`, `electron`, `zip`) |
| `done`         | `file`                                          |
| `failed`       | `lines`                                         |

The functions of `exportInputs` make the inputs:

- `start()` sets `running` with the step `build` and the sequence number of the input as `startSeq`. A running export refuses it with `An export runs. One export runs at a time.`
- `step({ startSeq, step })` sets the step `electron` or `zip`.
- `report({ startSeq, status, file | lines })` sets `done` or `failed`.

Only the source `export-runner` (`EXPORT_RUNNER_ID`) can send `step` and `report`. The part does not change for a `startSeq` that is not the `startSeq` of the running export.

## The game window

The files of `shell/` are the application of `<name>.exe`. They run with the Node.js of Electron and have no build step. `main.cjs` calls `startShell` of `shell.cjs`. `launch.mjs` runs `run.mjs` of the build and stops it as at `SIGTERM` when it gets a message on the IPC channel or when the channel closes.

`startShell` does these things:

- It starts `run.mjs` with `--port 0` as a child process with `ELECTRON_RUN_AS_NODE`. It uses no utility process of Electron, because a utility process drops the permission flags.
- At the line `wishem: page at <url>`, it opens one window with the title `<name>`, with no menu bar and no Node.js in the page. The window opens no second window and does not leave the origin of the page.
- A close of the window sends `{ type: 'stop' }` to `run.mjs`. When `run.mjs` does not end in 7 seconds, the game window kills it.
- A second start brings the window of the first start to the front, and ends.
- When `run.mjs` ends before the page line, or gives no page line in 40 seconds, a message box shows `The game did not start.` and the last 20 lines of `run.mjs`. When `run.mjs` ends while the window shows, the box shows `The game stopped.`.
- It writes each output line of `run.mjs` to `game.log` in the logs folder of the application (`%APPDATA%\<name>\logs\game.log` on Windows). A start replaces the file. The page gets the path of the file in the query parameter `log`.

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
