# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or calls GitHub. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`). The empty changeset `.changeset/2078-00-plan.md` of the plan commit covers the change (no package); add no changeset.

## Task 1: review-gate.mjs checks the proof of each step

Read: design.md "Context", D1, D2, D3, "Interfaces", "Tests and fixtures"; spec `wishem/flow/guide-run` "A passed or changed step names its proof", "A proof is a file that exists and is not empty", "A failed step needs no proof"

Files: `review-gate.mjs`, `review-gate.test.mjs`
Interfaces: produces `fileSize(path)`, the `io.size` override, and the `FAIL guide` texts of D3.

- [ ] 1.1 In `review-gate.test.mjs`, add `size` to `make` and the proof fields and proof files to the fixture `GUIDE` (design.md "Tests and fixtures"). Add the new tests of "Tests and fixtures", and show the failing run.
- [ ] 1.2 In `review-gate.mjs`, add `fileSize` and the default `io.size`, parse the proof field (D1), and check it in `checkGuide` in the order of D3. Change the header comment of the guide check to the format of D1 and the proof rule. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/review-gate.test.mjs`.
- [ ] 1.3 Run the test file 5 times in one `heavy.mjs` call (for example `node nodejs/wishem/docs/flow-scripts/heavy.mjs sh -c 'for i in 1 2 3 4 5; do node --test nodejs/wishem/docs/flow-scripts/review-gate.test.mjs || exit 1; done'`), and verify that the 5 runs pass.

## Task 2: The gate runner writes a proof for each step

Read: design.md D1, D2, D3, D4, "Examples", "The test guide"; spec `wishem/flow/guide-run` "The gate runner writes a result only for a step that it ran"

Files: `nodejs/wishem/docs/flow/agents/gate-runner.md`, `nodejs/wishem/docs/flow/agents/final-review.md`, `nodejs/wishem/docs/flow/scripts.md` (the item `review-gate.mjs`), `nodejs/wishem/docs/flow/briefs-and-reviews.md` (section "The gate before the final review")
Interfaces: consumes the line format of D1 and the texts of D3 from Task 1.

- [ ] 2.1 In `gate-runner.md`, change steps 2 and 3 as D4 says: the proof files under `.superpowers/guide-proof/`, the proof field of each `pass` and `changed` line, the hard rule (never `pass` or `changed` for a step that did not run; `fail | not run: <reason>`), and the folder of the proofs in the report. Verify with `node nodejs/wishem/docs/flow-scripts/agents.mjs nodejs/wishem/docs/flow/agents > /dev/null` (exit code 0).
- [ ] 2.2 In `scripts.md`, change the text of the check `guide` of `review-gate.mjs`: the line format of D1 and the three failures of D3. In `briefs-and-reviews.md`, change the paragraph of the checks of `review-gate.mjs`: each `pass` and `changed` line names a proof file that exists and is not empty. Verify that `grep -n 'proof' nodejs/wishem/docs/flow/scripts.md nodejs/wishem/docs/flow/briefs-and-reviews.md nodejs/wishem/docs/flow/agents/gate-runner.md` shows the new text in each of the three files.
- [ ] 2.3 In `final-review.md` step 5, add: read the proof file of each step of the result file. A proof that does not show the result of its step is a finding of the grade Important. Verify with `node nodejs/wishem/docs/flow-scripts/agents.mjs nodejs/wishem/docs/flow/agents > /dev/null` (exit code 0) and `grep -n 'proof' nodejs/wishem/docs/flow/agents/final-review.md`.
- [ ] 2.4 Do the steps of design.md "The test guide" in the worktree after Task 1, and verify that each step gives its result.
