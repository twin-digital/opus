# Design

## Context

See proposal.md "Why". All files are in `nodejs/wishem/docs/flow-scripts/` (`F` below) unless the path says otherwise.

- `<state>/flow-main` is a symbolic link to a versioned folder `flow-main-<UTC time>`. The refresh (the shell function `refresh_flow_main` in `flow/starting-the-lead.md`; D6 makes it a script) extracts the files of `origin/main` (`git archive`) into it. It keeps the previous target and 3 older folders. A copy has no `.git` and no commit ID.
- The state folder holds other copies: break-test folders in `scratch/`, scout snapshots in `scout/snap/`, and the old copy `main/tree/nodejs/wishem/docs/flow-scripts.old-20261207/` that the lead used on 2026-12-12. On 2026-12-12 a search with `find -maxdepth 8` for `land.mjs` or `after-merge.mjs` (a copy folder at depth 7 holds the file at depth 8) found 123 copy folders (55 in `scout/snap`) in 0.8 s warm and 3.7 s cold.
- `land.mjs` imports `afterMerge` from `after-merge.mjs` and calls it after the merge. Both take an `overrides` object over `defaults()`, and each test file has one `make` helper that builds the overrides.
- `after-merge.mjs` finds the repository from the working directory (`git rev-parse --git-common-dir`). The lead runs the scripts from `<repo>` (`/workspace/opus`).
- The resume hook of the lead imports `<state>/tools/lead-resume-extra.mjs`, a copy of `F/lead-resume-extra.mjs` outside the repository.

## Goals / Non-Goals

**Goals:**

- A merge script never runs from a copy that differs from `origin/main`.
- The lead sees the one folder of the flow scripts and the count of the other copies in each resume block.

**Non-Goals:**

- No automatic refresh of `flow-main`, and no delete of a copy.
- No change to `<state>/tools/` or to the resume hook (outside the scope of the repository).
- No check in the other flow scripts.

## Decisions

### D1: The copy check compares content with the tree of origin/main

`checkCopy(dir, options)` runs one Git command in the repository of `options.cwd` (default `process.cwd()`, which can be a subfolder of the repository): `git -C <cwd> ls-tree -r -z --full-tree <ref> -- nodejs/wishem/docs/flow-scripts/` (default ref `origin/main`). `--full-tree` makes the pathspec relative to the root of the repository. For each entry of type `blob` with a mode that is not `120000` (a link), it reads `<dir>/<path relative to the folder>` and computes the Git blob SHA-1 in Node: `sha1("blob " + byteLength + "\0" + bytes)`. A file that is not there goes to `missing`. A file with another SHA goes to `changed`. An entry of another type (a link, a submodule) does not count. A file that only the copy has does not count.

- `current`: `changed` and `missing` are empty. `old`: one of them is not empty. `unknown`: the Git command fails or gives no entry; `error` holds the first line of its stderr, or `no files of nodejs/wishem/docs/flow-scripts/ in <ref>`. A read fault of a file other than `ENOENT` also gives `unknown`.
- The check does not fetch. It compares with the `origin/main` ref of the repository as it is. The refresh of `flow-main` and the resume hook both fetch.
- The lists are sorted. `reasonOf(result)` gives the text of the refusal (see "Interfaces").
- Alternative: a stamp file with the commit ID that the refresh writes. Rejected: the old copies of the state folder have no stamp, and a hand edit of a copy keeps the stamp.
- Alternative: a check of `git log` to tell an older copy from a newer one. Rejected: it costs one history search for each changed file, and a newer copy (a branch in work) is also not a copy to merge from. So each difference counts as `old`, and the text of the refusal says `differs from origin/main`, not `older`.

### D2: land.mjs and after-merge.mjs refuse an old copy

Both get a dependency `copyCheck` in `defaults()`: `() => checkCopy(import.meta.dirname)`.

