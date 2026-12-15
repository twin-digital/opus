# @thrashplay/wishem-command

The `wishem` command of Wishem. It starts a construct for a model folder with `startConstruct` of [`@thrashplay/wishem-host-nodejs`](../host-nodejs/README.md). The package is private and has no public API of code. Its `exports` are `./package.json` and `./*`, the entries that `pnpm sync` writes.

## The command

```
wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]
```

The command reads the model folder, starts one construct, and prints the address of the link. It runs until it gets an interrupt signal (Ctrl+C). Then it stops the construct and the server and stops with exit code 0.

- The default port is 4747. Use `--port` to select a different port.
- Use `--product` to mount the model of a product folder as the store `product`. See [The product folder](../host-nodejs/README.md#the-product-folder).
- Use `--product-scripts` to name the folder of the product scripts. It needs `--product`. See [The product scripts](#the-product-scripts).
- The server listens only on `127.0.0.1`.
- The server of the link also serves the bytes of a hash at `GET /bytes/<hash>` on the same port, for the stores `store` and `product`. A product construct of `--product` serves the bytes of the product at `/bytes/<hash>` on its own port. See [The bytes](../hub/LINK.md#the-bytes).
- If you give no folder, the command prints how to use it and stops with a non-zero exit code.

```
wishem: model /path/to/model
wishem: 1 component type, 1 entity
wishem: link at ws://127.0.0.1:4747/link
```

With `--product`, the command prints the absolute path of the product folder after the line of the model folder, and the counts of the product model after the counts of the model:

```
wishem: model /path/to/model
wishem: product /path/to/product
wishem: 1 component type, 1 entity
wishem: product: 4 component types, 1 entity
wishem: link at ws://127.0.0.1:4747/link
```

When a model has one asset or more, its count line ends with the number of the assets, for example `wishem: product: 4 component types, 1 entity, 1 asset`. A model with no asset gives the line with no asset count.

A `component` value that names no component, or a component that does not meet the requirement of the field, gives one warning line, for example `wishem: warning in state.json:<line>:<column>: Entity e_... has the field "target" of "Generator", which refers to the component "c_...", and no component has that ID`. With `--product`, a `component` value of the workbench that names a component of the product gives no warning when the component meets the requirement. A value of the product that names a component of the workbench gives a warning that names the product file.

## The folders of a model folder

A model folder can hold these folders and files for its bytes:

- `assets/` holds one asset file for each `bytes` value of an asset, with a name that a person can read, for example `assets/image-5f0e1d2c.png`. A person can edit an asset file. The command sends the new bytes as a new version. The command also sends the new bytes of a file that a person saved while the command did not run.
- `asset-files.json` ties each asset file to the asset, the component, and the field of its values. Git holds it.
- `bytes/` holds one byte file, `<hash><extension>`, for each item image and for each `bytes` value of an entity, and the file `.gitattributes` with the line `* -text`. The command writes and removes the byte files. Git holds them. Commit `bytes/` after one start of a project that has no `bytes/`.
- `.wishem/blobs/<hash>` is a cache. It holds the bytes of each hash, also of earlier versions. `.wishem/replaced/` is no cache: it holds the files that a rewind of the workbench replaced. A person who removes `.wishem/` removes these files. The `.gitignore` of a project of `wishem new` has the line `.wishem/`.

A start with a hash of a `bytes` value that has no bytes in `assets/`, in `bytes/`, and in `.wishem/blobs/` fails. The command prints the problem and stops with exit code 1. An item image with no bytes gives a warning, and the command starts.

```
wishem: problem in /path/to/product/state.json: Asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the value "sha256-e10544b4…" in the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a for the field "bytes" of "Image", and no asset file, no byte file, and no file of the hidden store holds bytes with that hash
```

A clone of a project from git has `bytes/` and no `.wishem/`. The command reads the byte files, writes them to `.wishem/blobs/`, and starts with no warning:

```
wishem: model /path/to/clone/model
wishem: 4 component types, 4 entities, 2 assets
wishem: link at ws://127.0.0.1:4747/link
```

A byte file with bytes that do not agree with its name gives one warning line. The command ignores the file, reads `.wishem/blobs/`, and writes the byte file again:

```
wishem: model /path/to/model
wishem: warning in bytes/sha256-f76ca92dfb683026e4f4c55c05368debc9ebb5bf8e87ccaa5ec9f47143b50ac8.png: the bytes do not agree with the hash, so they are ignored
wishem: 4 component types, 4 entities, 2 assets
wishem: link at ws://127.0.0.1:4747/link
```

When an asset file does not exist and `.wishem/blobs/` holds its bytes, the command prints one line and writes the file again. When an asset file changed while the command did not run, the command prints one line and sends the new bytes.

## The command `build`

```
wishem build --product <folder> --out <folder> [--product-scripts <folder>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>] [--replace]
```

The command makes a product build of the model folder `--product`: the folder `--out` and the archive `<out>.tar.gz`. The code is in [`@thrashplay/wishem-product-build`](../product-build/README.md). The command needs `--product-views` or `--godot-views`.

- `--product-scripts` is the folder of the product scripts. The command resolves it from the folder of the command process, and the builder checks it with `checkProductScripts` and puts the scripts into `construct.mjs`.
- `--product-views` is a folder of React views with sidecars. `--godot-views` is a folder of Godot views. The second option needs Docker.
- `--name` is the name of the product. The default is the base name of `--out`.
- `--step-ms` is the step of the clock in milliseconds. The default is 50.
- `--replace` replaces an earlier build. The command writes the new build to `<out>.building`. When all steps pass, it moves the earlier build to `<out>.earlier`, moves the new build to `--out`, and removes the earlier build. A build that fails keeps the earlier build in place, unchanged. When a rename fails, the command moves the earlier build back and prints `wishem: the earlier build is in place`; when it cannot, it prints `wishem: the earlier build is at <path>`. It replaces `--out` only when the folder is empty or holds `product.json` and `run.mjs`. It follows no link. The next build removes `<out>.building` that a crash left. When a crash left an earlier build at `<out>.earlier`, the next build moves it back to `--out` first. The build removes `<out>.building` and `<out>.earlier` only when it made them. For another path at those names, it prints `wishem: <path> exists, so the build cannot use it. Select another --out.` and ends with exit code 1.

```
wishem: product /path/to/model
wishem: product scripts /path/to/scripts
wishem: views /path/to/views/react
wishem: 4 component types, 1 entity
wishem: build at /tmp/w/sample-product
wishem: archive at /tmp/w/sample-product.tar.gz
```

| Case                                         | Line                                                                                         | Exit code |
| -------------------------------------------- | -------------------------------------------------------------------------------------------- | --------- |
| No `--product-views` and no `--godot-views`  | `wishem: a build needs --product-views or --godot-views` and usage                           | 2         |
| A subcommand that is not known               | The usage lines                                                                              | 2         |
| `--out` or `<out>.tar.gz` exists             | `wishem: <path> exists. Add --replace to replace an earlier build, or select another --out.` | 1         |
| `--replace` and `--out` is not a build       | `wishem: <out> is not a Wishem build, so --replace does not remove it`                       | 1         |
| `--out` is a link                            | `wishem: <out> is a link. Select a folder for --out.`                                        | 1         |
| `--replace` and `<out>.tar.gz` is a folder   | `wishem: <out>.tar.gz is not an archive, so --replace does not remove it`                    | 1         |
| `--replace` and an input is in `--out`       | `wishem: <input> is in <out>, so --replace does not remove it`                               | 1         |
| `--out` is in an input folder                | `wishem: <out> is in <input>, so a build cannot write it. Select another --out.`             | 1         |
| `--replace` and a rename fails               | `wishem: the build did not replace <out>: <reason>` and the state of the earlier build       | 1         |
| A model, product scripts, or views that fail | The lines of the problems, and no file                                                       | 1         |
| A module of the workbench in a bundle        | `wishem: the build holds <module>, which is not part of a product`                           | 1         |

## The command `export`

```
wishem export --build <folder> --out <file.zip> [--replace]
```

The command makes a Windows application from the product build in `--build`: the zip `--out`. The code is in [`@thrashplay/wishem-windows-export`](../windows-export/README.md). The command runs on Linux and needs no `zip` or `unzip` program.

- `--build` is a product build with a page, so a build with `--product-views`.
- `--out` ends with `.zip`. A failed export does not change an existing file.
- `--replace` replaces an existing `--out`.

The command takes the name of the game from `product.json` of the build. It takes the Electron release from a cache of the user, and downloads it when the cache does not have it (see [The Electron release](../windows-export/README.md#the-electron-release)).

```
wishem: getting Electron 45.7.0
wishem: writing the zip
wishem: Windows export at build/my-game-windows.zip
```

| Case                                              | Line                                                                        | Exit code |
| ------------------------------------------------- | --------------------------------------------------------------------------- | --------- |
| No `--build` or no `--out`                        | `wishem: an export needs --build and --out` and usage                       | 2         |
| An option of a different subcommand               | `wishem: --<option> is not an option of wishem export` and usage            | 2         |
| A failure of the export                           | The lines of the failure ([Failures](../windows-export/README.md#failures)) | 1         |
| A failure with no lines, for example a read fault | `wishem: <message>`                                                         | 1         |

The environment variable `WISHEM_TEST_ELECTRON_RELEASE` is for tests only.

## The command `test`

```
wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]
```

The command runs each kept play-test of the tests folder, one after the other, in the order of the names. A kept play-test is a file `<name>.playtest.json`. See [The form and the check of a kept play-test](../construct-manager/README.md#the-form-and-the-check-of-a-kept-play-test).

- `--product` is the product model folder. It is required.
- `--tests` is the tests folder. The default is the folder `tests` next to the product model folder.
- `--product-scripts` is the folder of the product scripts. Each run loads these scripts.
- Each run uses a new product construct process with no clock, and runs no task. Two runs of the same file give the same result, also when a script uses `random()`.
- The command changes no file, starts no browser, and serves no port. It runs when no workbench runs.

The command prints one `pass` line for each play-test that passes, and one `FAIL` line for each failure of a play-test that fails. A failure line starts with `FAIL`, and names the step, the component, the field, the expected value, and the value of the run. A fault of a script gives its message. A refused step gives the problem of the hub. A file that is not correct gives its file name and its problem, and the other play-tests run.

```
wishem: 2 kept play-tests in /home/ana/my-game/tests
pass count-adds-three
FAIL hero-defeats-slime: step 3: Body (c_5d1e...) field defeated (fld_77a0...): expected true, got false
wishem: 1 passed, 1 failed
```

With no file `*.playtest.json`, the command prints `wishem: no kept play-test in <folder>` and ends with exit code 0.

| Exit code | Meaning                                                                        |
| --------- | ------------------------------------------------------------------------------ |
| 0         | Each play-test passes, or there is no play-test.                               |
| 1         | A play-test fails, a file is not correct, or the product model is not correct. |
| 2         | The usage is not correct, or the product model folder does not exist.          |
| 130       | The command got an interrupt signal (Ctrl+C). It stops each construct process. |

The environment variable `WISHEM_TEST_PROCESS_LINES=1` is for tests only. It prints `wishem: test: construct process <pid>` for each construct process and `wishem: test: output: <line>` for each output line of a construct process.

## Product constructs

With `--product`, the construct of the command holds the construct list as the part `constructs`. The command attaches the construct manager of [`@thrashplay/wishem-construct-manager`](../construct-manager/README.md#the-form-and-the-check-of-a-kept-play-test) to its hub with `childProcessLauncher`. `productScripts` is the absolute path of `--product-scripts`, and it is absent when the option is not given. Each product construct runs in a product construct process, a child process of the command. With no `--product`, the command has no part `constructs` and no construct manager.

A client of the link of the command sends these inputs: `constructs/start`, `constructs/stop`, `constructs/send`, and `constructs/rewind`. With `--product-scripts`, each product construct runs the scripts of the folder. With no `--product-scripts`, a product construct runs no script.

The command prints each line of the construct manager:

```
wishem: construct play runs in the process 48213
wishem: construct play runs, link at ws://127.0.0.1:41377/link
wishem: construct play stopped
```

The command passes no link. The entry of the construct in the part `constructs` and the terminal line give the address of the product construct. A client connects to this address directly.

The command stops each product construct before it stops the construct. This happens after an interrupt signal (Ctrl+C), after `SIGTERM`, and after an error of the file watcher. If a stop signal comes before the start ends, the command attaches no construct manager. If `SIGKILL` ends the command, each product construct process ends by itself, because its channel to the command closes.

## The secrets of a product task

A task of a product script that declares a secret gets its value from the secret store of the user who runs `wishem start`. The command gives `userSecretReader()` of [`@thrashplay/wishem-host-nodejs`](../host-nodejs/README.md#the-secret-store) to the launcher of the product constructs. The reader finds the file at the first such task: `WISHEM_SECRETS_FILE`, or the default file of the user. Only the task process gets a value.

- The command prints no line about the store.
- A secret that the store does not hold fails the task with `The secret "<name>" is not in the secret store.`
- A relative `WISHEM_SECRETS_FILE` or a file that is not correct fails the task with the text of the error. The start does not change.

The setup file `src/test-setup/secrets-file.ts` sets `WISHEM_SECRETS_FILE` to a temporary file for each test file, so no test reads the store of the user.

## The product scripts

`--product-scripts <folder>` names the folder of the scripts of the product. Each product construct process loads the scripts at its start, watches the folder, and loads the scripts again when a file changes. The command process does not load them. The command resolves a relative path from the folder of the command process, as it does for `<folder>` and `--product`.

The command prints `wishem: product scripts <absolute path>` after the line of the product folder. Before the start, it checks the folder with `checkProductScripts` in a child process, and prints each line that the child writes after `wishem: check: `. The check fails when the child does not start to load the scripts in 20 seconds, or gives no answer in 5 seconds after it starts to load them. A new version of a script runs in a running product construct after its reload, and in a new product construct from its start.

```
wishem start ./model --product ./product --product-scripts ./scripts
```

When a file of a script changes while a product construct runs, the command prints one line for the reload. The product construct keeps its process and its state. The line has the form `wishem: construct play: the scripts are loaded again (version 2): Count`. When the new code cannot be loaded, the product construct runs the earlier code, and the line has the form `wishem: construct play: the scripts cannot be loaded again: <reason>`.

If the scripts cannot be used, the command prints the reason, starts no server, and stops:

| Case                                    | Line                                                                                       | Exit code |
| --------------------------------------- | ------------------------------------------------------------------------------------------ | --------- |
| `--product-scripts` with no `--product` | `wishem: --product-scripts needs --product` and the usage line                             | 2         |
| An empty value                          | The usage line                                                                             | 2         |
| A folder that does not exist            | `wishem: the product scripts folder <path> does not exist`                                 | 1         |
| Scripts that are not correct            | `wishem: the product scripts are not correct: <reason>`                                    | 1         |
| A script that does not end in 5 seconds | `wishem: the product scripts <path> cannot be loaded: The check did not end in 5 seconds.` | 1         |
