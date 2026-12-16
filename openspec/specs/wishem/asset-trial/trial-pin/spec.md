# wishem/asset-trial/trial-pin Specification

## Purpose

A trial pin fixes one trial to one commit: a built archive, an install, an annotated tag, and a record that the check command can verify later.

## Requirements

### Requirement: Pin a trial to one commit

The command `trial-pin pin <trial> --out <folder> [--commit <ref>]` SHALL build the workbench archive from one commit, install it into the folder, create the annotated tag `wishem/trial/<trial>` on that commit, and write `trial-pin.json` in the folder. The command SHALL NOT push the tag. On success it SHALL print `trial-pin: <trial> <commit> <sha256 of trial-pin.json>` and end with exit code 0.

#### Scenario: A pin of a commit

- **WHEN** the caller runs `trial-pin pin asset-trial-1 --out /home/ana/trials/pin-1` and `origin/main` is at commit `C`
- **THEN** the folder holds `wishem-workbench-0.0.0-asset-trial-1.g<C12>.tgz`, `node_modules/` with the installed workbench, and `trial-pin.json` with the trial, the tag, the commit `C`, the version, the archive name, its sha256, the build time, and the bin path
- **AND** the tag `wishem/trial/asset-trial-1` is an annotated tag on `C`

#### Scenario: The tag exists on a different commit

- **WHEN** the tag `wishem/trial/asset-trial-1` exists on a commit that is not the commit of the pin
- **THEN** the command prints `trial-pin: tag wishem/trial/asset-trial-1 exists on <sha>`, builds nothing, changes no file, and ends with exit code 1

#### Scenario: The tag exists on the same commit

- **WHEN** the tag exists on the commit of the pin
- **THEN** the command keeps the tag and makes the pin

### Requirement: The commit and the version of a pin

With no `--commit`, the commit SHALL be `origin/main` after `git fetch origin main`. The archive version SHALL be `0.0.0-<trial>.g<first 12 characters of the commit>`.

#### Scenario: A pin with no commit argument

- **WHEN** `origin/main` is at commit `7cabdaff9e1c2d3b4a5f60718293a4b5c6d7e8f9` and the caller gives no `--commit`
- **THEN** the version of the archive is `0.0.0-asset-trial-1.g7cabdaff9e1c`, and `trial-pin.json` has that commit

### Requirement: The arguments of a pin

The trial name SHALL match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` and have at most 40 characters. The folder SHALL be an absolute path. A bad argument SHALL give one error line, the usage, and exit code 2, before any step. A folder that exists and is not empty SHALL give `trial-pin: <folder> exists and is not empty` and exit code 1, before any step.

#### Scenario: A trial name with a capital letter

- **WHEN** the caller runs `trial-pin pin Trial-1 --out /home/ana/trials/pin-1`
- **THEN** the command prints the error line and the usage, changes nothing, and ends with exit code 2

### Requirement: The build of a pin goes through the heavy slots

The pin SHALL build each package of `@thrashplay/wishem...` with one call of `heavy.mjs` for each package, in the order of the dependencies, and write the archive with one more call. On exit code 75 the pin SHALL run the same call again, at most 40 times. On exit code 124, on 40 tries with exit code 75, or on another exit code that is not 0, the pin SHALL stop with `trial-pin: build of <package> failed (exit <code>)` and exit code 1.

#### Scenario: No slot at the first try

- **WHEN** the first call of `heavy.mjs` for a package ends with exit code 75 and the second call ends with exit code 0
- **THEN** the pin goes on to the next package

### Requirement: A pin leaves no temporary state

The pin SHALL build in a temporary detached git worktree in `.claude/worktrees/` of the main checkout of the repository, which git ignores, with the pnpm store of the repository, and SHALL write into a staging folder next to the folder. On each end (a pass, a fault, `SIGINT`, or `SIGTERM`), the pin SHALL remove the temporary worktree (and its entry in `git worktree list`) and the temporary folders.

#### Scenario: The install fails

- **WHEN** `npm install` of the archive ends with exit code 1
- **THEN** the pin prints `trial-pin: install failed (exit 1)`, ends with exit code 1, creates no tag, and leaves no temporary worktree, no staging folder, and no file in the folder

### Requirement: A failed pin leaves no state

On a fault or a signal, the folder of the pin SHALL not exist, or stay empty when it was empty, and the pin SHALL create no tag. A tag that existed on the commit of the pin before the pin SHALL stay.

#### Scenario: A signal before the install

- **WHEN** the pin gets `SIGTERM` after the build worktree exists
- **THEN** the folder does not exist, the tag does not exist, and the exit code is 143

### Requirement: Check a pin

The command `trial-pin check <folder>` SHALL read `trial-pin.json` and check: the sha256 of the archive file, the version of the installed `@thrashplay/wishem`, the commit in that version, the commit of the tag, and the subcommand `wishem actions` in the usage of the installed `wishem`. Each check SHALL compare with the record.

#### Scenario: A pin that agrees

- **WHEN** each check passes
- **THEN** the check prints `trial-pin: ok <trial> <commit> <sha256 of trial-pin.json>` and ends with exit code 0

### Requirement: The faults of a check

The check SHALL print one line for each fault that it finds, and end with exit code 1 when it finds a fault.

#### Scenario: The archive changed

- **WHEN** one byte of the archive file in the folder changes after the pin
- **THEN** the check prints `trial-pin: <archive> has sha256 <new>, not <recorded>` and ends with exit code 1

#### Scenario: No record

- **WHEN** the folder has no `trial-pin.json`
- **THEN** the check prints `trial-pin: <folder>/trial-pin.json does not exist` and ends with exit code 1

### Requirement: The run report records the pin

The guide of the trial game SHALL have a template of the run report of a trial run. The template SHALL have the fields trial, tag, commit, and sha256 of `trial-pin.json`, and SHALL say how to copy each value from the output line of `trial-pin check`.

#### Scenario: A reader fills the pin fields

- **WHEN** `trial-pin check` prints `trial-pin: ok asset-trial-1 <commit> <sha256>`
- **THEN** the guide gives trial `asset-trial-1`, tag `wishem/trial/asset-trial-1`, the commit, and the sha256 as the values of the four pin fields
