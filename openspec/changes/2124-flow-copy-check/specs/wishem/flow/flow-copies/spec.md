# Spec Delta

## Purpose

Keeps the lead on the current flow scripts: a check finds a copy of the flow scripts that differs from `origin/main`, the merge scripts refuse to run from such a copy, and the lead sees the one folder of the scripts and the other copies.

## ADDED Requirements

### Requirement: The check of a copy of the flow scripts

The copy check SHALL compare each file of the folder `nodejs/wishem/docs/flow-scripts/` of `origin/main` (with its subfolders) with the file of the same relative path in a folder. The copy is `current` when each file exists and has the same content. It is `old` when a file is missing or has other content. It is `unknown` when the repository or `origin/main` cannot be read. A file that only the copy has does not count.

#### Scenario: A copy that is the same as origin/main

- **WHEN** each file of the folder of `origin/main` is in the copy with the same bytes, and the copy has one more file
- **THEN** the state is `current`

#### Scenario: A copy with a changed file and a missing file

- **WHEN** the copy has `land.mjs` with other bytes and has no `copy-check.mjs`
- **THEN** the state is `old`, and the result names `land.mjs` as changed and `copy-check.mjs` as missing

#### Scenario: No origin/main

- **WHEN** the working directory is not in a Git repository, or the repository has no `origin/main`
- **THEN** the state is `unknown`, with the error

### Requirement: The command of the copy check

`copy-check.mjs [<folder>]` SHALL check the folder (default: its own folder) from the repository of the working directory and print one line. The exit code is 0 for `current`, 1 for `old`, and 2 for `unknown`.

#### Scenario: An old copy

- **WHEN** a person runs `node <old copy>/copy-check.mjs`
- **THEN** it prints `copy-check: OLD <folder>: ...` with at most 3 file names and exits 1

### Requirement: land.mjs refuses an old copy

After the check of its arguments and before each other step, `land.mjs` SHALL check its own folder. When the state is `old` or `unknown`, it SHALL print one line `LAND <pr> NOT run: <reason>` and exit 1. It merges nothing, runs no step after the merge, makes no GitHub call, and writes no work event and no land log.

#### Scenario: land.mjs from an old copy

- **WHEN** the lead runs `land.mjs 2200 --issue 2124` from a copy with one file that differs from `origin/main`
- **THEN** the line is `LAND 2200 NOT run: old copy of the flow scripts at <folder>: ...`, the exit code is 1, and no merge starts

#### Scenario: land.mjs from the current copy

- **WHEN** the check gives `current`
- **THEN** `land.mjs` runs its steps as before

### Requirement: after-merge.mjs refuses an old copy

After the check of its arguments and before each other step, `after-merge.mjs` SHALL check its own folder. When the state is `old` or `unknown`, it SHALL print one line `after-merge: NOT run: <reason>` and exit 1, with no GitHub call, no sheet change, no worktree change, and no break-test step.

#### Scenario: after-merge.mjs from an old copy

- **WHEN** a person runs `after-merge.mjs 2200 --issue 2124` from an old copy
- **THEN** the line starts with `after-merge: NOT run: old copy of the flow scripts`, and the exit code is 1

### Requirement: The list of the copies in the state folder

`flow-copies.mjs` SHALL find each folder in the state folder, to a depth of 7, that holds `land.mjs` or `after-merge.mjs`. It does not follow a symbolic link and skips `node_modules` and `.git`. It SHALL print one line for each copy, with its role, its state, the date of its `land.mjs` or `after-merge.mjs`, and its path, and then one summary line. It exits 0.

#### Scenario: Three kinds of copy

- **WHEN** the state folder has `flow-main` (a link to `flow-main-B`), the folders `flow-main-A` and `flow-main-B`, and `main/tree/x/flow-scripts.old/land.mjs`
- **THEN** the list shows `flow-main-B` with the role `flow-main`, `flow-main-A` with the role `kept`, and the third copy with the role `other`

#### Scenario: The summary line

- **WHEN** the list has the current `flow-main`, one `kept` copy, and two `other` copies, one of them old
- **THEN** the last line is `flow-copies: 4 copies: flow-main current; 1 kept; 2 other (1 old)`

### Requirement: The line of the flow scripts in the resume block

The resume block of the lead SHALL have one line that starts with `FLOW SCRIPTS:`. It names the real path of the folder of the flow scripts of `<state>/flow-main` as the one folder to run each flow script from, the state of that folder, and the count of the copies with the role `other`, with the command that lists them. When the line cannot be made, the block has one line with the cause, and the rest of the block does not change.

#### Scenario: An old flow-main

- **WHEN** the flow-main copy differs from `origin/main`
- **THEN** the line holds `flow-main OLD: refresh it (starting-the-lead.md)`

#### Scenario: No flow-main

- **WHEN** the state folder has no `flow-main`
- **THEN** the block has the line `(flow scripts: not read: ...)`, and the other lines of the block are there
