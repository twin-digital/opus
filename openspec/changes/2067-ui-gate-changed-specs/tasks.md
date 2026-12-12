# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or calls GitHub. Run no `test:ui` and no Playwright unless the brief gives a UI run. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`). The empty changeset `.changeset/2067-00-plan.md` of the plan commit covers the change (no package). Task 1 adds the empty changeset `2067-01`.

## Task 1: The UI selection and the UI map

Read: design.md "Context", D1, D2, "Interfaces", "Tests and fixtures"; spec `wishem/flow/ui-gate` "The UI selection gives one result for each UI package", "Text, unit test, and screenshot files select nothing", "A file of the UI map selects the specs of its entry", "A spec and its support files select the specs that they hold", "Each other file of a UI package selects all its specs", "The UI map is complete and current"

Files: `ui-select.mjs`, `ui-select.test.mjs`
Interfaces: produces `SPEC_LEVEL`, `UI_MAP`, `selectUi(packages, files, root)`, `specFiles(root, dir)`.

- [x] 1.1 Write `ui-select.test.mjs` with the fixture cases of design.md "Tests and fixtures" (one test for each rule and each scenario of the spec, with a deleted spec file that selects nothing), and show the failing run.
- [x] 1.2 Add `ui-select.mjs` with `selectUi` and `specFiles` (D2). Use `discoverPackages` of `check-change.mjs` for the packages in the tests. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/ui-select.test.mjs`.
- [x] 1.3 Write `UI_MAP` (D1): one entry for each Playwright project of `nodejs/wishem/workbench-app/playwright.config.ts` (the `name` is the project name, the `specs` are its `testMatch` files) and one entry for `pixi-page`. For each entry, read its specs and list the source files and folders that they exercise. Keep a source out when it is not clear. Add the tests of the real map (each spec in an entry, each path exists). Verify with the command of 1.2.

## Task 2: The gate runs the selected UI specs

Read: design.md "Context", D3, D4, "Interfaces", "Examples", "Examples", "Tests and fixtures", "The test guide"; spec `wishem/flow/ui-gate` "The gate makes UI parts only from the selection", "A list of specs runs in parts of at most 7 files", "The option --ui-all selects all specs", "The receipt records the UI selection", "The receipt check needs the parts of the selection"

Files: `check-change.mjs`, `check-change.test.mjs`, `review-gate.test.mjs`, `heavy.mjs` (header comment and refusal text only), `heavy.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` ("check-change.mjs")
Interfaces: consumes `selectUi` of Task 1; produces `UI_SPECS_PER_PART`, `uiParts(name, selection)`, the receipt field `ui`, the options `--ui-all` and `--ui-only`.

- [x] 2.1 Write the cases of `check-change.test.mjs` and `review-gate.test.mjs` of design.md "Tests and fixtures", and show the failing run.
- [x] 2.2 Change `check-change.mjs`: `uiParts` (D3), the selection in `planParts` with the `CHECK ui` lines, `--ui-all`, `--ui-only`, `FORMAT` 3, the receipt field `ui`, and the UI rule of `checkKind` (D4). Keep each other need as it is. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/check-change.test.mjs nodejs/wishem/docs/flow-scripts/review-gate.test.mjs`.
- [x] 2.3 In `heavy.mjs`, change the header comment and the refusal text: a full UI run is only for `check-change.mjs` (the gate and the sweep). Update the assertion of the text in `heavy.test.mjs`. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/heavy.test.mjs`.
- [x] 2.4 In `scripts.md` "check-change.mjs": the usage line with `--ui-all` and `--ui-only`; the items **Parts** and **Full `test:ui`** with the selection (the selection rules, the `CHECK ui` lines, the list parts of 7 files); a new item **UI selection** that names `ui-select.mjs`, `UI_MAP`, and the map test; the receipt field `ui` and the rule of `verify` (D4).

## Task 3: The UI sweep script

Read: design.md "Context", D5, D6, D7, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures", "The test guide"; spec `wishem/flow/ui-sweep` (all requirements)

Files: `ui-sweep.mjs`, `ui-sweep.test.mjs`, `mail-lib.mjs`, `mail.test.mjs`, `mail.mjs` (usage line), `nodejs/wishem/docs/flow/scripts.md` (new section "ui-sweep.mjs")
Interfaces: consumes `--ui-all`, `--ui-only`, the receipt of Task 2, `failedTests` of `main-health.mjs`, `execGh` of `rate-limit.mjs`, `send` of `mail-lib.mjs`; produces `ui-sweep.mjs` (`start`, `run`, `bug`, `status`), `<state>/ui-sweep.csv`.

- [x] 3.1 Add the sender `sweep` to `SENDERS` of `mail-lib.mjs` with a test in `mail.test.mjs`. Show the failing run first. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/mail.test.mjs`.
- [x] 3.2 Write `ui-sweep.test.mjs` with the cases of design.md "Tests and fixtures" (an injected `io`, no real process, no GitHub), and show the failing run.
- [x] 3.3 Add `ui-sweep.mjs` (D5, D6, D7). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/ui-sweep.test.mjs`.
- [x] 3.4 In `scripts.md`, add the section "ui-sweep.mjs": the commands, the worktree, the lock, the run log folder, the variables `WISHEM_REPO`, `WISHEM_SWEEP_WORKTREE`, and `WISHEM_SWEEP_NO_GITHUB`, the columns of `ui-sweep.csv`, the three results, the bug, and the mail.

## Task 4: The flow documents

Read: design.md D3, D5, D7, D8, "Migration Plan"; spec `wishem/flow/ui-sweep` "The lead agent starts a sweep every 2 hours", "The sweep mails the lead agent", "The lead agent puts the bug first and starts a fixer"

Files: `nodejs/wishem/docs/autonomous-flow.md`, `nodejs/wishem/docs/flow/briefs-and-reviews.md`, `nodejs/wishem/docs/flow/lead-card.md`, `nodejs/wishem/docs/flow/concierge.md`, `nodejs/wishem/docs/flow/agents/gate-runner.md`, `nodejs/wishem/docs/flow/agents/final-review.md`, `nodejs/wishem/docs/flow/agents/implementer.md`, `lead-card.test.mjs` (only when a test needs it)

- [ ] 4.1 `gate-runner.md` step 5 and `briefs-and-reviews.md` (the gate runner paragraph and the items of the checks and **Full `test:ui`**): the gate runs the UI specs of the selection; `--ui-all` when the brief asks for it. `final-review.md` step 8: the receipt holds the UI parts of the selection of `verify`. `implementer.md`: the narrow run rule names the sweep as a second caller of a full run.
- [ ] 4.2 `autonomous-flow.md`: the gate item of "How a change is made" (the selection); the rule of each issue (line 59): `Each issue has the type, the label app:wishem, and one milestone. A bug of ui-sweep.mjs has no milestone: it runs in each state of a milestone, and no pause holds it.`; a new item **The UI sweep** in "The slots and the state of `main`" (the due item, `ui-sweep.mjs start` from `flow-main`, the log, the bug first and the fixer at once, the sweep counts as one UI run of `caps.uiRuns`). `lead-card.md`: the `request` mail from `sweep` and the rule "bug first, fixer next".
- [ ] 4.3 `concierge.md`: a section "The due item ui-sweep" with the full text of `control/due/ui-sweep.md` (front matter `id: ui-sweep`, `every: 2h`, `on: true`; body: run `node "$(readlink -f <state>/flow-main)/nodejs/wishem/docs/flow-scripts/ui-sweep.mjs" start`, then `due.mjs done ui-sweep`). Verify the links and the lead card with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`.
