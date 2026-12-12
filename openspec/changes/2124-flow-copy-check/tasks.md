# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder, and no assertion depends on the real `origin/main`. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`), including `tools/`. The empty changeset `.changeset/2124-00-plan.md` of the plan commit covers the change (no package); add no changeset.

Sublead runs: Task 1; then Tasks 2 and 3; then Task 4; then Task 5.

## Task 1: The copy check

Read: design.md "Context", D1, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/flow-copies` "The check of a copy of the flow scripts", "The command of the copy check"

Files: `copy-check.mjs` (new), `copy-check.test.mjs` (new)
Interfaces: produces `FLOW_SCRIPTS`, `checkCopy`, `reasonOf`; consumes `STATE_DIR` (`state-dir.mjs`) and `isMain` (`main-guard.mjs`).

- [ ] 1.1 Write `copy-check.test.mjs` (design.md "Tests and fixtures", the fixture repository and each case). Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/copy-check.test.mjs`.
- [ ] 1.2 Add `copy-check.mjs` with the functions and the CLI of D1 and "Interfaces", and a usage comment at the top. Verify with the command of 1.1.

## Task 2: land.mjs and after-merge.mjs refuse an old copy

Read: design.md "Context", D2, "Interfaces", "Examples", "Tests and fixtures"; spec `wishem/flow/flow-copies` "land.mjs refuses an old copy", "after-merge.mjs refuses an old copy"

Files: `land.mjs`, `land.test.mjs`, `after-merge.mjs`, `after-merge.test.mjs`
Interfaces: consumes `checkCopy` and `reasonOf` (Task 1); produces the dependency `copyCheck` of `land` and `afterMerge`.

- [ ] 2.1 Add `copyCheck` (state `current`) to the `make` helper of both test files, and write the refusal cases of "Tests and fixtures" (`old` and `unknown` for `land`, `old` for `afterMerge`). Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/land.test.mjs nodejs/wishem/docs/flow-scripts/after-merge.test.mjs`.
- [ ] 2.2 Add the dependency `copyCheck` and the refusal of D2 to `land.mjs` and `after-merge.mjs`, and one line about it to the usage comment of each. Verify with the command of 2.1.

## Task 3: The list of the copies

Read: design.md "Context", D3, D4, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/flow-copies` "The list of the copies in the state folder", "The line of the flow scripts in the resume block"

Files: `flow-copies.mjs` (new), `flow-copies.test.mjs` (new)
Interfaces: consumes `checkCopy`, `FLOW_SCRIPTS` (Task 1), `STATE_DIR` and `requireStateDir` (`state-dir.mjs`); produces `findCopies`, `listCopies`, `flowScriptsLine`.

- [ ] 3.1 Write `flow-copies.test.mjs` (design.md "Tests and fixtures", the fixture state folder and each case). Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/flow-copies.test.mjs`.
- [ ] 3.2 Add `flow-copies.mjs` with the functions and the CLI of D3 and D4, and a usage comment at the top. Verify with the command of 3.1.

## Task 4: The line of the flow scripts in the resume block

Read: design.md D4, "Tests and fixtures"; spec `wishem/flow/flow-copies` "The line of the flow scripts in the resume block"

Files: `lead-resume-extra.mjs`, `lead-resume-extra.test.mjs`
Interfaces: consumes `flowScriptsLine` (Task 3).

- [ ] 4.1 Write the two cases of "Tests and fixtures" in `lead-resume-extra.test.mjs`. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-resume-extra.test.mjs`.
- [ ] 4.2 Add the line of D4 to `leadExtra()`, after the mail line, with the caught fault line. Change the comment at the top. Verify with the command of 4.1.

## Task 5: The documents and the guard test

Read: design.md "Context", D2, D3, D4, D5, "Examples"; spec `wishem/flow/flow-copies` "land.mjs refuses an old copy", "The list of the copies in the state folder", "The line of the flow scripts in the resume block"

Files: `lead-card.test.mjs`, `nodejs/wishem/docs/flow/lead-card.md`, `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow/starting-the-lead.md`

- [ ] 5.1 Write the guard test of D5 in `lead-card.test.mjs`. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`.
- [ ] 5.2 Change the three documents as D5 says. Keep the lead card short: add at most 3 lines. Verify with the command of 5.1, and with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/copy-check.test.mjs nodejs/wishem/docs/flow-scripts/flow-copies.test.mjs nodejs/wishem/docs/flow-scripts/land.test.mjs nodejs/wishem/docs/flow-scripts/after-merge.test.mjs nodejs/wishem/docs/flow-scripts/lead-resume-extra.test.mjs`.