- `land.mjs`: in `landSteps`, after the argument check (a usage fault keeps exit 2) and before `finish`, the gate G3, and each GitHub call. When `state` is not `current`, it returns `{ output: "LAND <pr> NOT run: <reasonOf(result)>", code: 1 }`. It writes no log and no work event.
- `after-merge.mjs`: in `afterMerge`, after `parse` and before the first `deps.gh`. It returns `{ output: "after-merge: NOT run: <reasonOf(result)>", code: 1 }`. The break-test step does not run.
- `land.mjs` keeps its own check result and calls `deps.after(argv, { copyCheck: () => result })`. `afterMerge` does not check a second time, so a move of `origin/main` during the wait of `merge-when-green` cannot give `merged; after-merge FAILED`.
- The `make` helper of `land.test.mjs` and of `after-merge.test.mjs` gets `copyCheck: () => ({ state: 'current', dir: 'x', changed: [], missing: [] })`, so that no other test reads Git. `land.test.mjs` asserts that the fake `after` gets an `overrides.copyCheck` that returns the result of the land check.
- Alternative: a warning and a run. Rejected: the incident of 2026-12-12 came from a run that went on. Alternative: an option to skip the check. Rejected: a refresh is one command (D6), and an option invites the same fault again.

### D3: flow-copies.mjs finds and lists the copies

`findCopies(stateDir)` walks the state folder with `readdirSync(..., { withFileTypes: true })` to a depth of 7 below `stateDir` (a folder at depth 7 is read; a copy folder at depth 8 is not found). It does not follow a symbolic link and skips `node_modules` and `.git`. A folder that holds a regular file `land.mjs` or `after-merge.mjs` is a copy. A folder that it cannot read does not stop the walk. The role of each copy:

- `flow-main`: the real path of `<stateDir>/flow-main/nodejs/wishem/docs/flow-scripts`. The walk adds this path also when the link points out of the state folder. A copy with this real path has only the role `flow-main` (it is not also `kept`, even when it is in a top folder `flow-main-*`).
- `kept`: another copy in a top folder `flow-main-*` of the state folder.
- `other`: each other copy.

Each copy has `mtimeMs`: the time of its `land.mjs`, else of its `after-merge.mjs`.

`listCopies({ stateDir, cwd, check })` checks each copy with `check` (default `checkCopy`) and gives one line for each copy, `flow-main` first, then `kept`, then `other`, each group sorted by path:

`<role> <state> <time> <path>`, with `<time>` as `YYYY-MM-DDTHH:MMZ`. Then one summary line: `flow-copies: <n> copies: flow-main <current|old|unknown|missing>; <k> kept; <m> other (<j> old)`. `<j>` counts the `other` copies with the state `old`.

The command: `node flow-copies.mjs [--line | --all]`. It calls `requireStateDir('flow-copies')` (exit 1 with one line when the state folder is not there). With no option, it prints at most 10 lines of `listCopies`: the `flow-main` line, the copies that are not `current` first, `... <n> more: node <path>/flow-copies.mjs --all`, and the summary, exit 0. With `--all`, it prints one line for each copy, exit 0. With `--line`, it prints the line of D4, exit 0. Another argument gives the usage line `usage: node flow-copies.mjs [--line | --all]` and exit 2.

### D4: The line of the resume block

`flowScriptsLine({ stateDir, cwd, check })` checks only the `flow-main` copy, and counts the `other` copies of `findCopies` with no check:

`FLOW SCRIPTS: run each flow script from <real path> only (flow-main <state text>); <m> other copies in the state folder: node <real path>/flow-copies.mjs`

- `<state text>`: `current`, `DIFFERS from origin/main: refresh it with node <STATE_DIR>/flow-main/nodejs/wishem/docs/flow-scripts/refresh-flow-main.mjs`, or `unknown: <error>`.
- With no `flow-main`, or on each other fault, it throws.
- `leadExtra()` stays synchronous (the resume hook calls it with no `await`). It gets the line from a child process: `execFileSync(process.execPath, [<STATE_DIR>/flow-main/nodejs/wishem/docs/flow-scripts/flow-copies.mjs, '--line'], { encoding: 'utf8', timeout: 30000 })`. `lead-resume-extra.mjs` imports no new module, so the copy of this file in `<state>/tools/` needs no other file. On a fault of the child (no file, exit code not 0, time limit) it adds `(flow scripts: not read: <first line of the message>)`. It adds the line after the mail line and before the due items.

### D5: The documents and the guard test

