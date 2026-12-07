# Ledger of #952 (apply)

Plan: `openspec/changes/952-task-guide/tasks.md`. Branch `952-task-guide`. Start c1361133. The merge of `origin/main` (1dc95f4d) is a no-op.

## Pre-flight scan

| Tasks        | Shared file or interface                                                     | Result                |
| ------------ | ---------------------------------------------------------------------------- | --------------------- |
| T1 / T2      | the rule of D1; T2 fixtures use `import { task }`                            | Order T1 then T2. OK. |
| T1 / T3      | the rule and the globals; the `ts` example of `tasks`                        | Order T1 then T3. OK. |
| T2 / T3      | `sidecar.secrets`; `guide/sidecars.md` (T2), `src/guide-topics.test.ts` (T3) | Sequential. OK.       |
| T1 / T2 / T3 | `agent/README.md`, one changeset each                                        | Sequential edits. OK. |
| T1           | limits 20 + 10 + 10 s < 60 s                                                 | OK.                   |
| T2           | spec scenario "The secrets of a sidecar" has no test in 2.1                  | Ruling R1.            |
| T3           | limits sum 290 s < 360 s; hook 75 s > 50 s                                   | OK.                   |

- Ruling R1: T2 adds a test of the scenario "The secrets of a sidecar" in `src/guide-topics.test.ts`. Reason: each spec scenario needs a test. Cost if wrong: one small test to move.
- Note: `read-pack.mjs --task <n>` cannot place the parts of the `Read:` lines of this plan (exit 1). The briefs give an explicit `read-many.mjs` line.

## Tasks

- T1: BASE c1361133. Implementer started.
- T1: implementer bfd735d3 DONE_WITH_CONCERNS (report .superpowers/T1-report.txt). Review started.
- T1: review .superpowers/T1-review.txt: spec PASS, quality PASS, 2 Minor (triage). Note for T3: a block-bodied task with a wrong prop gives TS2345, an expression body TS2322.
  Task 1: complete (commits c136113..bfd735d, review clean, 2 Minor triaged)
- T2: BASE dabf7545. Implementer ddd5fff4 DONE (report .superpowers/T2-report.txt). Review waits for the resource check.
- T2: review .superpowers/T2-review.txt: spec PASS, T2-I1 + 2 Minor. Fix round 1 started (all three).
- T2: fixer 3295454a (report .superpowers/T2-fix-report.txt); re-review .superpowers/T2-re-review.txt: all fixed, Findings: 0.
  Task 2: complete (commits dabf754..3295454, review clean after 1 fix round)
- T3: BASE f768d07a. Implementer started.
- T3: implementer 399bc07e..8dc3f415 DONE_WITH_CONCERNS (report .superpowers/T3-report.txt; concern: the manual guide step 2 may race on the second reload of Keyed). Review waits for the resource check.
- T3: review .superpowers/T3-review.txt: spec PASS, quality PASS, 5 Minor. T3-M1 (plan and manual guide step 2 wait only for the Fetcher reload) escalated to the lead. Fix round 1 started for M2-M5.
- T3: fixer 342d85d9 (report .superpowers/T3-fix-report.txt); re-review .superpowers/T3-re-review.txt: M2-M5 fixed, Findings: 0.
  Task 3: complete (commits f768d07..342d85d, review clean after 1 fix round; T3-M1 escalated)
- After T3: `test:ui` of `workbench-archive` on Node.js 26, by file (godot.ui.test.ts not run: no Godot work): 13 files pass, 0 fail. origin/main moved to 38d984a0 after Task 3; not merged (no task left).

Ruling: R1 (.agent/wishem/reports/952/952-gate-rulings.txt): step 7 of the test guide is an unnumbered owner paragraph. No agent runs it. The pull request body states that.
Ruling R1 (952-gate2): gate passed in a lighter form; workbench-app test:ui done in parts at 2d794d5e, see reports/952/gate3/ui-summary.txt.
Ruling: R1 (.agent/wishem/reports/952/952-final-rulings.txt): F-I1 is fixed in this change with the exception of `changed`, the cycle text, and test lines. The rest of the chain text stays with #1358.
Ruling: R2 (.agent/wishem/reports/952/952-final-rulings.txt): F-M1 (three facts of a chain), F-M2, and F-M3 are fixed in the final fix wave. No follow-up issue.

- Final fix wave: 54cc0058. Scoped re-review: READY, 3 Minor wording findings, recorded in a comment on #1358.
  Ruling: R3 (.agent/wishem/reports/952/952-final-rulings.txt): one scoped re-review and the CI of the pull request cover the fix wave. No new receipt, unless `main` is merged into the branch.
- Finish: `origin/main` is not merged. The state of `finish-change.mjs` marks the step `merge` as done.
