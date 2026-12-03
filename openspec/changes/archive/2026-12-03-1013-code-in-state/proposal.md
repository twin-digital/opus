---
issue: https://github.com/twin-digital/opus/issues/1013
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

An undo of a wish must also remove the scripts and the views that the wish changed (#870). Today a rewind of the workbench restores the model and leaves each code file as it is. This change puts the code in the state of the workbench construct, so one undo restores the model and the code, and the record holds each version of the code.

## What Changes

- **Code parts.** The workbench construct has the part `code` (the workbench) and, with a product, the part `product-code`. A part holds the text of each script, each view, each sidecar, and each text helper file. One input `<part>/set-files` changes one or more files as one change.
- **Two directions.** A code storage keeps the files and the part in agreement. A hand edit of a file is an input. A change of the part writes the files. A write moves the old file aside, compares what it moved, and places the new file only when the path has no file. So a hand edit that is newer than the change wins, also in the middle of the write. A start repairs a write that a crash cut. A hand edit is always taken, also when the code has faults.
- **A rewind restores the code.** A rewind of the workbench restores the files. The product constructs and the page then load the code as after a hand edit. In the workbench construct, a rewind runs no handler of the undone code, also when a load of it is in progress. One exception: a load in progress that also holds a hand edit of a different file that the state did not have yet (less than about 50 ms old), or a folder with a file that is not state. The `reload` handlers of that load can run one time, and then the restored code loads.
- **Each replaced file stays on the disk (R12).** A rewind restores all code files, also over a hand edit. A write or a removal moves the file before it to `.wishem/replaced/<time>/<path of the file>` of the model folder, and the line of the terminal names it. After a rewind, one line names the hand edits that it replaced, the folder, and the position that gives them again. No undo reads a replaced file, and Wishem removes none. A rewind removes no file that was on the disk and was not state at its position. A replaced file is never overwritten, and the workbench archive and `wishem new` copy none. The undo control of #877 can ask before an undo takes a hand edit.
- **The installed workbench is not written.** `wishem workbench` uses the views of the installed workbench, and writes nothing there. The state holds these views and follows the disk: a hand edit of one is an input, and a rewind does not restore it. One line says it.
- **Security.** A link client cannot send `set-files`. A symbolic link and a file that is not text are not read and not written. A folder that is replaced during the run is not read and not written.
- **Replay.** A function gives a library of the scripts of each version of a record from the code of the record, so a different process can replay it.
- **One rule for code files.** The digests and the watch of the scripts folder use the rule of the part: a swap file, a backup file, and each other file that is not code changes no digest and gives no reload.
- **Limits of the result.** A file has at most 256 KiB, and a part has at most 4 MiB and 1000 files. The record ends with the process, as for the model; the replaced files stay, and their folder grows until a person removes them. A path has no file for a moment of a write (median 0.06 ms, at most 5 ms in probes): a program that saves or removes the file in that moment can get an error. A text that a program writes through a handle that it keeps open goes into the replaced file. A folder with no hard links loses the proof: a save in the moment of a write can be lost, and one line says so before the first write. With a model folder on a different file system, a text that a program writes through a handle after the copy of a moved file is lost. The results are proved on Linux. macOS, Windows, network folders, and a loss of power are not proved. An undo restores no file of a sub-folder. A product construct keeps its live state after a rewind of the workbench.
- **Not in this change.** The checks of code (#1014), the tools that write code and read it from the state (#1015), an editor for code in the workbench, and the generated types of the scripts (#733, #859).

## Capabilities

### New Capabilities

- `wishem/core/code`: The code part: its paths, its limits, and the input `set-files`.
- `wishem/host-nodejs/code-storage`: The code storage: the first read, hand edits, writes, the replaced files, conflicts, the repair after a crash, files that are not state, and the stop.
- `wishem/workbench/code-state`: The code of the workbench and of the product in the state, and a rewind that restores it.

### Modified Capabilities

- `wishem/hub/link`: A server can name input types that the link refuses.
- `wishem/host-nodejs/server`: `startConstruct` can keep code, and its link refuses the inputs that change code.
- `wishem/scripts/script-contract`: A helper file is a code file. The digests of texts equal the digests of a folder.
- `wishem/update/update-subsystem`: The scripts port follows the code of the state after a rewind. A library can hold chosen versions.
- `wishem/workbench/workbench-scripts`: A rewind across a reload restores the code of the workbench scripts.
- `wishem/host-nodejs/model-folder`: The folder `.wishem` of a model folder also holds the replaced files.
- `wishem/distribution/project`: The code storage writes nothing in the installed workbench.
- `wishem/architecture/diagrams`: The code storage, the views folders, the replaced files, and the new relationships of the workbench process.

## Impact

- Packages: `core`, `scripts`, `hub`, `host-nodejs`, `update`, `construct-manager`, `workbench-app`, `workbench-archive`. `wishem start` and `wishem build` keep no code part.
- No new package, port, process, or run-time dependency. The link protocol keeps its version: the refusal is a result with the reason `not-permitted`.
- The record of the workbench gets one more input for a hand edit of code, so the sequence numbers of some tests of `workbench-app` change.
- `nodejs/wishem/.gitignore` (new) and two ESLint ignores exclude `.wishem/` of the two model folders of this repository.
- Documents: `docs/concepts.md`, `docs/glossary.md`, `docs/designer-guide.md`, `docs/architecture/`, the READMEs of the packages, and `nodejs/wishem/CLAUDE.md`.