- `flow/lead-card.md`, section "The merge": a first item says that each flow script runs from `<state>/flow-main/nodejs/wishem/docs/flow-scripts/` only, that the line `FLOW SCRIPTS` of the resume block gives the real path, the rule "Do not run a script from another copy", and that after `NOT run: copy of the flow scripts`, the lead runs `node <state>/flow-main/nodejs/wishem/docs/flow-scripts/refresh-flow-main.mjs` and then the same command again.
- `flow/scripts.md`: entries for `copy-check.mjs` and `flow-copies.mjs`; the refusal in the entries of `land.mjs` and `after-merge.mjs`; the line `FLOW SCRIPTS` in the entry of `lead-resume-extra.mjs`.
- `flow/starting-the-lead.md`, step "Make the copy": the command of D6 replaces the shell function (the text says that, with no `flow-main`, the lead runs the script from the files of `origin/main` in a worktree); `land.mjs` and `after-merge.mjs` refuse to run from a copy that differs from `origin/main`, so refresh after each merge that changes `nodejs/wishem/docs/flow-scripts/`; run `node <state>/flow-main/nodejs/wishem/docs/flow-scripts/flow-copies.mjs` and read its at most 10 lines.
- The guard test in `lead-card.test.mjs`: the section "The merge" of the card holds `<state>/flow-main/nodejs/wishem/docs/flow-scripts/` and `NOT run: copy of the flow scripts`, and `flow/scripts.md` names `copy-check.mjs`, `flow-copies.mjs`, and `refresh-flow-main.mjs`; `starting-the-lead.md` holds `refresh-flow-main.mjs` and `flow-copies.mjs`.

### D6: refresh-flow-main.mjs refreshes flow-main

`node refresh-flow-main.mjs` does the steps of `refresh_flow_main` in Node.js. It calls `requireStateDir('refresh-flow-main')` and uses the repository of the working directory (`git rev-parse --show-toplevel`). It does not run the copy check (it is the recovery from a failed check).

1. Make `<state>/flow-main-<UTC time>` (the name format of the shell function: `YYYYMMDDTHHMMSS`, 9 digits of nanoseconds, `Z`).
2. `git fetch -q origin main`, then `git archive origin/main nodejs/wishem/docs/flow-scripts nodejs/wishem/docs/flow/agents`, extracted into the new folder.
3. Run `node <new>/nodejs/wishem/docs/flow-scripts/agents.mjs` (exit 0 needed).
4. Make the link `<state>/<new folder name>.tmp` to the new folder, then `rename` it over `<state>/flow-main` (atomic).
5. Remove each real folder whose name is `flow-main-<UTC stamp as step 1 makes it>` and sorts below the new name, except the previous target and the 3 newest of them. It never removes another name (for example `flow-main-backup`), a link, a file, or a folder that sorts above the new name. Remove the tar file.

On success it prints `refresh-flow-main: flow-main -> <new folder name> (removed <n>)` and exits 0. On a fault in steps 1 to 4 it removes the new folder and `<new folder name>.tmp`, leaves `flow-main` as it was, prints `refresh-flow-main: FAILED: <first line>; flow-main is not changed`, and exits 1. A running copy of the script (the old `flow-main` target) keeps working, because the previous target stays. The script exports `refreshFlowMain({ stateDir, cwd })` that returns `{ output, code }`.

## Interfaces

All in `F/` (no package; plain ESM with JSDoc).

```ts
// copy-check.mjs
export const FLOW_SCRIPTS: 'nodejs/wishem/docs/flow-scripts'
export type CopyState = 'current' | 'old' | 'unknown'
export interface CopyResult {
  state: CopyState
  dir: string
  changed: string[]
  missing: string[]
  error?: string
}
export const checkCopy: (dir: string, options?: { cwd?: string; ref?: string }) => CopyResult
// old: "copy of the flow scripts at <dir> differs from origin/main: <n> files differ (<at most 3 names, a missing one as '<name> missing'>[, ...]); run node <state>/flow-main/nodejs/wishem/docs/flow-scripts/refresh-flow-main.mjs and then run the scripts from <state>/flow-main"
// unknown: "copy of the flow scripts at <dir> not checked: <error>; run the scripts from <repo> with <state>/flow-main"
export const reasonOf: (result: CopyResult) => string

// flow-copies.mjs
export type CopyRole = 'flow-main' | 'kept' | 'other'
export interface FlowCopy {
  path: string
  role: CopyRole
  mtimeMs: number
}
export const findCopies: (stateDir?: string) => FlowCopy[]
export const listCopies: (options?: { stateDir?: string; cwd?: string; check?: typeof checkCopy }) => string[]
export const flowScriptsLine: (options?: { stateDir?: string; cwd?: string; check?: typeof checkCopy }) => string

// refresh-flow-main.mjs
export const refreshFlowMain: (options?: { stateDir?: string; cwd?: string }) => { output: string; code: number }
```

