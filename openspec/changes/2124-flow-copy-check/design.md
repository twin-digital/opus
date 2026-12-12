# Design

## Context

See proposal.md "Why". All files are in `nodejs/wishem/docs/flow-scripts/` (`F` below) unless the path says otherwise.

- `<state>/flow-main` is a symbolic link to a versioned folder `flow-main-<UTC time>`. The refresh in `flow/starting-the-lead.md` extracts the files of `origin/main` (`git archive`) into it. It keeps the previous target and 3 older folders. A copy has no `.git` and no commit ID.
- The state folder holds other copies: break-test folders in `scratch/`, scout snapshots in `scout/snap/`, and the old copy `main/tree/nodejs/wishem/docs/flow-scripts.old-20261207/` that the lead used on 2026-12-12. On 2026-12-12 a search with `find -maxdepth 7` found 26 copies in 0.16 s.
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

`checkCopy(dir, options)` runs one Git command in the repository of `options.cwd` (default `process.cwd()`): `git -C <cwd> ls-tree -r -z <ref> -- nodejs/wishem/docs/flow-scripts/` (default ref `origin/main`). For each entry of type `blob` with a mode that is not `120000` (a link), it reads `<dir>/<path relative to the folder>` and computes the Git blob SHA-1 in Node: `sha1("blob " + byteLength + "\0" + bytes)`. A file that is not there goes to `missing`. A file with another SHA goes to `changed`. An entry of another type (a link, a submodule) does not count. A file that only the copy has does not count.

- `current`: `changed` and `missing` are empty. `old`: one of them is not empty. `unknown`: the Git command fails or gives no entry; `error` holds the first line of its stderr, or `no files of nodejs/wishem/docs/flow-scripts/ in <ref>`. A read fault of a file other than `ENOENT` also gives `unknown`.
- The check does not fetch. It compares with the `origin/main` ref of the repository as it is. The refresh of `flow-main` and the resume hook both fetch.
- The lists are sorted. `reasonOf(result)` gives the text of the refusal (see "Interfaces").
- Alternative: a stamp file with the commit ID that the refresh writes. Rejected: the old copies of the state folder have no stamp, and a hand edit of a copy keeps the stamp.
- Alternative: a check of `git log` to tell an older copy from a newer one. Rejected: it costs one history search for each changed file, and a newer copy (a branch in work) is also not a copy to merge from. So each difference counts as `old`.

### D2: land.mjs and after-merge.mjs refuse an old copy

Both get a dependency `copyCheck` in `defaults()`: `() => checkCopy(import.meta.dirname)`.

- `land.mjs`: in `landSteps`, after the argument check (a usage fault keeps exit 2) and before `finish`, the gate G3, and each GitHub call. When `state` is not `current`, it returns `{ output: "LAND <pr> NOT run: <reasonOf(result)>", code: 1 }`. It writes no log and no work event.
- `after-merge.mjs`: in `afterMerge`, after `parse` and before the first `deps.gh`. It returns `{ output: "after-merge: NOT run: <reasonOf(result)>", code: 1 }`. The break-test step does not run.
- `land.mjs` calls `afterMerge` with no overrides, so the check runs a second time after the merge. The cost is one `ls-tree` and about 200 file reads.
- The `make` helper of `land.test.mjs` and of `after-merge.test.mjs` gets `copyCheck: () => ({ state: 'current', dir: 'x', changed: [], missing: [] })`, so that no other test reads Git. The `after` dependency of the land tests is a fake, so the second check does not run there.
- Alternative: a warning and a run. Rejected: the incident of 2026-12-12 came from a run that went on. Alternative: an option to skip the check. Rejected: a refresh is one function call, and an option invites the same fault again.

### D3: flow-copies.mjs finds and lists the copies

`findCopies(stateDir)` walks the state folder with `readdirSync(..., { withFileTypes: true })` to a depth of 7 below `stateDir`. It does not follow a symbolic link and skips `node_modules` and `.git`. A folder that holds a regular file `land.mjs` or `after-merge.mjs` is a copy. A folder that it cannot read does not stop the walk. The role of each copy:

- `flow-main`: the real path of `<stateDir>/flow-main/nodejs/wishem/docs/flow-scripts`. The walk adds this path also when the link points out of the state folder.
- `kept`: another copy in a top folder `flow-main-*` of the state folder.
- `other`: each other copy.

Each copy has `mtimeMs`: the time of its `land.mjs`, else of its `after-merge.mjs`.

`listCopies({ stateDir, cwd, check })` checks each copy with `check` (default `checkCopy`) and gives one line for each copy, `flow-main` first, then `kept`, then `other`, each group sorted by path:

`<role> <state> <time> <path>`, with `<time>` as `YYYY-MM-DDTHH:MMZ`. Then one summary line: `flow-copies: <n> copies: flow-main <current|old|unknown|missing>; <k> kept; <m> other (<j> old)`. `<j>` counts the `other` copies with the state `old`.

The command: `node flow-copies.mjs [--line]`. It calls `requireStateDir('flow-copies')` (exit 1 with one line when the state folder is not there). With no option, it prints the lines of `listCopies`, exit 0. With `--line`, it prints the line of D4, exit 0. Another argument gives the usage line `usage: node flow-copies.mjs [--line]` and exit 2.

### D4: The line of the resume block

`flowScriptsLine({ stateDir, cwd, check })` checks only the `flow-main` copy, and counts the `other` copies of `findCopies` with no check:

`FLOW SCRIPTS: run each flow script from <real path> only (flow-main <state text>); <m> other copies in the state folder: node <real path>/flow-copies.mjs`

- `<state text>`: `current`, `OLD: refresh it (starting-the-lead.md)`, or `unknown: <error>`.
- With no `flow-main`, or on each other fault, it throws. `lead-resume-extra.mjs` catches the fault and adds `(flow scripts: not read: <message>)`.
- `leadExtra()` adds the line after the mail line and before the due items.

### D5: The documents and the guard test

- `flow/lead-card.md`, section "The merge": a first item says that each flow script runs from `<state>/flow-main/nodejs/wishem/docs/flow-scripts/` only, that the line `FLOW SCRIPTS` of the resume block gives the real path, that a script of another copy does not run, and that after `NOT run: old copy`, the lead refreshes `flow-main` (`starting-the-lead.md`) and runs the same command again.
- `flow/scripts.md`: entries for `copy-check.mjs` and `flow-copies.mjs`; the refusal in the entries of `land.mjs` and `after-merge.mjs`; the line `FLOW SCRIPTS` in the entry of `lead-resume-extra.mjs`.
- `flow/starting-the-lead.md`, step "Make the copy": `land.mjs` and `after-merge.mjs` refuse to run from a copy that differs from `origin/main`, so refresh after each merge that changes `nodejs/wishem/docs/flow-scripts/`.
- The guard test in `lead-card.test.mjs`: the section "The merge" of the card holds `<state>/flow-main/nodejs/wishem/docs/flow-scripts/` and `NOT run: old copy`, and `flow/scripts.md` names `copy-check.mjs` and `flow-copies.mjs`.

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
// old: "old copy of the flow scripts at <dir>: <n> files differ from origin/main (<at most 3 names, a missing one as '<name> missing'>[, ...]); run the scripts from <state>/flow-main after a refresh (starting-the-lead.md)"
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
```

`<state>` in the text of `reasonOf` is `STATE_DIR` of `state-dir.mjs`. The defaults of `stateDir` are `STATE_DIR`.

## Examples

From `/workspace/opus` on 2026-12-12, with the old copy of the incident:

```text
$ node /workspace/.agent/wishem/main/tree/nodejs/wishem/docs/flow-scripts.old-20261207/land.mjs 2200 --issue 2124
LAND 2200 NOT run: old copy of the flow scripts at /workspace/.agent/wishem/main/tree/nodejs/wishem/docs/flow-scripts.old-20261207: 141 files differ from origin/main (after-merge.mjs, agent-return.mjs, board.mjs, ...); run the scripts from /workspace/.agent/wishem/flow-main after a refresh (starting-the-lead.md)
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

The CLI of `copy-check.mjs` prints `copy-check: current <dir>` (exit 0), `copy-check: OLD <dir>: <names as in reasonOf>` (exit 1), or `copy-check: unknown: <error>` (exit 2). The numbers and the times above are examples.

## Failure Modes

| Failure                                                      | Behavior                                                                                          | Recovery                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------------- |
| The lead runs `land.mjs` from an old copy                    | `NOT run`, exit 1, no merge, no GitHub call                                                       | Refresh `flow-main`, run from it again |
| A flow change merged, `flow-main` not refreshed              | The next `land.mjs` from `flow-main` gives `NOT run` after the next fetch                         | Refresh `flow-main`                    |
| Working directory not in the repository, or no `origin/main` | `unknown`: `NOT run`, exit 1                                                                      | Run from `<repo>`                      |
| A file of the copy cannot be read (not `ENOENT`)             | `unknown`                                                                                         | Correct the permissions                |
| A folder of the state folder cannot be read                  | The walk skips it                                                                                 | None needed                            |
| No `flow-main`                                               | The resume block has `(flow scripts: not read: ...)`; `flow-copies.mjs` shows `flow-main missing` | Run the refresh                        |
| Two lands at the same time                                   | Each checks on its own; the check writes nothing                                                  | None needed                            |

Each new operation reads only and is idempotent.

## Risks / Trade-offs

