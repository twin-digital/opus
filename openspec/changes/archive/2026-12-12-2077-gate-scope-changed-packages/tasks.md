# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or calls GitHub. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. The empty changeset `.changeset/2077-00-plan.md` of the plan commit covers the change (no package); add no changeset.

## Task 1: The lock file scope of the gate

Read: design.md "Context", D1, D2, D3, "Interfaces", "Examples", "Tests and fixtures"; spec `wishem/flow/gate-scope` (all requirements)

Files: `check-change.mjs`, `check-change.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` ("check-change.mjs"), `nodejs/wishem/docs/flow/briefs-and-reviews.md` (the item about the checks of a change)
Interfaces: produces `lockScope(io, packages, mergeBase, commit)`; `classify` gets the argument `commit`.

- [x] 1.1 Add `world.locks` to the fake git of `check-change.test.mjs`, and write the cases of design.md "Tests and fixtures", with the case of 4 documentation files and the lock file. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/check-change.test.mjs`.
- [x] 1.2 Add `lockScope` (D1) and call it from `classify` (D2). Verify with the command of 1.1, and with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/review-gate.test.mjs`.
- [x] 1.3 Probe: write a small script in `.superpowers/` of the worktree that calls `lockScope` with a real `git` (`spawnSync`) and `discoverPackages` for PR #2066 and PR #1998. Both PRs can be open: run `git fetch origin pull/2066/head pull/1998/head`. For each head, the merge base is `git merge-base <head> origin/main`. Use the merge commit on `origin/main` only when the PR is merged. Record in the report that each scope names only the importers of that change.
- [x] 1.4 Change `scripts.md` and `briefs-and-reviews.md` (D3). Run Prettier on each changed file.
