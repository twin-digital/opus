---
issue: https://github.com/twin-digital/opus/issues/2300
milestone: https://github.com/twin-digital/opus/milestone/59
---

# Proposal

## Why

A person can give a game to a player only as a product build, and the player must install Node.js and run `node run.mjs`. The owner wants "export my game to exe" as a Wishem feature. The spike #2299 showed that the unchanged output of `wishem build` runs in the official Electron release on Windows, and that a Linux machine can make the Windows folder.

## What Changes

- The new private package `windows-export` makes a Windows export: one zip file that holds the folder `<name>/` with `<name>.exe` (the official Electron release for Windows x64, renamed, with the name of the game in its version text) and `resources/app/` (the game window files and the unchanged product build).
- The export gets the pinned Electron release over HTTPS, checks its SHA-256 against the value in the source, and keeps it in a cache of the user. It runs no Windows tool and no system `zip` command, so it works on Linux.
- The game window (the Electron main process of the export) starts `run.mjs` with `--port 0`, opens one window with the name of the game at the page line, and stops `run.mjs` when the window closes. A second start brings the first window to the front. A failed start shows the lines in a message box, and the window writes the lines of `run.mjs` to a log file.
- The product page names the log file in its fault text when the page runs in the game window.
- The command `wishem export --build <folder> --out <file.zip> [--replace]` makes the export of a product build.
- The workbench of a project gets the part `export` and an export runner. The menu `Project` gets `Export to Windows`. The runner builds the product in a temporary folder and writes `build/<project>-windows.zip`. While an export runs, the app bar shows `Exporting` with the step, and a second export is refused. At the end, the app bar shows the file and a `Download` link, or the lines of the failure.
- The designer guide tells how to export, and that Windows can show a warning for an application with no signature.
- The architecture document shows the Electron releases, the Electron release cache, and the game window process.

### Decisions of the planner

- #1664 comes first: the export uses its menu `Project`, its `MenuButton`, its runner form, and `buildProductInChild`. The apply starts after #1664 merges.
- The part `export` is separate from the part `build`. The export builds in a temporary folder, so a build and an export can run at the same time with no shared folder.
- The command takes a product build (`--build`), so the person runs `wishem build` first. The workbench does the build and the export in one action.
- Electron 45.7.0 (Node.js 24.23.0), the stable release that the spike tested. Electron 46 (Node.js 26) is beta.
- The game name is the `name` of `product.json` (the project folder name in the workbench). A name that Windows cannot use as a file name stops the export.
- The `.exe` keeps the Electron icon. The game has no icon in its model.

### Decomposition

The outline has 5 tasks. Tasks 1 to 3 (the command line) can merge alone, but the goal of the issue is the export from the workbench (AC1). Kept as one change by rule 3 of "The size of a plan": a separate change repeats a final review, a pull request, an archive, and CI. The lead agent decides.

## Capabilities

### New Capabilities

- `wishem/distribution/windows-export`: the zip of a Windows export, the Electron release and its check and cache, the name checks, and the command `wishem export`.
- `wishem/distribution/game-window`: the behavior of the exported game on the computer of the player: the window, one instance, the stop of all processes, and a failed start.
- `wishem/workbench/export-control`: the part `export`, the export runner, and the download route of the workbench.

### Modified Capabilities

- `wishem/distribution/product-page`: the fault text in the game window.
- `wishem/design-system/component-catalog`: the export item, the export state, and the result in the app bar, and their specimens.
- `wishem/architecture/diagrams`: the Electron releases, the Electron release cache, and the game window process.

## Impact

- `@thrashplay/wishem-windows-export` (new, private): `exportWindows`, `ExportError`, the subpath `part`, the subpath `testing` (a fake release), and the files `shell/main.cjs`, `shell/shell.cjs`, `shell/launch.mjs`. New dependencies `yauzl`, `yazl`, `resedit`.
- `@thrashplay/wishem-product-build` (private): the fault text of the product page with `log`.
- `@thrashplay/wishem-command` (private): the subcommand `export`.
- `@thrashplay/wishem-workbench-app` (private): the export runner, the download route, the app bar, the style guide, and the tests.
- `@thrashplay/wishem-workbench-archive` (private): the archive holds `windows-export` with `shell/`.
- Network: the first export downloads 158 514 720 bytes (about 159 MB) from GitHub releases. Each zip is about 162 MB.
- The test guide has steps on Windows that only a person can do (AC2, AC4, AC5 on Windows, AC9).
