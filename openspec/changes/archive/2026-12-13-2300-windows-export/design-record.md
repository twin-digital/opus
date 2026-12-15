# Design record

Text that no implementer needs. The decisions are in design.md.

## UI options

- **A (chosen):** the item `Export to Windows` in the menu `Project`, a mark beside the build mark, and a result line under the bar. It reuses each component of #1664, and the person finds the build and the export in one place.
- **B:** a button `Export` in the app bar. Rejected: the bar holds a button for one action of each kind only, and a second button makes the bar too wide for a narrow window.
- **C:** a dialog with a progress bar and the download. Rejected: an export of about 20 seconds (with the cache) needs no modal; a dialog blocks the stage, and the download size is not known for a progress bar of the build step.

## Other decisions

- **A separate part `export`, not a target of the part `build`.** A target in the part `build` changes the requirements of #1664 before its archive, and an export into `build/<project>` would race with a build. The temporary folder removes the shared folder.
- **`wishem export --build`, not a build in the command.** `wishem build` has many options; a second copy of them in `export` is a second contract to keep. The workbench does both in one action.
- **The SHA-256 in the source, not `SHASUMS256.txt` at run time.** A file of the same host does not protect against a changed host. The pin changes only with a code change.
- **yauzl and yazl, not the system `zip`.** AC7 asks for Linux, and a Linux machine can have no `zip`. The spike used the system tools only in CI.
- **No trim of the locales (12 MB).** Chromium uses its locale files for its own texts (for example a context menu). A smaller zip is not an outcome of the issue.

## Decomposition

The outline had 5 tasks. Tasks 1 to 3 (the command line) can merge alone, but they do not give AC1. A split repeats a final review (about 14 weighted units), a pull request, an archive, and CI. Kept as one change; the lead agent decides.
