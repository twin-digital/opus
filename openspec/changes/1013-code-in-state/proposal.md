---
issue: https://github.com/twin-digital/opus/issues/1013
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

An undo of a wish must also remove the scripts and the views that the wish changed (#870). Today a rewind of the workbench restores the model and leaves each code file as it is. This change puts the code in the state of the workbench construct, so one undo restores the model and the code, and the record holds each version of the code.

## What Changes

- **Code parts.** The workbench construct has the part `code` (the workbench) and, with a product, the part `product-code`. A part holds the text of each script, each view, each sidecar, and each text helper file. One input `<part>/set-files` changes one or more files as one change.
- **Two directions.** A code storage keeps the files and the part in agreement. A hand edit of a file is an input. A change of the part writes the files atomically. Before each write, the storage compares the disk with its last sync, so a hand edit that is newer than the change wins. A hand edit is always taken, also when the code has faults.
- **A rewind restores the code.** A rewind of the workbench restores the files. The product constructs and the page then load the code as after a hand edit. In the workbench construct, a rewind runs no handler of the undone code, also when a load of it is in progress. One exception: a load in progress that also holds a hand edit of a different file that the state did not have yet (less than about 50 ms old), or a folder with a file that is not state. The `reload` handlers of that load can run one time, and then the restored code loads.
- **A copy of each text that a write takes from the disk (R12).** A rewind restores the files also over a hand edit. Before a write or a removal, the storage puts the text of the disk into the hidden store `.wishem/blobs/` of the model folder, and the line of the terminal names the copy. A failed copy is a failed write. No undo reads the copy. A rewind removes no file that was on the disk and was not state at its position.
- **Security.** A link client cannot send `set-files`. A symbolic link and a file that is not text are not read and not written. A folder that is replaced during the run is not read and not written.
- **Replay.** A function gives a library of the scripts of each version of a record from the code of the record, so a different process can replay it.
- **One rule for code files.** The digests and the watch of the scripts folder use the rule of the part: a swap file, a backup file, and each other file that is not code changes no digest and gives no reload.
- **Limits of the result.** A file has at most 256 KiB, and a part has at most 4 MiB and 1000 files. The record ends with the process, as for the model; the copies in the hidden store stay, and nothing removes them. Two known risks: a hand edit in the time between the compare and the rename (median 0.1 ms, maximum 1.6 ms and 2.8 ms in two probes) is overwritten with no copy, and so is a write through a handle that an editor keeps open. An undo restores no file of a sub-folder. A product construct keeps its live state after a rewind of the workbench.
- **Not in this change.** The checks of code (#1014), the tools that write code and read it from the state (#1015), an editor for code in the workbench, and the generated types of the scripts (#733, #859).

## Capabilities

### New Capabilities

- `wishem/core/code`: The code part: its paths, its limits, and the input `set-files`.
- `wishem/host-nodejs/code-storage`: The code storage: the first read, hand edits, writes, the copy of each text that a write takes from the disk, conflicts, files that are not state, and the stop.
- `wishem/workbench/code-state`: The code of the workbench and of the product in the state, and a rewind that restores it.

### Modified Capabilities

- `wishem/hub/link`: A server can name input types that the link refuses.
- `wishem/host-nodejs/server`: `startConstruct` can keep code, and its link refuses the inputs that change code.
- `wishem/scripts/script-contract`: A helper file is a code file. The digests of texts equal the digests of a folder.
- `wishem/update/update-subsystem`: The scripts port follows the code of the state after a rewind. A library can hold chosen versions.
- `wishem/workbench/workbench-scripts`: A rewind across a reload restores the code of the workbench scripts.
- `wishem/architecture/diagrams`: The code storage, the views folders, and the new relationships of the workbench process.

## Impact

- Packages: `core`, `scripts`, `hub`, `host-nodejs`, `update`, `construct-manager`, `workbench-app`. `wishem start` and `wishem build` keep no code part.
- No new package, port, process, or run-time dependency. The link protocol keeps its version: the refusal is a result with the reason `not-permitted`.
- The record of the workbench gets one more input for a hand edit of code, so the sequence numbers of some tests of `workbench-app` change.
- `nodejs/wishem/.gitignore` (new) ignores the hidden stores of the two model folders of this repository.
- Documents: `docs/concepts.md`, `docs/glossary.md`, `docs/designer-guide.md`, `docs/architecture/`, the READMEs of the packages, and `nodejs/wishem/CLAUDE.md`.