`<state>` in the text of `reasonOf` is `STATE_DIR` of `state-dir.mjs`. The defaults of `stateDir` are `STATE_DIR`.

## Examples

From `/workspace/opus`, with a copy that has the check and was made before a later flow merge (a copy made before this change has no check and merges; the refresh step gives the lead a checked copy):

```text
$ node /workspace/.agent/wishem/flow-main-20261211T133703886416587Z/nodejs/wishem/docs/flow-scripts/land.mjs 2200 --issue 2124
LAND 2200 NOT run: copy of the flow scripts at /workspace/.agent/wishem/flow-main-20261211T133703886416587Z/nodejs/wishem/docs/flow-scripts differs from origin/main: 4 files differ (after-merge.mjs, copy-check.mjs, land.mjs, ...); run node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/refresh-flow-main.mjs and then run the scripts from /workspace/.agent/wishem/flow-main
$ echo $?
1
$ node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/copy-check.mjs
copy-check: current /workspace/.agent/wishem/flow-main-20261212T041950546179149Z/nodejs/wishem/docs/flow-scripts
$ cd /tmp && node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/copy-check.mjs
copy-check: unknown: fatal: not a git repository (or any of the parent directories): .git
$ node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/flow-copies.mjs
flow-main current 2026-12-12T04:19Z /workspace/.agent/wishem/flow-main-20261212T041950546179149Z/nodejs/wishem/docs/flow-scripts
kept old 2026-12-11T13:37Z /workspace/.agent/wishem/flow-main-20261211T133703886416587Z/nodejs/wishem/docs/flow-scripts
...
other old 2026-12-07T10:02Z /workspace/.agent/wishem/main/tree/nodejs/wishem/docs/flow-scripts.old-20261207
flow-copies: 26 copies: flow-main current; 4 kept; 21 other (21 old)
```

The CLI of `copy-check.mjs` prints `copy-check: current <dir>` (exit 0), `copy-check: DIFFERS <dir>: <names as in reasonOf>` (exit 1), or `copy-check: unknown: <error>` (exit 2). The numbers and the times above are examples.

## Failure Modes

| Failure                                                      | Behavior                                                                                          | Recovery                                                |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| The lead runs `land.mjs` from an old copy                    | `NOT run`, exit 1, no merge, no GitHub call                                                       | Run `refresh-flow-main.mjs`, run from `flow-main` again |
| `origin/main` moves while `merge-when-green` waits           | `after-merge.mjs` uses the check result of `land.mjs`: no second check, no `after-merge FAILED`   | None needed                                             |
| `refresh-flow-main.mjs` fails (fetch, archive, `agents.mjs`) | `refresh-flow-main: FAILED`, exit 1, `flow-main` is not changed, the new folder is removed        | Read the line, run it again                             |
| `git ls-tree` runs from a subfolder of the repository        | `--full-tree`: the same result as from the root                                                   | None needed                                             |
| A flow change merged, `flow-main` not refreshed              | The next `land.mjs` from `flow-main` gives `NOT run` after the next fetch                         | Run `refresh-flow-main.mjs`                             |
| Working directory not in the repository, or no `origin/main` | `unknown`: `NOT run`, exit 1                                                                      | Run from `<repo>`                                       |
| A file of the copy cannot be read (not `ENOENT`)             | `unknown`                                                                                         | Correct the permissions                                 |
| A folder of the state folder cannot be read                  | The walk skips it                                                                                 | None needed                                             |
| No `flow-main`                                               | The resume block has `(flow scripts: not read: ...)`; `flow-copies.mjs` shows `flow-main missing` | Run the refresh                                         |
| Two lands at the same time                                   | Each checks on its own; the check writes nothing                                                  | None needed                                             |

`copy-check.mjs` and `flow-copies.mjs` read only and are idempotent. `refresh-flow-main.mjs` writes a new folder and moves the link; run one refresh at a time.

