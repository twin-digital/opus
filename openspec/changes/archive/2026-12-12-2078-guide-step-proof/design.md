# Design

## Context

- `review-gate.mjs` (`nodejs/wishem/docs/flow-scripts/`) has the function `checkGuide`. It reads the result file (default `.superpowers/guide-run.txt`, or `--guide <path>`), the line `Commit: <sha>`, and one line `Step <n>: pass|changed|fail [<rest>]` for each numbered step of "The test guide" of `design.md`. It returns the first problem, or the note `<n> steps, <c> changed`. It reads no proof.
- The checks of `review-gate.mjs` use an `io` object. The tests replace it (`make` in `review-gate.test.mjs` gives a map of files to `read`).
- The steps of "The test guide" have no UI marker. The rules of the test guide are in `docs/flow/briefs-and-reviews.md` and `openspec/config.yaml`.
- `.superpowers/` is git-ignored. The result file and each proof stay in the worktree of the gate runner, and `review-gate.mjs` runs in that worktree.
- The gate runner follows `docs/flow/agents/gate-runner.md` (steps 2 and 3 write the result file).

## Goals / Non-Goals

**Goals:**

- A `pass` or `changed` result needs a file that shows the run of the step.
- The gate runner has a hard rule: no result for a step that did not run.

**Non-Goals:**

