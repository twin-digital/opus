# Briefs and reviews

Read this file before you write the brief of a planner, an implementer, or a reviewer, or before you start a review, once for each session and again after each compact.

## The steps that a person does

A test of one requirement does not find a fault that needs two features in a sequence. The first test guide found such a fault after each review and each break-test: a hand edit of a file was not followed after the process wrote that file.

- The design of a change that adds or changes a thing that a person can use or see has a section "The test guide". It gives the steps that a person does to see the change work, with real processes and real files, as exact commands and their results. The steps join the change with the features that it meets: a write and then a hand edit, a stop and then a start, an input through the link and then the file on the disk.
- The gate runner does these steps on the branch before the final review, and records the real result of each step (see [The gate before the final review](#the-gate-before-the-final-review)). The final reviewer does only the steps that the result file marks as `changed`, and each step that it does not trust. A step that does not give its result is a finding of the grade Important or higher.
- Each step of the test guide that a program can do is also an automated test of the change, in the package of the change (a test with real processes, or a Playwright test, or a script such as `docs/milestones/a4-workbench/page-driver.mjs`). Reason: four bug fixes of the A3 period (#624, #642, #652, #657) were faults of two features in a sequence that only a test guide or a break-test found, after the merge. A test in CI finds such a fault in the next change.
- An automated test with real processes or a browser keeps a margin. Each time limit is at least 3 times the expected time. Each wait has its own limit, and that limit is less than the test timeout. A test with real processes leaves no process behind, on a pass or on a failure: it kills each process that it knows, or its process group. The agents `implementer` and `fixer` and each review agent hold this rule (see [The custom agents of the roles](#the-custom-agents-of-the-roles)), and each review checks it. Reason: the two flakes of 2026-11-28 (#767 and #628 Task 4) came from tight limits (#798).
- **Five runs, two of them under load.** Before the review of its task, the implementer runs each new or changed test with real processes or a browser 5 times: 3 plain runs, and 2 runs with `under-load.mjs`, which keeps one of each 4 CPUs busy during the run (`node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`). A test that fails one time is not done: the implementer finds the cause. The report gives the result line of each of the 5 runs. The task reviewer checks that the report has them. The agents `implementer` and `fixer` hold this rule. The owner decided this on 2026-12-07. Reason: about 38 of the 53 `Bug` issues of 2026-12-03 to 2026-12-07 are tests of this flow that fail under load or by a race.
- A test of a signal or of an event during a start holds the start at a known point, and sends the signal or the event at that point. The hold point is an option or an environment variable that only the test sets. A delay or a poll is not a hold point. Reason: the test of a signal during the start of #543 Task 3 sent the signal after a poll of 20 milliseconds, so the signal arrived after the start and the test did not test the start.
- A test of a step that restores a state (a step back, a rewind, a reload) uses a history in which each restored value is different from the current value. Reason: the test of a step back while a construct runs had only ticks that ran, so it could not find that the step back restored `running` `false` (#816, found by the review of the milestone A4).
- When the implementer writes a test of real processes after its code, the implementer breaks the code on purpose, shows that the test fails, and then restores the code. The report gives the failing run. Reason: #543 Task 2 and Task 3 wrote such tests after the code, and one of them could not fail (see the hold point above).
- The test guide of the milestone uses these sections.

## The gate before the final review

The owner decided on 2026-12-07 that a mechanical gate and a sonnet run of the test guide come before the opus final review (process review of 2026-12-07, R3). Reason: about half of the Critical and Important findings of 19 final reviews were mechanical: no changeset for a package or its dependents, a step of the test guide that does not give its result, a check of a dependent that fails, and task boxes that are not checked.

When the tasks of a change are done, the lead agent starts one **gate runner** (the custom agent `gate-runner`, sonnet) in the worktree of the change. The brief gives the change. The file [`agents/gate-runner.md`](agents/gate-runner.md) holds its steps, in their order: the changesets and the task boxes, each step of the test guide with real processes, the result file `.superpowers/guide-run.txt`, the push, `review-gate.mjs <change> --fast` (a failure stops the gate before the first test part), `check-change.mjs run --ui` (the UI specs of the selection), and `review-gate.mjs`.

The gate runner corrects only changesets, task boxes, and the text of the test guide. It reports each other failure, and the lead agent starts a fixer. After the fixer, a new gate runner does the steps again.

`review-gate.mjs` checks: each task box is checked (`SKIP` for the change `<issue>-fix` when no folder `openspec/changes/<issue>-*` exists); the new changesets name each package with a changed file that is not `.md` and each dependent, a package with only changed `.md` files needs one new changeset (an empty one counts, as in `changeset status`), and each name is a package of the workspace; the receipt is valid for the whole change with `--need build,typecheck,lint,test,ui`; the result file has a line for each numbered step of the test guide, no step failed, each `pass` and `changed` line names a proof file that exists and is not empty, and no code changed after the run of the guide; the worktree is clean. Its last line is `GATE pass` or `GATE fail: <n> checks`. It writes the result, with the head commit and the worktree, as the gate record `reports/<number of the change>/gate.json` of the state folder. The file holds only the newest record.

The final review starts only after `GATE pass`. The dispatch hook refuses the start of the agent `final-review` when the gate record is not `pass` for the head commit of the worktree (gate G1, see [The ruling gates](rulings.md#the-ruling-gates)). The description of the call starts with `#<change>`, for example `#1556 final review`. The brief of the final reviewer gives the receipt and the result file. The final reviewer runs `review-gate.mjs` itself as its first step, and stops with one line when the output is not `GATE pass`. The file [`agents/final-review.md`](agents/final-review.md) holds its steps.

## Reviews

- A change with two or more tasks has a review of each task and one final review of the full branch.
- The task reviewer checks each task that adds a command, or that adds a read or a write of a store. The diff of the task edits the row of the container table and the alt text of the container diagram in `docs/architecture/README.md` that the task names. A row or an alt text that the task names and does not edit, or a command or a store access with no named row, is a finding of the grade Important.
- The final reviewer compares the runtime units that the change adds or changes with the container diagram and its table, and runs `node nodejs/wishem/docs/architecture/render.mjs --check`. The check replaces the comparison of the imports by hand. A package, a process, or a relationship that the document does not show is a finding of the grade Important. Reason: the change that added the clock package did not add it to the document, and a milestone with two changes has no review of the full milestone that would find it.
- The checks of a change include each package that depends on a changed package, and not only the changed packages, with the tests of these packages: `build typecheck test` with the turbo filter `...<package>` (the package and its dependents). The gate runner runs them with `check-change.mjs run --ui`, and the final reviewer uses the receipt. Reason: a change of a library package can break the types of a package that imports it (see #663), and a test of a dependent can fail in CI when only the type check ran (a test of `update` failed on #773). A change of `pnpm-lock.yaml` adds the packages of the importer blocks that it changes, or all packages in the cases that `flow/scripts.md` lists.
- The checks also include the UI specs of the UI selection (see [`flow/scripts.md`](scripts.md#check-changemjs)): the gate runs `test:ui` only for these specs. The selection holds each UI spec file that the change adds or edits, and each spec that imports a changed helper file of `tests/`. A changed file of `src/` of a package with `test:ui` selects all specs of the package. It also selects all specs of each package with `test:ui` that depends on that package, directly or through other packages. A changed file of a package that the style guide imports selects `style-guide.spec.ts`. No brief asks for `--ui-all`. The browser tests run in the Docker image of the `scripts/browser-server.ts` of the package, and the Godot tests run Godot in Docker. A container with no browser or no Godot is not a reason to skip them. A local `test:ui` compares no screenshot (it has no `CI` variable). The pull request checks compare the screenshots. Take a new or changed baseline from the failed CI run with `node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs <run-id>`, look at each image, and commit it. Split a long run by file only where the script gives the file to its test runner. Reason: the final review of #842 did not run `test:ui` of `workbench-app` ("no browser"), and CI found two failing Playwright tests after the finisher marked the pull request ready.
- **Full `test:ui`.** Only a scheduled run runs the full UI suite (see [The UI sweep](../autonomous-flow.md#the-ui-sweep)). The gate runner runs the selected spec files with `check-change.mjs run --ui`. The command sets `WISHEM_UI_GATE=1` for `heavy.mjs`. In work (an implementer, a fixer, a reviewer), run `test:ui` only for one spec file, with `--grep`, or with `--project=<name>`: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter <package> test:ui -- <spec file>`. In a package that runs `node --test`, run one file with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/ui-run.mjs run <package> <spec file>`. `heavy.mjs` refuses a full `test:ui` run of a Playwright package with exit code 2. A reviewer who has no valid receipt runs more than one spec file only through `check-change.mjs run --ui`. Reason: in the heavy log of 7 days, 38 % of the UI runs failed (12.9 hours of slot time), and 181 of 257 time-limit kills were UI runs ([#1848](https://github.com/twin-digital/opus/issues/1848)).
- A reviewer may use a valid receipt of `check-change.mjs` in place of its own run of the same checks (build, type check, lint, tests, `test:ui`, repeats). The reviewer runs `verify` itself, in its own worktree. The review agents hold the commands and the conditions ([`agents/shared/review.md`](agents/shared/review.md) and [`agents/final-review.md`](agents/final-review.md)). The reviewer still does its own probes, its break checks, and each check that the receipt does not hold. For the test guide, see [The gate before the final review](#the-gate-before-the-final-review). See [`flow/scripts.md`](scripts.md#check-changemjs).
- Each review checks the margin rule for automated tests with real processes or a browser (see "The steps that a person does").
- An integration of a branch that is behind `main` (a merge of `main` with conflicts) lists, in its report, each **Agreed** item of the issue and each requirement that the merge resolution changes. The review of the integration compares the resolution with each item of the issue, not only with the report. Reason: the integration of #497 replaced the native `disabled` of the button with `aria-disabled`, against decision 2 of the issue, and its report said that no agreed item changed. The review found it.
- The owner decided on 2026-12-01 that a review of a change whose files are only tests (plus changesets) uses sonnet. A review of anything that belongs to the flow stays with opus: `docs/autonomous-flow.md`, `docs/flow/`, `docs/flow-scripts/` (its tests also), `docs/break-test-rules.md`, hooks, and briefs. The plan review and the final review of each other change stay with opus.
- The owner decided on 2026-12-07 that the review of a fix of a root cause of an issue of the milestone `[WSH] CI Stability` (milestone 35) uses opus, also when the change has only test files. Use the role `ci-fix-review` at the dispatch. A change of that milestone that only adds diagnostics, or that finds no cause, keeps the review of the rule above. Reason: a fix of a flaky test that does not remove the cause fails again on `main`, and each failure of `main` costs a run and stops the feature work.
- A fix that changes only text (comments and documents) and no file of the flow (`docs/autonomous-flow.md`, `docs/flow/`, `docs/flow-scripts/`, `docs/break-test-rules.md`, hooks, and briefs) needs no re-review. The lead agent reads its diff. The owner decided this on 2026-12-01.
- A review of a whole pull request (the roles `final-review`, `flow-review`, `ci-fix-review`, and `test-review`, and their re-reviews) records its result for `land.mjs`. A task review does not record. The report has one line `Head: <full sha of the reviewed commit>`, one line `Finding <ID>: <claim>` for each finding, and exactly one line `Findings: <n>`. The ID has the form of [the triage](sublead.md#the-triage), and the task number is optional (`I1`, `T3-I1`). A re-review lists only the findings that are open at its head. A finding that the fix did not correct gets a new ID. As the last step, the reviewer runs `node nodejs/wishem/docs/flow-scripts/review-record.mjs add <pr> <report file>`. When the record is not there, the lead agent runs the same command on the report.
- A change with one task has one review: the final review of the full branch. The diff of the task is the diff of the branch, so a review of the task reads the same code.

## The size of a plan

The owner adopted these rules on 2026-11-30. The reasons are in [tokens](tokens.md#reasons-and-dates-of-the-rules).

1. **Outline first.** The planner writes an outline of at most about 5 KB before any design text. The outline has the parts, the seams, the tasks with one line each, and the dependencies. When no condition of rule 2 is true, the same planner goes on to the full plan. Otherwise it stops and returns the outline to the lead agent. In a new milestone, the agent of the planning issue does not stop: it decides as rule 3 says, and it goes on.
2. **Decompose at the outline.** Decompose when the outline has more than 9 tasks, or has an independent part that can merge alone. Do not decompose after a full plan, because most of the planning cost is then spent. A plan that was in work before 2026-11-30 (#911) is not decomposed.
3. **The lead agent decides.** Each extra change repeats a final review stage (about 14 weighted units, an estimate from eight changes), a pull request, an archive, and CI. So the lead agent can keep a small outline with an independent part as one change. It records the reason. In a new milestone, the agent of the planning issue decides.
4. **New issues replace the original issue.**
   - Create them in the same milestone, with the type, the label `app:wishem`, and the project.
   - Each **Agreed** item and each requirement of the original goes to exactly one new issue. Do not drop or reduce one.
   - Set a blocked-by relation between new issues only where one needs another. Move each blocked-by relation of the original, in both directions, to the right new issue.
   - Write links in both directions, and close the original as not planned. Issues with no blocker between them can run at the same time, within the caps.
   - Plan each new issue just before its work starts. In a new milestone, the agent of the planning issue plans each issue of the milestone (see [The planning issue of a new milestone](../autonomous-flow.md#the-planning-issue-of-a-new-milestone)).
5. **Size limit.** The design is about 5 KB for each task and 45 KB in total. The planner reports the bytes (`wc -c`). Above the limit, the planner moves text that no implementer needs (reconciliation, alternatives, probe history) to `design-record.md` of the change, or returns to the lead agent. The planner never drops a feature, a required section of `openspec/config.yaml`, or a requirement to meet the limit.
6. **Task extracts.** Each task of `tasks.md` starts with a line `Read:` that names the exact design sections and spec requirements. The implementer and the task reviewer read those, not the full design. The review of the plan and the final review read all of it, and opus does them. Write each design section as `D<n>` or `"<heading>"`, and each spec part in a form that `read-pack.mjs` reads (see [The scripts](scripts.md#the-scripts)). Before its commit, the planner runs `read-pack.mjs <change> --task <n>` for each task, and corrects each `Read:` line until each run ends with exit code 0, and the output has no `NOT FOUND`, `NOT APPLIED`, `WHOLE`, or `NOTE` line about the `Read:` line. The plan reviewer runs the same commands, and an exit code 1 or 3 is a finding of the grade Important. Reason: on 2026-12-07 `read-pack.mjs --task` gave exit code 1 for the plan of #952, because its `Read:` lines named sections such as `design Context` and `Examples` without quotes (`NOT FOUND`), and the extract of each task was not complete.
7. **Merge two tasks** only when both are trivial and adjacent.

## The review of a plan

- The plan reviewer checks that each task that adds a command, or that adds a read or a write of a store, names the row of the container table and the edit of the alt text that it changes, in `docs/architecture/README.md`. A task with no such name is a finding of the grade Important.
- A plan gets one review and one fix round. After that, a small text fix of the plan is permitted (sonnet), and the task reviews of the apply find the rest. The retrospective reports each gap of a plan that a task review or a final review found, and the cost of the implementers. If the plans get worse or the implementers cost more, the lead agent proposes a change of this rule.

## Fix rounds

A fix brief holds these items:

- The class of each finding (for example "a wait with no own limit", "a read of a caught value"), not only the place.
- The stopping rule of the class: the cases that the fix must cover, named in the first brief (for example "each hostile value of an input"). Do not leave the cases open for the next review.
- The text of each spec and guide that the fix must follow.
- At most about 12 findings for one fixer. Above this, the lead agent starts two fixers from the start.

The agent `fixer` holds the fixed rules of a fix: it finds each instance of the class in the full diff of the change and lists the places that it checked, it makes no decision where a spec says nothing, and its report holds `git show --stat HEAD` and, for each new test, the failing line from a run with the code broken (see [`agents/fixer.md`](agents/fixer.md)).

## Follow-up issues

For each other finding, create a follow-up issue:

- Give the issue the type, the label `app:wishem`, and a milestone. Add it to the project.
- The milestone of a follow-up issue of an Important finding that blocks no outcome of the change is `[WSH] R1 Tech Debt` (milestone 11), not the milestone of the feature. R1 Tech Debt is not in the list `released`. Its work that is not a `Bug` issue starts only when no feature work can start, with a notice to the owner (see [The token budget](../autonomous-flow.md#the-token-budget)). The owner decided this on 2026-12-11 (#1988).
- An Important finding that blocks an outcome of the change is fixed in the change. It gets no follow-up issue.
- An Important finding blocks an outcome when, while it is open, the change does not do what its specification or its test guide says. The reviewer states this for each Important finding, and the lead agent decides when the reviewer does not.
- A Minor finding gets no follow-up issue. It stays in the review report. The agent that finds a Minor finding (a reviewer, the finisher, or the ruling agent) logs it one time with `node /workspace/.agent/wishem/tools/minor-log.mjs add --issue <n> --pr <n|none> --reviewer <role> --id <M-id> --where "<file:line or area>" --text "<finding, at most 600 characters>" [--report <path>]` (rule R-042). A sublead, ruling agent, or finisher that defers a Minor finding of a review does not log it again. The retrospective judges the log (see [retrospective](retrospective.md#how-to-do-a-retrospective)). The owner decided this on 2026-12-11.
- Put a link to the pull request or to the review that found it in the issue.
- Put related findings of one review in one issue.
- Start a follow-up issue in its turn, as each other task. A follow-up issue that changes no behavior does not need an OpenSpec change.

## Skills and briefs

- Use each skill that the workflow names, as the skill is written: `openspec-propose` for a new change, `openspec-update-change` for a revision, `superpowers:subagent-driven-development` for the apply step, `break-test` with its two passes, `openspec-archive-change`, and `superpowers:finishing-a-development-branch`. At the menu of the last one, select the pull request.
- One step differs from `superpowers:subagent-driven-development`: its fix loop sends a message to the implementer that stopped. Start a new implementer with the report file and the findings. See [Limits on agents](../autonomous-flow.md#limits-on-agents).
- A brief does not replace a skill. A brief for work that a skill covers names the skill and tells the subagent to invoke it. The brief does not give the steps of the skill again, does not limit them, and does not remove one.
- When the lead agent does a step in a lighter form than the workflow gives, it tells the owner in the same message, with the reason.

### The custom agents of the roles

The owner decided on 2026-12-09 that a custom agent holds the fixed part of each main role: the model, the permitted tools, and the role text that each brief of the role repeated. The files are in [`agents/`](agents/). The name of the file is the name of the role in `ROLE_MODELS` (`role.mjs`).

| Agent                                                         | Model  | It can change files | It can start an agent |
| ------------------------------------------------------------- | ------ | ------------------- | --------------------- |
| `ruling`                                                      | opus   | no                  | no                    |
| `plan-review`, `final-review`, `flow-review`, `ci-fix-review` | opus   | no                  | no                    |
| `task-review`, `re-review`, `test-review`                     | sonnet | no                  | no                    |
| `gate-runner`, `implementer`, `fixer`, `finisher`             | sonnet | yes                 | no                    |
| `sublead`                                                     | sonnet | yes                 | yes                   |

- **The start.** Start an agent of one of these roles with its name as `subagent_type`. The agent holds the model, so the call needs no `model`. The agents exist only in a lead session that the owner started with `--agents`. In a session that does not have them, the dispatch hook is off (see [The dispatch hook](#the-dispatch-hook)). Start a general-purpose agent with the model of the role, and tell it to read the agent file first: `<state>/flow-main/nodejs/wishem/docs/flow/agents/<role>.md`, or the output of `git show origin/main:nodejs/wishem/docs/flow/agents/<role>.md` when that copy does not exist. A review role also reads `shared/review.md` of the same folder.
- **A new agent.** A lead session that started before the merge of a new agent file does not have that agent. `GENERAL_ROLES` of `role.mjs` lists each role whose agent is new (now `finisher`). For such a role, start the agent of the role when the session has it. If not, start a general-purpose agent with the first line `Role: <role>` and the model of the role, and tell it to read the agent file first. Remove the role from `GENERAL_ROLES` after the owner starts the lead session again.
- **The brief.** The brief of such an agent holds only the facts of the one task: the change, the issue, the task, the findings, the paths of the evidence and of the report file. It does not repeat the role text of the agent file, the facts of the machine, or the rules of the owner.
- **A role with no agent.** Each other role of `ROLE_MODELS` (for example `planner`, `diagnosis`) is a general-purpose agent. The first line of its brief is `Role: <name>`, with one name and no other text, and the call gives `model`. A dispatch with no such first line has the role `other`. A line `Role:` at a later place of the brief does not count.
- **The `Issue:` line.** Each brief has one line `Issue: #<n>` next to the `Role:` line. `flow-hook.mjs` reads the number, and writes the work events `dispatched` and `dispatch-refused` with it (`work-events.mjs`). `subagent-stop-hook.mjs` writes `returned`. When the brief has no such line, the hook takes the first `#<number>` of the description that is not after `PR`, and adds a warning to its answer. When it finds no number, it writes a `dispatched` event with no `issue`, and no `dispatch-refused` event.
- **The review agents** have no `Edit` tool and no `Write` tool. They write the report file with a Bash command. The file [`agents/shared/review.md`](agents/shared/review.md) holds the rules of each review: the use of a receipt, the margin rule, the hold point, and the restored values. `agents.mjs` puts it at the end of each review agent.
- **A change of an agent file** is a flow change. It applies after the owner starts the lead session again, because the start command gives the agents (see [starting-the-lead](starting-the-lead.md)).

Reason: each brief repeated the role text, and five notes on **Process notes** of 2026-12-08 record briefs that gave a part of the rules from memory.

### The dispatch hook

`flow-hook.mjs` is a `PreToolUse` hook of the lead session on the tool `Agent`, and on the tools `Edit`, `Write`, `MultiEdit`, and `NotebookEdit`. It is also a `PostToolUse` hook on the tool `Agent`, for the agent id of the work event. The owner turns it on with the entries of the local settings file (see [starting-the-lead](starting-the-lead.md#the-dispatch-hook-and-the-custom-agents)). It also runs for each agent that a sublead starts. Until the entries are in the settings file, the hook does nothing. The owner puts the entries in place together with the start of a session that has the custom agents.

- **The role.** `role.mjs` gives the role of a dispatch: the name of the agent when that name is a role; if not, the first line of the brief, when that line is `Role: <name>`; if not, `other`. `control.mjs rules --role` and `dispatch-check.mjs` use the same function.
- **It refuses a dispatch** in these cases. The first line of the reason holds the fault:
  - The file `control/hold` exists.
  - The agent and the `Role:` line disagree, the `Role:` line names no role or has other text after the name (the reason shows the exact first line to write, `Role: <name>`), or a general-purpose dispatch has the role of a custom agent that is not in `GENERAL_ROLES` of `role.mjs`.
  - The role does not permit the model of the call (the reason names the role, how the hook found it, the model of the call, and the model to give on the call). A line `Owner-rule: <YYYY-MM-DD>` in the brief names the owner rule of `OWNER_MODEL_RULES` that permits another model.
  - The call gives no `model`, and the agent is not a custom agent of a role.
  - A ruling gate refuses it: G1 for the agent `final-review`, and G2 for the agents `fixer`, `implementer`, and `plan-fix` (see [The ruling gates](rulings.md#the-ruling-gates)).
  - The dispatch check refuses it (see the next item).
- **It runs the dispatch check.** For each dispatch of the lead agent that no case above refuses, the hook runs the check of `dispatch-check.mjs`. The brief gives the options in one line `Check: <options>`, in the prompt or in a brief file that the prompt names (see [At a dispatch](../autonomous-flow.md#how-a-change-is-made)). The hook counts the running agents itself (`runningCounts` of `lead-slot-hook.mjs`, from `tools/agents-lib.mjs` of the state folder). It sets `--implementers`, `--total`, `--fable-running`, and `--milestone-slot` from that count, and ignores the values of these options in the line. The agents of #1072 count only in `--milestone-slot`. The answer of the hook names the count. When the library gives no count, the hook uses the values of the line. The hook adds `--role`, `--model` (for a custom agent with no `model` on the call, the first model of the role), `--owner-rule`, `--issue-number`, with `--row`, `--issue`, `--repo` (the `cwd` of the hook input), and, when the brief has a line `Change: <change>`, `--change-line`. It reads the `Owner-rule:` line only in the prompt, not in a brief file. It refuses the dispatch in these cases: the role is `break-test` and `breakTest.enabled` of `control/limits.json` is not `true`; the check gives `DISPATCH no` (the reason holds the line of the check); the brief has no `Check:` line (the reason is `dispatch check: the brief has no line Check. Start the brief with these lines:` and the three lines `Role:`, `Issue:`, and `Check:` of the role); the brief has the line `Issue: #<n>` and names another issue number in the line `Check:` or in `issues/<m>`, and that number is not on a line `Also: #<m>` (the reason is `dispatch check: the brief has the line "Issue: #<n>" and also names another issue: #<m> in ...`; `issueFault` of `brief-head.mjs`; the line to use for an issue that the brief names on purpose is `Also: #<m>`); the line is not valid (the reason is `dispatch check: the line Check is not valid: <faults joined with '; '>.` with each option that the hook gives, each option with no value or with a value that is not valid, and each option that the role needs, and the next line `A valid line for the role <role>: <the Check line of the role>`); the label read of the check does not end in 5 seconds (`the labels of #<n> are not readable`). On `DISPATCH yes`, the check adds the sheet row of `--row` and writes the hand-off file, as a call of the script does. A subagent that starts an agent gets no check. The switch `gates.hookCheck` of `control/limits.json` turns the check off (`control.mjs limit gates.hookCheck false --by owner`). The lead agent then runs `dispatch-check.mjs` itself before each dispatch.
- **The check reads `origin/main` for the issue.** It reads the repository of the `cwd` of the lead agent (`--repo`; in a run by hand, the working directory), not the repository of the folder of the script. It does not fetch. It prints the newest 5 commits of `origin/main` that name `#<issue>`, then one line with the count of the others. It refuses a sublead, an implementer, and a fixer when `origin/main` has `openspec/changes/<issue>-*` and the brief has no line `Change:`. The reason names the folder. When `git` cannot read `origin/main`, the line has `(origin/main not readable)` and the check does not refuse for this.
- **It refuses a write in the control folder.** A call of `Edit`, `Write`, `MultiEdit`, or `NotebookEdit` whose file is in `control/` of the state folder is refused (gate G4). This applies to the lead agent and to each subagent.
- **It adds the rules.** It puts the rules of the role (`control/rules/`, see [concierge](concierge.md)) at the end of the prompt. `node nodejs/wishem/docs/flow-scripts/control.mjs rules --role <role>` prints the same block.
- **It tells the lead agent.** The lead agent gets the line `dispatch check: DISPATCH yes`, and one line with the IDs of the rules, for example `rules added for the role fixer: R-003 R-007 (410 bytes)`. After it come a line `DUE ...` for each due item (at most one time in 30 minutes for each item) and the line `MAIL ...` when mail waits. Do each `DUE` line, and read the mail, in the same turn. A subagent that starts an agent gets only the line of the rules.
- **A refusal is not a fault of the tool.** Read the reason and correct the call. Do not start the same call again with no change. While `control/hold` exists, start no agent, and read the mail.
- **It records each refusal.** Each refusal adds one row to `hook-faults.csv` of the state folder (`appendFault` of `hook-faults.mjs`). The row has the time, the hook (`flow-hook`), the class, and the reason with no prefix, cut to 160 characters. The classes: `usage` (the call or the brief is wrong), `correct` (the rules refuse a correct call: `control/hold`, `DISPATCH no`), `gate` (gate G1, G2, or G4), and `crash` (the hook could not decide). A fault of the row write goes to `control/hook-errors.log` and does not change the answer.
- **The way back.** The file `control/hook-off` makes the hook do nothing. The owner or the concierge sets it (`control.mjs switch hook-off on`). On a crash, the hook writes one line to `control/hook-errors.log`. It then permits the call, with these exceptions: a ruling gate that did not decide refuses the call, and a dispatch check that did not decide refuses the call. While the file `control/hook-off` exists, the hook runs no check: run `dispatch-check.mjs` yourself before each dispatch.

### The Bash hook

`bash-hook.mjs` is a `PreToolUse` hook of the lead session on the tool `Bash` (see [starting-the-lead](starting-the-lead.md#the-dispatch-hook-and-the-custom-agents)). It refuses a command of a subagent that an owner rule forbids. The reason gives the rule and the correct form, so the agent corrects the command in one turn.

- **The scope.** It checks only a call that has a non-empty `agent_id` in its input. A call of the lead agent has no `agent_id` and passes. A command in a script file, or in `node -e`, is not checked.
- **It refuses** these commands, in this order. It finds the command in each part of a command line (`;`, `&&`, `||`, `|`, `$(...)`, `sh -c`, `eval`), and not in quoted text or in the body of a heredoc.
  - `pkill` and `killall`: stop a process by its PID with `kill <pid>`.
  - R-001: a download of Node.js, and a selection of a Node.js other than 26 (`nvm`, `n`, `fnm`, `volta`, `asdf`, `pnpm env`, `npx node@<v>`, `npm i -g node@<v>`, a path of another version).
  - R-004: a lint, type check, test, or build command (`pnpm test`, `pnpm run lint`, `vitest`, `tsc`, `eslint`, `playwright`, `turbo run build`, `node --test`) that does not run through `heavy.mjs`.
- **It permits `gh`.** This includes `gh pr view`, `gh pr checks`, and `gh issue view`. With `gh pr view` and `gh issue view`, use `--json <fields>`: without it, the command fails.
- **The `heavy.mjs` unwrap.** For `node <path>/heavy.mjs <command>`, the hook checks `<command>` with no R-004 rule. The other rules apply to it.
- **It records each refusal.** Each refusal adds one row to `hook-faults.csv` of the state folder with the hook `bash-hook`, the class `usage`, and the reason with no prefix.
- **The way back.** The file `control/hook-off` makes the hook do nothing (`control.mjs switch hook-off on`). The switch also turns off `flow-hook`.
- **A crash permits the command.** When the hook cannot read its input or fails, it writes one line (`<ISO time> bash-hook: <message>`) to `control/hook-errors.log`, prints nothing, and permits the command. It always exits with code 0.

### The hook dispatcher

Each hook entry of the lead session runs `hook-dispatch.mjs` (see [starting-the-lead](starting-the-lead.md#the-dispatch-hook-and-the-custom-agents)). A settings file thus does not name a hook script.

- **The table.** `flow-scripts/hook-rules.json` holds one row for each hook of the lead. A row gives `id`, `event`, an optional `match`, `script`, and `timeout` (see [The scripts](scripts.md#the-scripts)). The dispatcher reads the table at each call. A new row has an effect at the next call of its event, after a refresh of `flow-main`.
- **The selection.** It selects the rows of the event of the input whose `match` applies, in table order. The match is anchored: `Bash` does not match `BashOutput`. The selected rules run at the same time.
- **The merge.** A rule that gives no output adds nothing. When one rule gives a result, the dispatcher passes its output and its exit code with no change. When a rule exits with code 2, the dispatcher exits with code 2, and standard error holds the reason of each rule that refuses. Else it makes one JSON object from the JSON results: the strongest `permissionDecision` wins (`deny`, then `ask`, then `allow`), and the contexts and the messages are joined. Text output joins the context only for `SessionStart` and `UserPromptSubmit`. Two or more text results with no JSON result are joined.
- **The record of a fault.** A rule fault is a spawn error, a signal, a timeout, an exit code other than 0 and 2, or output that starts with `{` and is not JSON. Each fault adds one `crash` row of `hook-dispatch` to `hook-faults.csv` and one line `<ISO time> hook-dispatch: <id>: <message>` to `control/hook-errors.log`. The other rules apply.
- **A bad table permits the call.** When the dispatcher cannot read its input or the table, it writes one line `<ISO time> hook-dispatch: <message>` to `control/hook-errors.log`, prints nothing, and exits with code 0. No rule runs, so no gate applies. `refresh-flow-main.mjs` refuses a copy with a bad table.

### The designer of a trial

The designer of a trial run gets the change requests one at a time, from the request script `wishem-change-trial`. The designer must not read the requests file.

- **The requests file.** The lead puts it at `requests.json` in a folder above the run folder. `start` finds it there with no `--requests`.
- **The brief and the dispatch values** do not name the requests file.
- **The dispatch.** Give the designer brief in the dispatch, or in a line `- Brief: <path>`. The designer brief starts with `You are the designer of run`. Give the run folder in a line `- Run folder: <path>`.
- **The guard.** `designer-guard.mjs` is a `PreToolUse` hook on `Read`, `Grep`, and `Bash`. It refuses the designer a `requests*.json` file, and a folder that holds one. Each refusal adds one line to `designer-guard.log` of the run folder, and one row to `hook-faults.csv`. It does not check `Glob`, and it does not find a path that a command builds at run time.
- **The dry run.** The designer of the dry run does one `Read` of the requests file, whose path the dry run dispatch gives. The report gives the refusal and the line of `designer-guard.log`. With no refusal, do not start the run.
- **A void before the start** is a fault of the dispatch, not of the designer. Check that the brief and the dispatch values do not name the requests file, and that the dry run shows the refusal.
- **The settings entry** is an owner step. The guard is the row `designer-guard` of `hook-rules.json`, and runs through [the hook dispatcher](#the-hook-dispatcher). The object `hooks` of `<state>/lead-settings.json` needs this entry of `PreToolUse`, with no `matcher`. A file that has the entry needs no change. A file with no such entry gets it from the owner or the concierge, and the lead session starts again.

  ```json
  {
    "hooks": {
      "PreToolUse": [
        {
          "hooks": [
            {
              "type": "command",
              "command": "node <state>/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
              "timeout": 30
            }
          ]
        }
      ]
    }
  }
  ```

### The facts of the machine in a brief

A rebuild of the devcontainer changes these facts. The control folder holds their values (see [The facts of the machine](../autonomous-flow.md#the-facts-of-the-machine)). The dispatch hook adds them to each brief from the rules of the control folder, so a brief does not repeat them. While the hook does nothing (see [The dispatch hook](#the-dispatch-hook)), a brief gives them as they are here, with the value of each name.

- **Node.js.** The default `node` is Node.js 26 (`<node-bin>`, rule R-001). Node.js 24 is not installed. A brief names no other path of Node.js and asks for no run on Node.js 24. An agent does not download Node.js. When a plan asks for a run on Node.js 24, the agent reports the run as "not run: not installed".
- **Ports.** A server that an agent starts itself uses no port of the table in [ports](ports.md) and no port from 4771 to 4773 (the ports of the owner). The `test:ui` task of a package selects its own ports at each run, so two worktrees can run it at the same time.
- **A new brief for each agent.** The brief of the next agent of a change is a new file that holds only the current facts. Do not put a block that overrides the text below it above an older brief. The ledger holds the history.

Reason: on 2026-12-07, after a rebuild, the brief of the final review of #952 kept an older text with a path of Node.js 24 that did not exist. A command with that path ran Node.js 26 with no error, and the reviewer downloaded Node.js 24. On the same day, the briefs of a sublead and of a gate runner excluded the ports that `test:ui` binds.

### The rules of the owner in a brief

A brief links the rules of the owner. It does not copy a part of them. The dispatch hook adds the rules of the control folder for the role to the end of each brief. While the hook does nothing (see [The dispatch hook](#the-dispatch-hook)), a brief gives these links:

- **Paths.** A brief of an agent that changes files gives the paths as "the paths of [Where a change is permitted](../autonomous-flow.md#where-a-change-is-permitted)". It can name a smaller set only when the issue names that set. The acceptance criteria of the issue, also the specifications that they name, are in the scope of the agent.
- **Stops.** A brief gives no condition to stop that is an acceptance criterion of the issue. A step that the linked rules do not permit is a stop with a question to the lead agent.
- **Ruling briefs.** A brief of a ruling agent links [Where a change is permitted](../autonomous-flow.md#where-a-change-is-permitted), [When to ask the owner](../autonomous-flow.md#when-to-ask-the-owner), and [When a milestone is ready](../autonomous-flow.md#when-a-milestone-is-ready) when a question is about a path, the scope, or a milestone. It also gives the path of the lead sheet when the block "Lead now" holds an owner rule that applies.

Reason: on 2026-12-08, five notes on **Process notes** (13:06, 13:41, 13:50, and two at 17:30 UTC) record briefs that gave a part of these rules from memory. A ruling moved an issue to a held milestone, a ruling asked for an edit of a `CLAUDE.md` file, two fixers did not get `openspec/specs/`, and one fixer got a stop condition that the issue required it to do.

### What each brief of a planner and of a reviewer holds

A brief of a planner holds each item. The review agents hold the checks of the items that apply to a review (see [The custom agents of the roles](#the-custom-agents-of-the-roles)), so a brief of a reviewer does not repeat them.

- The architecture document (`docs/architecture/README.md` and `render.mjs`) and each README show each package, process, relationship, and import that the change adds, changes, or removes.
- Each task that adds a command, or that adds a read or a write of a store, names the row of the container table and the edit of the alt text of the container diagram that it changes, in `docs/architecture/README.md`. Reason: the final review of the three changes of M65 found gaps in the architecture document (#2508, #2509, #2510), and each gap cost a fixer and a re-review at the end of the change.
- A delta spec that modifies a requirement copies the current text of `main` for that requirement, with each scenario that `main` has, also the scenarios that other changes added. Read the main spec on `main` at the time of the plan, and again before the archive.
- The expected results of "The test guide" come from a real run on `main` where the behavior exists, or say clearly that they are the result after the change.
- For an issue for a fault of a tool, before the plan, the planner runs the command or the read that the issue gives as the proof of the cause again. The planner does not run a command that writes, merges, or pushes. When the output does not show the cause, or the issue has no such read, or the command writes, merges, or pushes, the planner makes no plan. It stops and returns a question to the lead agent with the output.
- Each open issue of the type `Bug` that touches the same files or behavior is named, with what the change does about it.
- One changeset for each distinct change, as `<owner-rules>/changesets.md` says (the rule "the rule files of the owner" gives the folder to a brief).
- For each new or changed interface, the planner reads the existing code. The plan names the caller that supplies each input.
- For each rule that sends an event or starts a run again, the plan gives the end condition, also after a failure.
- The margin rule, the hold point, the restored values, and the five runs for the automated tests of the test guide (see "The steps that a person does"). The agents `implementer` and `fixer` hold them, and the review agents hold the check of them.
- The outline, the size limit, and the task extracts (see [The size of a plan](#the-size-of-a-plan)).
- Send independent reads in one turn.
- A planner does not drop or reduce a feature that the owner named in the issue or in a decision. When the full feature costs much work, the planner plans it in more tasks, or asks the owner. Reason: the owner overruled #650, which left out the arrows of the package view.
