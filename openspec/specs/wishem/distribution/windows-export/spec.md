# wishem/distribution/windows-export Specification

## Purpose

Makes a Windows application from a product build: one zip file that a player extracts and starts with no other installation. The export runs on Linux and needs no Windows tool.

## Requirements

### Requirement: The zip of a Windows export

A Windows export SHALL be one zip file that holds one top folder `<name>/`. The folder SHALL hold the files of the pinned Electron release for Windows x64, with `electron.exe` renamed to `<name>.exe` and with no `resources/default_app.asar`, and the folder `resources/app/` with `package.json`, the game window files, and the product build in `resources/app/build/`, unchanged.

#### Scenario: The files of the zip

- **WHEN** a person exports the build of the game `my-game`
- **THEN** the zip holds `my-game/my-game.exe`, `my-game/LICENSE`, `my-game/LICENSES.chromium.html`, `my-game/resources/app/package.json`, and `my-game/resources/app/build/run.mjs`, and no `my-game/electron.exe` and no `my-game/resources/default_app.asar`

#### Scenario: The build is unchanged

- **WHEN** a person compares each file of `my-game/resources/app/build/` in the zip with the file of the same path in the product build
- **THEN** the bytes are the same, and the zip holds no other file in that folder

### Requirement: The name of the game on the exe

The export SHALL take the name of the game from `name` of `product.json` of the build. The version text of `<name>.exe` SHALL have the name in `ProductName`, `FileDescription`, `InternalName`, and `CompanyName`, `<name>.exe` in `OriginalFilename`, and `1.0.0.0` as the file version and the product version.

#### Scenario: The version text

- **WHEN** a person reads the version text of `my-game.exe` in the zip
- **THEN** `ProductName`, `FileDescription`, `InternalName`, and `CompanyName` are `my-game`, `OriginalFilename` is `my-game.exe`, and the file version is `1.0.0.0`

### Requirement: A name that Windows cannot use stops the export

The export SHALL stop with the reason `name`, and write no file, when the name is empty, has more than 100 characters, holds a character of `<>:"/\|?*` or a control character, ends with a dot or a space, or is a reserved device name of Windows (`CON`, `PRN`, `AUX`, `NUL`, `COM1` to `COM9`, `LPT1` to `LPT9`, in any case, with or without an extension).

#### Scenario: A colon in the name

- **WHEN** the build has the name `act:one`
- **THEN** the export fails with the line `wishem: the name "act:one" cannot be a Windows file name: it holds ":"`, and no zip exists

#### Scenario: A reserved name

- **WHEN** the build has the name `con`
- **THEN** the export fails with the reason `name`, and no zip exists

### Requirement: Only a product build with a page can be exported

The export SHALL stop with the reason `build`, and write no file, when the folder has no `product.json`, `run.mjs`, or `construct.mjs`, or when `page` of `product.json` is not `true`.

#### Scenario: A folder that is not a build

- **WHEN** a person exports a folder with no `product.json`
- **THEN** the export fails with the line `wishem: <folder> is not a product build`

#### Scenario: A build with no page

- **WHEN** a person exports a build that has only Godot views
- **THEN** the export fails with the line `wishem: the build has no page; a Windows export needs a build with --product-views`

### Requirement: The Electron release is checked and kept in a cache

The export SHALL use only the pinned Electron release. It SHALL take the file from the cache when the file exists and its SHA-256 is the pinned value. Else it SHALL download the file over HTTPS into the cache, and it SHALL check the SHA-256 before it uses the file. A file with a different SHA-256 SHALL never be used, and SHALL not stay in the cache.

#### Scenario: The first export

- **WHEN** the cache has no release and the download gives the correct bytes
- **THEN** the cache holds `electron-v45.7.0-win32-x64.zip`, and the export uses it

#### Scenario: The next export

- **WHEN** the cache holds the release with the pinned SHA-256
- **THEN** the export makes no download

#### Scenario: Wrong bytes

- **WHEN** the download gives bytes with a different SHA-256
- **THEN** the export fails with the reason `download` and a line that names the expected and the actual SHA-256, writes no zip, and the cache holds no file of the release

#### Scenario: No network

- **WHEN** the download fails or gets no data for 60 seconds
- **THEN** the export fails with the reason `download` and the line `wishem: the download of Electron 45.7.0 failed: <message>`, and writes no zip

### Requirement: The folder of the cache

The cache SHALL be the folder that `WISHEM_ELECTRON_CACHE` names (an absolute path). With no value, it SHALL be `%LOCALAPPDATA%\wishem\electron` on Windows, else `$XDG_CACHE_HOME/wishem/electron` or `~/.cache/wishem/electron`.

#### Scenario: The variable names the folder

- **WHEN** `WISHEM_ELECTRON_CACHE` is `/tmp/cache-a`
- **THEN** the release is in `/tmp/cache-a/electron-v45.7.0-win32-x64.zip`

#### Scenario: A relative value

- **WHEN** `WISHEM_ELECTRON_CACHE` is `cache`
- **THEN** the export fails with the reason `download` and the line `wishem: WISHEM_ELECTRON_CACHE must be an absolute path`

### Requirement: The export writes the zip in one step

The export SHALL write the zip to `<out>.partial` and rename it to `<out>` at the end. A failure SHALL remove `<out>.partial` and SHALL not change `<out>`. Without `replace`, an existing `<out>` SHALL stop the export with the reason `out`. A path `<out>` that does not end with `.zip` SHALL stop the export with the reason `out`.

#### Scenario: An existing zip

- **WHEN** `build/my-game-windows.zip` exists and the person exports with no replace
- **THEN** the export fails with the line `wishem: build/my-game-windows.zip exists; use --replace`, and the file does not change

#### Scenario: A failure during the zip

- **WHEN** the write of the zip fails after the first entry
- **THEN** no `<out>.partial` stays, and `<out>` is as before

### Requirement: The zip holds no secret and no workbench file

The zip SHALL hold only the files of the Electron release, the files of `resources/app/` that the export writes, and the files of the product build. The export SHALL read no secret store.

#### Scenario: A secret in the store

- **WHEN** the secret store of the person holds a value and the person exports a build of a product whose script declares that secret
- **THEN** no entry of the zip holds the value

#### Scenario: No file of the project

- **WHEN** a person lists the entries of the zip of a build of a project
- **THEN** no entry has `.wishem/`, `workbench/`, `node_modules/`, or `secrets.json` in its path

### Requirement: The command wishem export

`wishem export --build <folder> --out <file.zip> [--replace]` SHALL make the export of the product build in `<folder>`. It SHALL print `wishem: Windows export at <out>` and end with exit code 0. A failure SHALL print each line of the failure and end with exit code 1. A wrong option SHALL print the usage and end with exit code 2.

#### Scenario: An export from the terminal

- **WHEN** a person runs `wishem export --build build/my-game --out build/my-game-windows.zip`
- **THEN** the command prints `wishem: Windows export at build/my-game-windows.zip` and ends with exit code 0

#### Scenario: A missing option

- **WHEN** a person runs `wishem export --build build/my-game`
- **THEN** the command prints `wishem: an export needs --build and --out` and the usage, and ends with exit code 2

### Requirement: The export works on Linux

The export SHALL run no Windows program and no system `zip` or `unzip` program.

#### Scenario: A Linux machine with no zip program

- **WHEN** a person exports on Linux with a `PATH` that holds no `zip` and no `unzip`
- **THEN** the export writes the zip