- [Each merge of a flow change stops the next land until a refresh] → The line names the refresh. The lead card says to refresh and run again.
- [The local `origin/main` can be older than GitHub] → The check passes a copy that is the same as the local ref. The resume hook and the refresh fetch, so the ref is new at each resume.
- [The resume line walks the state folder at each resume] → It does not check the `other` copies, and the walk stops at depth 7.
- [The tools copy of `lead-resume-extra.mjs` does not get the line] → Reported to the lead agent. It is outside the scope of the repository.

## Migration Plan

Merge, then refresh `flow-main`. Rollback: revert the pull request and refresh `flow-main`.

## Package Impact

No package changes. The empty changeset `.changeset/2124-00-plan.md` of the plan covers the change.

## Open Bug issues

No open `Bug` issue of `app:wishem` touches these files. In flight: #2110 changes `state.mjs`, `flow/scripts.md`, and the lead documents (the board reads). Rebase on the one that merges first.

## The test guide

From the root of the worktree, in one shell, after the change. `F=nodejs/wishem/docs/flow-scripts`.

1. `S=$(mktemp -d $PWD/.superpowers/tg-XXXX) && mkdir -p $S/flow-main-A $S/scratch/x && git archive origin/main $F | tar -x -C $S/flow-main-A && ln -s flow-main-A $S/flow-main && cp $F/land.mjs $S/scratch/x/ && export WISHEM_STATE_DIR=$S`. Result: no output.
2. `node $F/copy-check.mjs`. Result: exit 1, `copy-check: OLD`, and the names hold `land.mjs` (the branch changed it).
3. `node $F/copy-check.mjs $S/flow-main-A/$F`. Result: exit 0, `copy-check: current`.
4. `node $F/land.mjs 1 --issue 2124`. Result: exit 1, `LAND 1 NOT run: old copy of the flow scripts at`, and `ls $S/land` gives no such file.
5. `node $F/after-merge.mjs 1 --issue 2124`. Result: exit 1, `after-merge: NOT run: old copy of the flow scripts`.
6. `node $F/flow-copies.mjs`. Result: the lines `flow-main current ...flow-main-A/nodejs/wishem/docs/flow-scripts` and `other old ... $S/scratch/x`, and the last line `flow-copies: 2 copies: flow-main current; 0 kept; 1 other (1 old)`.
7. `node $F/flow-copies.mjs --line`. Result: `FLOW SCRIPTS: run each flow script from <real path of flow-main-A>/nodejs/wishem/docs/flow-scripts only (flow-main current); 1 other copies in the state folder: node ...`.
8. `rm $S/flow-main && node $F/flow-copies.mjs`. Result: the last line holds `flow-main missing`.

## Tests and fixtures

- `copy-check.test.mjs`: a fixture repository in `mkdtempSync(join(tmpdir(), 'copy-check-'))`: `git init`, a commit with `nodejs/wishem/docs/flow-scripts/a.mjs`, `b.mjs`, `sub/c.mjs`, and a link entry, then `git update-ref refs/remotes/origin/main HEAD`. Copies in other temporary folders. Cases: current (with one more file, and the link entry not in the copy); changed and missing (sorted lists); a subfolder file; no repository (`cwd` is a temporary folder with no `.git`); a repository with no `origin/main`; a ref with no files of the folder; `reasonOf` for `old` with more than 3 names and for `unknown`; the CLI exit codes 0, 1, 2 (spawn with `cwd` set). Use `GIT_CONFIG_GLOBAL=/dev/null` and a fixed user name and e-mail in the fixture commits.
- `land.test.mjs`: a refusal case (`copyCheck` gives `old`): exit 1, the line, no call of `merge`, `milestone`, `writeLog`, `event`. An `unknown` case. The `make` helper gives `current` by default.
- `after-merge.test.mjs`: a refusal case: exit 1, the line, no call of `gh`, `dropRow`, `breakTest`. The `make` helper gives `current` by default.
- `flow-copies.test.mjs`: a fixture state folder (`WISHEM_STATE_DIR` or the `stateDir` option) with `flow-main` linked to `flow-main-B`, `flow-main-A`, `main/tree/x/old/land.mjs`, a copy at depth 8 (not found), a copy in `node_modules` (not found), a link to a copy folder (not followed), and a folder with mode `000` (skipped; skip the case when the process runs as root). `check` is a fake. Cases: roles, order, summary line, `flowScriptsLine` for each state text, no `flow-main` (throws), the CLI `--line`, a bad argument (exit 2), no state folder (exit 1).
- `lead-resume-extra.test.mjs`: the block holds one line that starts with `FLOW SCRIPTS:` after the mail line, with a fixture `flow-main`; with no `flow-main`, the block holds `(flow scripts: not read:` and the work lines.
- `lead-card.test.mjs`: the guard test of D5.