- A check by script that the proof shows the expected result. The final reviewer reads the proofs (`agents/final-review.md`).
- A time check of the proof against the `Commit:` line.
- The refusal of `pkill -f` (item 2 of #2078, moved to #2031).

## Decisions

### D1: The proof field

A result line is `Step <n>: <result>` and then fields separated by `|`. The text after the result is split on `|`, and each field is trimmed. A field that starts with `proof:` is the proof field; its path is the rest of the field, trimmed. The order of the fields is free. The gate runner writes:

- `Step <n>: pass | proof: <path> [| <note>]`
- `Step <n>: changed | proof: <path> | <what changed in the text>`
- `Step <n>: fail | <the real result>`

A path cannot hold `|`. A field `proof:` with an empty path counts as no proof.

### D2: Each passed or changed step needs a proof

Each step with `pass` or `changed` needs a proof, not only a UI step. The issue asks for a proof of each UI step. The test guide has no UI marker, so `review-gate.mjs` cannot find the UI steps. A marker needs a rule in `openspec/config.yaml`, which is outside the paths of this change. The proof of a UI step is a screenshot (`.png`) or a log. The proof of each other step is a log of the command output. The script does not check the file type.

Alternative: a marker `(UI)` on a step of "The test guide", and a proof only for the marked steps. Rejected: it needs a change of `openspec/config.yaml`, and a step with no marker could still get `pass` with no run.

### D3: The check of a proof

`checkGuide` checks the steps in their order, and returns the first problem:

1. no result line: `no result line for step <n>` (as now);
2. `fail`: `step <n> failed <rest>` (as now; no proof needed). The text `<rest>` is the rest of the line as written, with the proof field when it has one;
3. no proof field, or an empty path: `step <n> has no proof`;
4. `io.size(path)` is `undefined`: `step <n> proof <path> does not exist`;
5. `io.size(path)` is `0`: `step <n> proof <path> is empty`.

The path is used as written: a relative path is relative to the current folder, which is the root of the worktree. The default `io.size` is the new export `fileSize`. It uses `statSync(path, { throwIfNoEntry: false })` and gives `undefined` when the path is not a regular file (a folder is not a proof).

### D4: The steps of the gate runner

Steps 2 and 3 of `gate-runner.md` change, and step 5 of `final-review.md` changes:

- Step 2: for each step, write the output of its commands to `.superpowers/guide-proof/step-<n>.log`, or, when a command of the step makes a screenshot, save it as `.superpowers/guide-proof/step-<n>.png`. The gate runner has no browser tool.
- Step 3: write the proof field of each `pass` and `changed` line. A hard rule: never write `pass` or `changed` for a step that you did not run. A step that you cannot run gets `Step <n>: fail | not run: <reason>`.
- The report of the gate runner names the folder `.superpowers/guide-proof/`.
- `final-review.md` step 5: read the proof file of each step of the result file. A proof that does not show the result of its step is a finding of the grade Important.

## Interfaces

The `io` object of `gate(argv, overrides)` in `review-gate.mjs` gets the function `size`. Its default is the new export `fileSize`. No other export changes.

```js
/** Returns the size in bytes of a regular file, or undefined when the path is not a regular file. */
export const fileSize = (path) => number | undefined

// io.size, default fileSize
size: (path) => number | undefined
```

## Examples

```console
$ node nodejs/wishem/docs/flow-scripts/review-gate.mjs 2057-x --receipt /w/r.json
PASS tasks
PASS changesets
PASS receipt
FAIL guide: step 5 has no proof
PASS git status
GATE fail: 1 check
```

```text
Commit: 3f2a9c0d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a39
Step 1: pass | proof: .superpowers/guide-proof/step-1.log
Step 2: changed | proof: .superpowers/guide-proof/step-2.png | the URL needs the port of the run
Step 3: fail | not run: no Godot binary
```

## Risks / Trade-offs

- [A proof file can hold any text, so a gate runner can still write a false proof.] → The hard rule in `gate-runner.md`, and the final reviewer reads each proof file (`agents/final-review.md`, step 5). A proof that does not show its result is an Important finding.
- [Change #2067 also changes `review-gate.test.mjs`.] → The parts are different tests. The change that merges second merges `main` and keeps both sets of tests.
- [A gate run that started before the merge writes a result file with no proofs.] → The gate fails with `has no proof`. A new gate runner does the steps again (see Migration Plan).

## Migration Plan

The new rule applies to each gate run after the merge. A result file of an older gate run fails the check `guide`. The lead agent starts a new gate runner for that change. Rollback: revert the merge commit.

## Package Impact

No package changes. `nodejs/wishem/docs/` is in no package. The change has one empty changeset (`.changeset/2078-00-plan.md`).

## Open Bug issues

No open issue of the type `Bug` touches `review-gate.mjs` or the gate runner. #2031 (Task) adds the Bash hook of a subagent, and it holds item 2 of #2078. #2067 (Feature) changes `review-gate.test.mjs` (see Risks).

## The test guide

Each result is the result after the change. Run each step from the root of the worktree of the change. Each step writes the file `.superpowers/g2078/run.txt` and then runs this command, named `GATE`:

```sh
WISHEM_STATE_DIR=.superpowers/g2078/state node nodejs/wishem/docs/flow-scripts/review-gate.mjs 2078-guide-step-proof --receipt .superpowers/g2078/none.json --guide .superpowers/g2078/run.txt | grep ' guide'
```

`WISHEM_STATE_DIR` keeps the gate record out of the real state folder. Only the line of the check `guide` matters; the other checks can fail.

1. Run `mkdir -p .superpowers/g2078/state && printf 'Commit: %s\nStep 1: pass\nStep 2: pass\nStep 3: pass\nStep 4: pass\nStep 5: pass\n' "$(git rev-parse HEAD)" > .superpowers/g2078/run.txt`, then `GATE`. Result: `FAIL guide: step 1 has no proof`.
2. Run `printf 'Commit: %s\nStep 1: pass | proof: .superpowers/g2078/missing.log\n' "$(git rev-parse HEAD)" > .superpowers/g2078/run.txt`, then `GATE`. Result: `FAIL guide: step 1 proof .superpowers/g2078/missing.log does not exist`.
3. Run `: > .superpowers/g2078/empty.log && printf 'Commit: %s\nStep 1: pass | proof: .superpowers/g2078/empty.log\n' "$(git rev-parse HEAD)" > .superpowers/g2078/run.txt`, then `GATE`. Result: `FAIL guide: step 1 proof .superpowers/g2078/empty.log is empty`.
4. Run `echo ok > .superpowers/g2078/p.log && P='| proof: .superpowers/g2078/p.log' && printf 'Commit: %s\nStep 1: pass %s\nStep 2: changed %s | a new port\nStep 3: pass %s\nStep 4: pass %s\nStep 5: pass %s\n' "$(git rev-parse HEAD)" "$P" "$P" "$P" "$P" "$P" > .superpowers/g2078/run.txt`, then `GATE`. Result: `PASS guide: 5 steps, 1 changed`.
5. Run `P='| proof: .superpowers/g2078/p.log' && printf 'Commit: %s\nStep 1: pass %s\nStep 2: pass %s\nStep 3: pass %s\nStep 4: pass %s\nStep 5: fail | not run: no binary\n' "$(git rev-parse HEAD)" "$P" "$P" "$P" "$P" > .superpowers/g2078/run.txt`, then `GATE`. Result: `FAIL guide: step 5 failed | not run: no binary`.

The automated tests of `review-gate.test.mjs` do each step (see "Tests and fixtures").

## Tests and fixtures

All tests use `node --test` and the injected `io` of `review-gate.test.mjs`. No test reads the real state folder.

- `make` gets `size: (path) => files[path]?.length` (`undefined` for a path that is not in the map). The fixture `GUIDE` gets a proof field on each line, and the map gets the proof files with text, Two tests need a change of their own: give the proof field to the pass lines of the inline file of the test `fails for a guide step with no result line` (line 141), and replace the whole `Step 3` line of `GUIDE` in the failed-step assert (line 143). Each other test that passes now still passes.
- New tests: a `pass` line with no proof fails (`step 1 has no proof`); a `changed` line with no proof fails; a field `proof:` with an empty path fails as no proof; a proof path that is not in the map fails (`does not exist`); a proof file of 0 bytes fails (`is empty`); a `fail` line with no proof fails with `step <n> failed | <rest>`; the proof field after the note (`changed | <note> | proof: <path>`) passes; an absolute proof path passes; `fileSize` gives `undefined` for a folder and for a missing path, and the byte count for a file in a temporary folder (`mkdtempSync(join(tmpdir(), 'review-gate-test-'))`, removed with `rmSync` after the test).

**Margins.** No test has a wait or a real process. Run `review-gate.test.mjs` 5 times in one `heavy.mjs` call; the 5 runs pass.