## Risks / Trade-offs

- [Each merge of a flow change stops the next land until a refresh] → The refusal line names the command `refresh-flow-main.mjs`. The lead card says to run it and run again. About 1 merge in 5 changes the flow scripts.
- [The local `origin/main` can be older than GitHub] → The check passes a copy that is the same as the local ref. The resume hook and the refresh fetch, so the ref is new at each resume.
- [The resume line walks the state folder at each resume] → It does not check the `other` copies, and the walk stops at depth 7 and takes 1.6 s warm and 10.8 s cold under load (122 copy folders on 2026-12-12). The child process of `leadExtra` has a time limit of 30 s; a fault gives the `(flow scripts: not read:` line.
- [The tools copy of `lead-resume-extra.mjs` and the copies of the card do not follow the repository] → The Migration Plan names the copies that the lead makes. They are outside the scope of the repository.

## Migration Plan

Only `land.mjs` and `after-merge.mjs` of a copy that has the check refuse. Each copy made before this merge has no check and still merges. The refresh step is how the lead gets a checked copy. Merge, then run `refresh-flow-main.mjs` (the first run uses the files of `origin/main` in a worktree, because the old `flow-main` has no script). Then the lead copies the new item of "The merge" of `flow/lead-card.md` into `<state>/lead-card.md` and `<state>/lead-resume-full.md`, and copies `flow-scripts/lead-resume-extra.mjs` to `<state>/tools/lead-resume-extra.mjs` (no other file). `tools/work-lib.mjs` has no option `all` in `snapshotLines`, so the call `{ all: true, max: 25 }` of the repository file shows up to 25 flagged rows there. The copy does not bring `work-lib.mjs`: it needs 15 more files of the closure. After the copy, the lead changes that one call in the tools copy to `{ max: 8 }`, the value of the old tools copy. The lead mails the concierge that the copies are done. Items 5 and 6 of #2110 (moved to #2124: the card and the resume output name the one folder) are in effect only after these copies. The final report of the change names these steps. Rollback: revert the pull request, run the refresh, and restore the copies from the repository.

## Package Impact

No package changes. Empty changesets cover the change.

## Open Bug issues

No open `Bug` issue of `app:wishem` touches these files. In flight: #2110 changes `state.mjs`, `flow/scripts.md`, and the lead documents (the board reads). Rebase on the one that merges first.

## The test guide

From the root of the worktree, in one shell, after the change. `F=nodejs/wishem/docs/flow-scripts`.

1. `S=$(mktemp -d $PWD/.superpowers/tg-XXXX) && mkdir -p $S/flow-main-A $S/scratch/x && git archive origin/main $F | tar -x -C $S/flow-main-A && ln -s flow-main-A $S/flow-main && cp $F/land.mjs $S/scratch/x/ && export WISHEM_STATE_DIR=$S`. Result: no output.
2. `node $F/copy-check.mjs`. Result: exit 1, `copy-check: DIFFERS`, and the names hold `land.mjs` (the branch changed it).
3. `node $F/copy-check.mjs $S/flow-main-A/$F`. Result: exit 0, `copy-check: current`.
4. `node $F/land.mjs 1 --issue 2124`. Result: exit 1, `LAND 1 NOT run: copy of the flow scripts at`, and `ls $S/land` gives no such file. The tests of Task 2 cover steps 4 and 5.
5. `node $F/after-merge.mjs 1 --issue 2124`. Result: exit 1, `after-merge: NOT run: copy of the flow scripts`.
6. `node $F/flow-copies.mjs`. Result (at most 10 lines; `--all` gives each copy): the lines `flow-main current ...flow-main-A/nodejs/wishem/docs/flow-scripts` and `other old ... $S/scratch/x`, and the last line `flow-copies: 2 copies: flow-main current; 0 kept; 1 other (1 old)`.
7. `node $F/flow-copies.mjs --line`. Result: `FLOW SCRIPTS: run each flow script from <real path of flow-main-A>/nodejs/wishem/docs/flow-scripts only (flow-main current); 1 other copies in the state folder: node ...`.
8. `rm $S/flow-main && node $F/flow-copies.mjs`. Result: the last line holds `flow-main missing`.
9. `node $F/refresh-flow-main.mjs && ls -l $S/flow-main && node $F/copy-check.mjs $S/flow-main/$F`. Result: the link is back, the check gives `copy-check: current` (exit 0), and `ls $S` shows no `flow-main.tmp`.

## Tests and fixtures

- `copy-check.test.mjs`: a fixture repository in `mkdtempSync(join(tmpdir(), 'copy-check-'))`: `git init`, a commit with `nodejs/wishem/docs/flow-scripts/a.mjs`, `b.mjs`, `sub/c.mjs`, and a link entry, then `git update-ref refs/remotes/origin/main HEAD`. Copies in other temporary folders. Cases: current (with one more file, and the link entry not in the copy); changed and missing (sorted lists); a subfolder file; `cwd` is a subfolder of the fixture repository, with the copy current (state `current`, and a changed file gives `old`); no repository (`cwd` is a temporary folder with no `.git`); a repository with no `origin/main`; a ref with no files of the folder; `reasonOf` for `old` with more than 3 names and for `unknown`; the CLI exit codes 0, 1, 2 (spawn with `cwd` set). Use `GIT_CONFIG_GLOBAL=/dev/null` and a fixed user name and e-mail in the fixture commits.
- `land.test.mjs`: a refusal case (`copyCheck` gives `old`): exit 1, the line, no call of `merge`, `milestone`, `writeLog`, `event`. An `unknown` case. A pass case: the fake `after` gets `overrides.copyCheck`, and it returns the result of the land check. The `make` helper gives `current` by default.
- `after-merge.test.mjs`: a refusal case: exit 1, the line, no call of `gh`, `dropRow`, `breakTest`. The `make` helper gives `current` by default.
- Tests of the default `copyCheck` (test guide steps 4 and 5), one in `land.test.mjs` and one in `after-merge.test.mjs`: copy the script and its imports (the files that the script imports, with the dependencies that they import) into a temporary folder and change one file there. Spawn the copy with `cwd` = the fixture repository of `copy-check.test.mjs` (`origin/main` set), `WISHEM_STATE_DIR` = a temporary folder, and no GitHub token (`GH_TOKEN` and `GITHUB_TOKEN` removed from `env`). Assert exit 1, the line `NOT run: copy of the flow scripts`, and no `<state>/land` folder. Without the default `copyCheck` in `defaults()` these tests fail.
- Margin rule for each test that spawns a process or runs Git: each `spawnSync` has `timeout: 30000` (the expected time is below 2 s), each test has `{ timeout: 60000 }`, and an `after` hook removes the temporary folders (`rmSync` with `force`) so that a failure leaves nothing. These tests have no hold point and no signal.
- `refresh-flow-main.test.mjs`: a fixture with a bare `origin`, a clone, and a state folder. The commit holds a stub `agents.mjs` (exit 0) and a file in `nodejs/wishem/docs/flow/agents/`. Cases: first run (no `flow-main`): the link, the files of the new folder; a second run after a new commit: the link moves, the previous target stays; retention with 6 old folders (the new, the previous, and 3 older stay); a stub `agents.mjs` that exits 1 (`FAILED`, exit 1, `flow-main` and the folders as before, the new folder removed); the CLI from a subfolder of the repository; no state folder (exit 1).
- `flow-copies.test.mjs`: a fixture state folder (`WISHEM_STATE_DIR` or the `stateDir` option) with `flow-main` linked to `flow-main-B` (role `flow-main` only, not `kept`), `flow-main-A`, `main/tree/x/old/land.mjs`, a copy at depth 8 (not found), a copy in `node_modules` (not found), a link to a copy folder (not followed), and a folder with mode `000` (skipped; skip the case when the process runs as root). `check` is a fake. Cases: roles, order, summary line, `flowScriptsLine` for each state text, no `flow-main` (throws), the CLI `--line`, a bad argument (exit 2), no state folder (exit 1).
- `lead-resume-extra.test.mjs`: the block holds one line that starts with `FLOW SCRIPTS:` after the mail line, with a fixture `flow-main` (a real `flow-copies.mjs` copy that the fixture links; the line comes from the child process); with no `flow-main`, and with a `flow-main` that has no `flow-copies.mjs` (only `lead-resume-extra.mjs` is in the tools folder), the block holds `(flow scripts: not read:`, the mail line, and the work lines.
- `lead-card.test.mjs`: the guard test of D5.
