# Autonomous flow

This file gives the rules for work on Wishem that an agent does with little help from the owner. The owner gave these rules on 2026-11-27.

The **lead agent** is the agent that directs the work. The lead agent reads this file in full at the start of each session and after each compact. A **subagent** does one task for the lead agent. A subagent does not read this file. The lead agent puts each rule that a subagent needs in the brief of the subagent.

## The facts of the machine

The flow files name no path outside the repository, because the repository is public. The control folder holds each such path, and each path has one place: the rule "the folders of the machine" holds the values and gives them to the lead agent at each session start, and the rule R-001 holds the value of `<node-bin>`. The flow files use the names of this table. Replace a name with its value before you run a command. The flow scripts find the state folder themselves.

| Name              | Rule                         | What it is                                                  |
| ----------------- | ---------------------------- | ----------------------------------------------------------- |
| `<state>`         | "the folders of the machine" | The state folder. The control folder is `<state>/control`.  |
| `<repo>`          | "the folders of the machine" | The main checkout of the repository.                        |
| `<node-bin>`      | R-001                        | The folder of the Node.js 26 of the flow.                   |
| `<creds-status>`  | "the folders of the machine" | The folder of the status files of the vended credentials.   |
| `<creds>`         | "the folders of the machine" | The folder of the vended credentials.                       |
| `<notice-keys>`   | "the folders of the machine" | The file of the keys of the notice service.                 |
| `<secrets>`       | "the folders of the machine" | The file of the secrets of the flow.                        |
| `<user-settings>` | "the folders of the machine" | The settings file of Claude Code of the user.               |
| `<owner-rules>`   | "the folders of the machine" | The folder of the rule files of the owner for each project. |

The names `/tmp` and `/dev/null` are standard names of the operating system. They are not facts of the machine, and the flow files keep them.

## The files for events

The folder [`flow`](flow/) holds the rules for events. Read the file for an event BEFORE the event. The main checkout is not current, so read `<state>/main/flow/<name>.md`. If that file does not exist, run `git show origin/main:nodejs/wishem/docs/flow/<name>.md`. Read the first two files once for each session, and again after each compact.

- [subagents](flow/subagents.md): you start a subagent, or choose the next work
- [briefs-and-reviews](flow/briefs-and-reviews.md): you write a brief, start a custom agent of a role, plan a change, start a review, or create a follow-up issue, or the dispatch hook refuses a dispatch
- [scripts](flow/scripts.md): you use a flow script that this file does not show
- [scout](flow/scout.md): you change a script of the scout
- [rulings](flow/rulings.md): a decision needs judgement (a ruling)
- [sublead](flow/sublead.md): you start a sublead, or you take the task loop of a change back after a sublead ends
- [limits](flow/limits.md): you change the number of slots, or the resource log shows memory above 87 % for ten minutes
- [tokens](flow/tokens.md): you run `token-log.mjs`, `usage-report.mjs`, `compact-stats.mjs`, or `compact-log.mjs`
- [discovery-and-notices](flow/discovery-and-notices.md): you have a question for the owner, create a discovery issue, apply an answer of the owner, send a notice, or handle a stall of the credentials
- [concierge](flow/concierge.md): a hook prints a line that starts with `MAIL`, you send or read mail, or you apply a rule or a limit that the concierge sends
- [break-tests](flow/break-tests.md): you create or start a break-test, or you choose the next one
- [milestone-complete](flow/milestone-complete.md): the last change of a milestone is merged, or you write a test guide
- [ports](flow/ports.md): you add or move a port of a test server, or test Docker containers
- [release](flow/release.md): you merge the Version Packages pull request, or make a release
- [starting-the-lead](flow/starting-the-lead.md): the owner starts the lead session
- [retrospective](flow/retrospective.md): `state.mjs` prints `RETROSPECTIVE DUE`, you do a retrospective, change a procedure of this file, or add a note to Process notes

## The aim

The work is orderly, and the owner can track it and review it. The work does not stop while the owner is away.

- The lead agent designs and builds. It asks the owner only the questions that "When to ask the owner" permits.
- The lead agent never waits for a review.
- A task that is blocked does not stop the other tasks.

## The record of the work

The GitHub project [Wishem](https://github.com/orgs/twin-digital/projects/6) (project 6) in the `twin-digital` organization is the one project and the record of the work. Each issue of Wishem is an item of this project. A new session reads the project first.

- Each implementation task has one GitHub issue. Create the issue when you identify the task, and add it to the project immediately.
- Each issue has the type, the label `app:wishem`, and one milestone. See "Work tracking" in the `CLAUDE.md` of the repository.
- An issue that is for the owner has its own type. A discovery issue has the type `Question`. A review issue has the type `Review`. Each other issue has the type `Feature`, `Bug`, or `Task`.
- `board-sync.mjs` sets the status of an issue: `In Progress` for an issue in work (in the snapshot), `Done` for an issue that is closed as completed (not for a closed issue with the reason `not_planned`). The lead agent runs `node nodejs/wishem/docs/flow-scripts/board-sync.mjs` at each hourly heartbeat (a due item). No step of the flow depends on it. A dispatch and a merge make no board write, except `break-test-issue.mjs` (the last step of `after-merge.mjs`): it reads and sets the board with REST projectsV2 calls. When GitHub fails, the script prints one line and exits with code 1.
- Set the status to `Blocked` when the task cannot continue. Add a comment that links to the discovery issue or to the cause.

### Commands for the project

Set `GH_ORG=twin-digital` for each command. To add an issue to the project, run `gh project item-add 6 --owner twin-digital --url <issue URL> --format json --jq .id`. The output has the ID of the item. Set the status of an item that `board-sync.mjs` does not set (for example `Blocked`) with `node nodejs/wishem/docs/flow-scripts/board.mjs <item ID>=<todo|progress|blocked|done>`. The commands to list the items and to set a status, and the option IDs, are in [`flow/scripts.md`](flow/scripts.md).

### Milestones

- One milestone for each outcome of a product or of the architecture: the implementation tasks of that outcome.
- `[WSH] Discovery`: the questions for the owner.
- `[WSH] Review`: one issue for each milestone that is complete, for the owner to review.
- `[WSH] R1 Tech Debt`: the tasks of review findings that block no outcome.
- `[WSH] Later`: work that waits until a product needs it.

The owner decided on 2026-11-28 that the lead agent creates and manages the milestones and their issues. The lead agent moves, splits, or creates issues and milestones with no question.

## When a milestone is ready

The owner decided on 2026-11-28 when a milestone is ready for autonomous work.

- **The released list.** The list `released` in `control/milestones.json` of the state folder holds the released milestones (milestone numbers). A milestone in the list is **released**. A milestone that is not in the list is **held**. The file is the only record of a release. A new issue in a released milestone needs no label.
- **Who changes it.** Only the owner changes the list. The lead agent never does. The concierge does it only on a direct instruction of the owner (see [concierge](flow/concierge.md#what-the-concierge-can-do)).
- **A held milestone.** The lead agent does not plan, propose, or build its features. It can create an issue in the milestone for a thing that it finds.
- **The owner removes the milestone from `released`.** The lead agent finishes the task in work, stops the work of that milestone, and tells the owner.
- **What runs in a held milestone.** CI faults, issues of the type `Bug`, and changes to the flow. This work adds no new product behavior. Work of R1 Tech Debt that is not a `Bug` issue runs only when no feature work can start. See "The token budget".
- **The next milestone.** When a slot is free, the lead agent starts work in the first released milestone of the order that is not paused and has work that can start. It skips a paused milestone and a milestone with no work that can start. A running task of a milestone of lower priority finishes. No new task starts in that milestone while a milestone of higher priority has work that can start. The order is the list `order` in `control/milestones.json`. The list holds the released milestones. A released milestone that is not in the list comes after the listed ones, lowest number first. When `order` is empty, the lowest number comes first. When the file is missing, no milestone is released. A milestone in `paused` of the file has a soft pause: running tasks finish, and no new task, issue, or change starts in it. The pause wins over "What runs in a held milestone": a `Bug` issue or a CI fault of a paused milestone starts new work only after the owner resumes the milestone. When no milestone is released, the lead agent tells the owner that no released milestone is left, and does only the work that "What runs in a held milestone" permits. No held milestone starts by itself.
- **Safety work is last.** The lead agent works on the isolation of scripts and similar safety work (#911) only when no other feature can be scheduled. The safety part of a feature, such as the storage of a secret, stays in that feature. Bugs are not affected. The owner decided this on 2026-11-30.

The steps of this file apply to each released milestone. A rule that names the architecture applies only to the architecture. The owner checks a milestone before it adds the milestone to `released` ([`flow/milestone-complete.md`](flow/milestone-complete.md#what-the-owner-checks-before-the-release)).

To read the list, run `node nodejs/wishem/docs/flow-scripts/state.mjs`: it prints each open milestone as released or held. The old marker issues have no effect. The hourly run of `board-sync.mjs` closes an open milestone with no open issue when its review issue is closed, and closes the old marker issue of that milestone (see [When a milestone is complete](flow/milestone-complete.md)).

## Limits on agents

Lint, type checks, tests, and builds use much memory. They can stop the container.

- **Caps for the smaller host.** The owner set 3 implementation slots, 9 subagents in total, and 1 UI test run (`test:ui` or Playwright) at one time on 2026-12-08 at 20:10 UTC ([note](https://github.com/twin-digital/opus/issues/521#issuecomment-7540099985)). The lead agent set 2 heavy slots (the file `heavy-slots`) on 2026-12-08 at 19:58 UTC for the 24 GB host. The caps of the owner replace the caps of 6 and 18 of 2026-12-07. The file `control/limits.json` of the state folder holds the caps, the resource stops, and the heavy slots that apply. `dispatch-check.mjs` and `heavy.mjs` read it, and the values of `limits.mjs` are the defaults (see [concierge](flow/concierge.md#the-control-folder)). No script applies the cap of UI test runs. The lead agent gives the one UI run to one agent by name in its brief. The brief of each other agent says: run no `test:ui` and no Playwright. The values `caps.implementers` and `caps.total` of `control/limits.json` are the hard caps. The owner changes them in that file. Each retrospective reviews resource use and token pace (see [retrospective](flow/retrospective.md)).
- **The token pace.** Owner rule of 2026-12-09 at 01:26 UTC ([note](https://github.com/twin-digital/opus/issues/521#issuecomment-7537046004)): "Ok, I have reset the limit. Continue work, but throttle token usage so that it expires around 6pm central time on Saturday, Dec 12". This pace rule moves the soft caps only inside the hard caps of the smaller host. The caps of `control/limits.json` are hard caps: the lead agent never dispatches above them. The soft caps, the hourly measure, and `pace-log.csv` are in [Hard caps and soft caps](flow/limits.md#hard-caps-and-soft-caps).
- **Cap for the implementation of changes.** At most the soft cap of implementers, and never more than `caps.implementers` of `control/limits.json`, of subagents work at one time on the implementation of changes: subleads, and the implementers, fixers of a change, task reviews, and finishers that the lead agent starts. These are the implementation slots. The owner set this cap to one on 2026-11-29, to 6 on 2026-12-07, and to 3 on 2026-12-08 at 20:10 UTC ([note](https://github.com/twin-digital/opus/issues/521#issuecomment-7540099985)). Features have priority for these slots. The slots are split between fixes of the milestone `[WSH] CI Stability` and other work (see "The slots and the state of `main`"). The hard cap overrides the target and the steps in [`flow/limits.md`](flow/limits.md) until the owner changes it.
- **No break-tests at this time.** The owner decided this on 2026-12-07. Start no break-test. The rules of [`flow/break-tests.md`](flow/break-tests.md) for the issues stay.
- **Cap in total.** A subagent for work that the lead agent does not do inline (the investigation of a failure, the read of logs, a diagnosis run, a fix of CI) does not count against that cap. The total of subagents that run at one time, of each kind, is at most 9 (it includes the Fable slots and the two places of each sublead). The owner set 18 on 2026-12-07, and 9 on 2026-12-08 at 20:10 UTC ([note](https://github.com/twin-digital/opus/issues/521#issuecomment-7540099985)). The harness setting `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` also limits the total. The resource check is the only other stop: memory below 87 %, a memory pressure below 10, 10 GB free in `/tmp`, and a resource log that is at most 3 minutes old. There is no CPU stop. The resource check does not apply to an agent that runs no heavy command: the roles `ruling`, `ab-judge`, `scout-runner`, and `scout`. Reason: 3 implementation streams take 6 places. The planners, the reviews, the gate runners, and the ruling agent also need places. The heavy slots stay as they are. Use a delegation agent when it keeps work out of the context of the lead agent, not to start more work.
- **Fable slots.** Owner rule of 2026-12-07 16:05 UTC. An issue with the label `agent:fable` is work for a Fable agent (the model fable). 2 Fable slots are for these issues only. They are separate from the implementation slots and from the slot split of the state of `main`, and they count in the total of 9. A Fable slot takes only an issue with the label `agent:fable`. A normal slot never takes such an issue. Start a Fable agent with the role `fable-slot`, the model fable, and the line `Check: --total <n> --fable-running <n>` in its brief. Only the owner sets or removes the label.
  - **The script enforces it.** `--issue-number <issue>` is necessary for each role that takes an implementation slot, for each work role in each mode, with `--near-merge`, and with `--issue`. The script reads the labels of the issue. The work roles (`planner`, `sublead`, `implementer`, `fixer`, `plan-fix`, `finisher`) refuse an issue with the label. The review roles, the gate runner, and the ruling agent of such an issue are permitted. They start in their normal roles with `--delegation --total <n>`: each one takes a place of the total, and no implementation slot. When GitHub does not give the labels, the script refuses the dispatch of a work role and of a Fable slot.
  - **One agent for the whole ticket.** A Fable slot runs one fable agent for the ticket, with worktree isolation on a new branch from `main`. The agent does the work itself and starts no subagent. It holds the slot until its pull request is open or its report is written. The lead agent decided the steps of this list on 2026-12-07.
  - **A ticket that changes code or the flow.** The fable agent opens a pull request. Then the lead agent runs the usual gates: `review-gate.mjs` with a sonnet gate runner, then the opus final review (a fix of a root cause of the milestone `[WSH] CI Stability` and a change of the flow get an opus review in each case). A fable agent, in the same slot or in a free Fable slot, corrects the findings: start it with the report file of the first agent and the review report. The merge goes through `land.mjs`.
  - **A ticket whose result is a report or a design for the owner** (for example a roadmap or a hands-on test). The report goes to `<state>/reports/<issue>/`. The lead agent creates an issue of the type `Review` in the milestone `[WSH] Review` for the owner. Files that go into the repository take the path of the pull request above.
  - **A ticket that plans a change.** The fable agent is the planner. The plan review is a dispatch in a normal role. The plan goes to the normal implementation slots through a sonnet sublead, unless the issue of the change has the label `agent:fable`. Then a Fable slot implements it.
- **The measure of memory.** In these rules, "memory" is the anon memory of the container in percent of its limit (`anon_mb` and `mem_max_mb` of the resource log). The file cache does not count, so `mem_pct` is not the measure. A memory pressure (`mem_psi_some60`) of 10 or more is also a stop for a dispatch. `dispatch-check.mjs` reads these values.
- **Slot for the milestone `[WSH] Token use`.** One more subagent works on that milestone (#1072) at one time. It does not count against the two caps above. The same limits on memory apply. The owner decided this on 2026-12-01. The slot ends when the milestone is complete.
- The harness of Claude Code also limits the subagents (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, six by default). Only the owner can change it.
- The lead agent starts the resource logger at the start of a session if it does not run: `node nodejs/wishem/docs/flow-scripts/resource-log.mjs`, in the background. The log `<state>/resources.csv` gives the memory, the CPU, the CPU and memory pressure, and the slots in use of the container, once a minute. It also starts `node nodejs/wishem/docs/flow-scripts/work-state.mjs watch` in the background if it does not run: it builds the work snapshot each 5 minutes.
- Lint, type check, test, and build commands run in slots. One lock for each slot makes sure that each slot runs one command at a time. The value `heavySlots` of `control/limits.json` is the maximum number of slots. The file `<state>/heavy-slots` can give a lower number (see [limits](flow/limits.md#the-slots)). Each agent, and this includes the lead agent, runs each such command from the root of its worktree in this form:

  ```bash
  node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>
  ```

  The script takes the lock of a free slot and runs `<command>` with a time limit of 140 seconds. It limits the vitest workers of the command (see [The slots](flow/limits.md#the-slots)). It holds one lock only. The system releases a lock when the command ends or its agent stops. When the command ends, the script ends each process that the run started and that stays (SIGTERM, then SIGKILL after 10 seconds). A run of one test file with vitest takes no slot: the light lane. The command has exactly this form: `[env <NAME>=<value>...] [timeout <seconds>] [pnpm [--filter <one package>] exec | npx] vitest run [<options>] <file>`. The options are `-t` or `--testNamePattern`, `--reporter`, `--bail=<n>`, `--silent`, `--coverage`, and `--maxWorkers` of 1 or 2 (a whole number). The file is the path of one test file that exists (from the current folder, or from the folder of the `--filter` package). Its name has a stem before `.test.<ext>` or `.spec.<ext>`. Each other command takes a slot, for example: `turbo`, `playwright`, `test:ui`, `sh -c`, `xargs`, `under-load.mjs`, `-r`, a `--filter` with `*`, a name or folder that is not a real path, more than one file, a folder, no file, and each other option. The script runs a light command immediately, with the same time limit and the same sweep of leftover processes. It sets `VITEST_MAX_WORKERS` to 2, or to the value of the caller when that value is 1 or 2. The light lane has 3 locks (`/tmp/wishem-light-1.lock` to `-3.lock`), so at most 3 light runs go at one time. A light command waits at most 15 seconds for a free lock, then exits 75 (try again). When the processes of the cgroup hold more than 80 % of its memory (`anon` and `shmem` of `memory.stat`, divided by `memory.max`), a light command takes a heavy slot. To change the number of locks or the 80 %, change `LIGHT_LANES` or `LIGHT_MEMORY_PCT` in `heavy.mjs`. The log shows the slot `light` (`light-busy` when no lane was free).

- If `heavy.mjs` gives exit code 75 (each slot is busy, or the anon memory stayed at or above `stops.anonPct` for 15 seconds), try the same command again, at most 40 times. Each other exit code is the exit code of the command, except the refusal of a full UI run: exit code 2 with the stderr line `heavy: a full UI run ...` (see [scripts](flow/scripts.md#check-changemjs)). On exit code 124, or when you get no run in 40 tries, stop and report the output of `lslocks` and the last stderr line of `heavy.mjs`.
- Each command, with its wait for the lock, ends in less than 150 seconds. Divide a longer job into parts, for example one package for each command.
- When a subagent reports such a result, the lead agent finds the process that holds the lock, stops it if it does not end, adds a note to **Process notes**, and starts the task again.
- At the start of a session, and after each break-test, the lead agent looks for test processes that are older than 15 minutes (`pgrep -af vitest`) and for a file with the name `core` in a package folder. It stops each such process and removes each such file.
- An agent holds the lock for one command only. A break-test takes the lock for each run of the tests, not for the full break-test. [`break-test-rules.md`](break-test-rules.md) gives the rules for a break-test. Put a link to that file in the brief of each break-test.
- `pnpm install`, `pnpm sync`, Prettier, and `git` need no lock.
- Before you start a subagent, examine the free memory of the container. Start fewer subagents when the memory is low.
- Enter the worktree of a change with the tool EnterWorktree, never with `cd`, before you start a subagent for it. A subagent keeps the worktree in which it starts. Do not send a message to a subagent that stopped: start a new subagent, and give it the report file of the first one. A subagent does no background work, and starts no subagent. The sublead is the one exception (see [`flow/sublead.md`](flow/sublead.md)). A subagent writes its files only in `.superpowers/` of its own worktree. The reasons and the other rules for subagents are in [`flow/subagents.md`](flow/subagents.md).

## The token budget

The owner decided these rules on 2026-11-29. The reasons and the dates are in [`flow/tokens.md`](flow/tokens.md).

- Plan a change only when each change that it depends on is fully planned (its plan is reviewed and its fix round is done), or merged. For a dependency on one interface only, the lead agent decides whether the plan can start.
- A planner and a reviser of a plan use opus. The review of a plan and the final review of a change use opus. The small text fix after a plan review uses sonnet. The owner decided on 2026-12-01 that a review of a change whose files are only tests (plus changesets) uses sonnet. A review of anything that belongs to the flow stays with opus: `docs/autonomous-flow.md`, `docs/flow/`, `docs/flow-scripts/` (its tests also), `docs/break-test-rules.md`, hooks, and briefs. The plan review and the final review of each other change stay with opus. The owner decided on 2026-12-07 that the review of a fix of a root cause of an issue of the milestone `[WSH] CI Stability` uses opus, also when the change has only test files.
- **The model of each agent is a checked input.** A sublead, an implementer, a fixer, a task reviewer, a gate runner, and a finisher use sonnet. `dispatch-check.mjs --role <role> --model <model>` refuses a model that its table does not permit for the role. Another model needs an owner rule, and its date in `--owner-rule <YYYY-MM-DD>` (the line `Owner-rule: <YYYY-MM-DD>` of the brief).
- **No opus for implementation.** The owner decided this on 2026-12-07. An opus agent writes no implementation code, also not for a task that is stuck.
- **A sonnet lead and an opus ruling agent.** The lead agent runs on sonnet. It dispatches, merges, and keeps the record. Each ruling (a decision on the scope of a plan, on a disputed or open finding of a review, on a root cause, on a question of the flow, or on a design) goes to one opus ruling agent. [`flow/rulings.md`](flow/rulings.md) defines a ruling and the brief of the ruling agent.
- A plan gets one review and one fix round. The rules for the rest are in [`flow/briefs-and-reviews.md`](flow/briefs-and-reviews.md).
- **Outline first, and a size limit.** A planner writes an outline of at most about 5 KB before the design. The design is at most about 5 KB for each task and 45 KB in total. See [The size of a plan](flow/briefs-and-reviews.md#the-size-of-a-plan).
- Features have priority. Work of R1 Tech Debt that is not a `Bug` issue is paused while feature work can start. When no feature work can start, start that work and send the owner a notice (see [A notice to the phone of the owner](flow/discovery-and-notices.md#a-notice-to-the-phone-of-the-owner)). This rule overrides [Work at the same time](flow/subagents.md#work-at-the-same-time). The owner decided this on 2026-12-07.
- **The lead dispatches and decides.** A subagent (sonnet) does the investigation of a failure, the read of logs, the diagnosis runs, and each fix that is longer than about 10 lines or that has a cause that is not known. The lead agent does inline only a change whose cause and text it knows, of at most 10 lines.
- **Small output in the lead context.** Each tool output stays in the context of the lead agent, and each later call reads it again until the next compact. The lead agent runs `quiet.mjs` for each build or test that it runs, and `ci-log.mjs` for each CI failure. It prints no full log and no list of files longer than 30 lines, and it reads a file with a range. A report of a subagent to the lead agent has at most about 15 lines. The detail goes in the report file.
- **Fewer lead calls and fewer wakes.** Use `ship.mjs` for each push. The scripts write the lead sheet: `dispatch-check.mjs` adds the row, and `land.mjs` drops it. Use `sheet.mjs` only for a change that no script makes. Put independent calls in one batch. Start the agents whose results are needed together in one turn, and act when the last one returns.
- **One line at the end of a turn.** The lead agent ends a turn with one line. It writes a status of at most 10 lines only when a change merges, when a stop occurs, or when the owner asks. The record is the board, the issues, and the lead sheet. The owner decided this on 2026-12-07.
- **One watcher for each pull request or run.** For a pull request, run only `land.mjs <number> ...` in the background (see "How a change is made"). It also waits for the run of `main` after the merge. Start no second watcher (`gh pr checks --watch`, `gh run watch`, `ci-log.mjs --wait`) for the same thing. A rerun of a run of `main` starts after `land.mjs` ends, so `ci-log.mjs --run <id> --wait` is the one watcher of that rerun.
- The weekly limit resets each Saturday at 19:00 America/Chicago (CST and CDT). The target is to use the full limit by the reset, and not before.
- Record each report of the owner with `usage-report.mjs add <percent>`. Run `usage-report.mjs status` at least every 4 hours of work. When it ends with exit code 3, follow [`flow/tokens.md`](flow/tokens.md).

## Where a change is permitted

- Permitted: `nodejs/wishem/`; `openspec/changes/`; `openspec/specs/wishem/`; `.changeset/`; `pnpm-lock.yaml`, and the catalog in `pnpm-workspace.yaml`; the entries of the Wishem packages in `.repo-kit.yml`, and the package list in the root `README.md` that `pnpm update-readme` writes; the entries of `turbo.json` and `.gitignore` that name a Wishem package or a path in `nodejs/wishem/`.
- Not permitted: each other place in the repository, the devcontainer, and the CI workflows. Ask in a discovery issue. Make the change only after the owner permits it.

Three more limits apply:

- Each new package is private. Do not publish to npm. A release to npm needs a discovery question that the owner answers with "yes". Prefer a different method, such as files on a GitHub release.
- A release of Wishem is a release on GitHub, on the condition that each npm package of Wishem is private. The rules for a release are in [`flow/release.md`](flow/release.md).
- The lead agent can merge the Version Packages pull request of changesets (the branch `changeset-release/main`, now #454). This is a temporary rule of the owner from 2026-11-29. It ends when the owner removes it. Before the merge, read [`flow/release.md`](flow/release.md): each package that the pull request bumps must be private.
- Run Godot in a Docker container. A local installation of a tool needs a discovery question.
- Do not close or rewrite an issue that this work did not create, with one exception: close an issue as replaced, with a link, when a merged specification covers it.

## When to ask the owner

The lead agent makes each design decision. It records the decision and its reason in `design.md` of the OpenSpec change.

Ask the owner only when the three conditions are all true:

1. More than one option is correct, and no option is clearly better.
2. A user of Wishem sees the difference.
3. The decision is very difficult to change later.

Also ask in each case that "Where a change is permitted" names.

These conditions are for a question about the product or the design. A question about operation (the caps, the pace, the usage, the resources, a restart, an experiment, a stall of the credentials) goes to the owner by mail. [`flow/discovery-and-notices.md`](flow/discovery-and-notices.md#the-channel-of-a-question) gives the channel of each question.

In each other case, decide. The lead agent can change the blueprint, and this includes text that has the label **Agreed**. Record each such change in the OpenSpec change that makes it.

## How a change is made

Each feature has an OpenSpec change and a specification. The `CLAUDE.md` of the repository gives the workflow. These rules replace parts of it:

- The lead agent does the brainstorm alone. It does not ask the owner the questions of the brainstorm.
- A change gets no break-test. After the merge, `after-merge.mjs` adds the library packages that the change touched to the break-test issues of the milestone `[WSH] Break-tests` (see [`flow/break-tests.md`](flow/break-tests.md)).
- The rules for the count of reviews and for what a reviewer checks are in [`flow/briefs-and-reviews.md`](flow/briefs-and-reviews.md#reviews).
- Run lint, the type check, and the tests only for the packages that the change touches. Example: `pnpm exec turbo run lint typecheck test --filter @thrashplay/wishem-core`.
- Run Prettier on the files that the change touches.
- **Receipt of the checks.** `check-change.mjs run` runs the checks of a change and writes a receipt (see [`flow/scripts.md`](flow/scripts.md#check-changemjs)). A reviewer may use a valid receipt in place of its own run of the same checks. The reviewer runs `check-change.mjs verify <receipt>` itself, in its own worktree, and uses the receipt only when the output is `RECEIPT valid`. The reviewer still does its own probes, its break checks, and each check that the receipt does not hold. The gate runner does the test guide, and the final reviewer does the steps that the gate rule gives it. A receipt for another commit does not count. The owner permitted this on 2026-12-01 (#1073).
- Do not run the pre-commit hook or the pre-push hook. Each agent session must have `HUSKY=0` in its environment, so that `git commit` and `git push` start no hook. Also commit and push with `--no-verify`. The hooks check each package of the repository.
- Open one pull request for each change. The checks of the pull request are the check of the other packages.
- The rules of `main` do not require that the branch is up to date (the owner chose option A of #1348 on 2026-12-07). When the milestone `[WSH] CI Stability` is done, ask the owner to turn the rule on again. The lead agent cannot change the ruleset. The CI run of `main` tests each commit since the last green run. When the rule is on, `merge-when-green.mjs` updates the branch and waits for the checks again.
- Use the REST API (`gh api repos/...`) for each read and write of GitHub that it can do. Do not poll with `gh pr checks`, `gh pr view`, or `gh issue view` (GraphQL). Use GraphQL only where REST cannot do the step (`gh project`, `gh pr ready`, and the one call that turns on the auto-merge of a pull request). Reason: GraphQL has one limit of 5000 points an hour for all agents, and the board writes need it.
- To push, run `node nodejs/wishem/docs/flow-scripts/ship.mjs "<message>" [--all | <path>...] [--no-push]` from the root of the worktree. It pushes only when `finish-check.mjs` prints no FAIL line, and it refuses `main` and a detached HEAD. After a failed CI run, run `ci-log.mjs --pr <number>` and read only its output.
- A planner runs `pnpm exec prettier --write` on the folder of the change before its commit. The check `merge-checks` of a pull request fails for one file that is not in the format.
- **A sublead runs the task loop.** The lead agent plans the change, reviews the plan, enters the worktree of the change, and starts one sonnet sublead. The sublead runs the tasks and ends after 4 tasks or at a stop. The lead agent keeps the owner messages, the rulings, the opus escalation, the break-tests, the gate before the final review, the final review, the merge, and the board of other work. The procedure is in [`flow/sublead.md`](flow/sublead.md).
- **The gate before the final review.** When the tasks of a change are done, the lead agent starts one sonnet gate runner in the worktree of the change. It writes the changesets, checks the task boxes, does each step of "The test guide", runs `check-change.mjs run --ui`, and runs `review-gate.mjs <change> --receipt <receipt>`. The opus final review starts only after the output `GATE pass`. The owner decided this on 2026-12-07. The rules are in [`flow/briefs-and-reviews.md`](flow/briefs-and-reviews.md#the-gate-before-the-final-review).
- Merge the pull request with a squash merge when each check is green. Then remove the worktree. The script `land.mjs` does these steps. The status `Done` comes from `board-sync.mjs`, not from the merge.
- **To merge a pull request that is ready**, run `land.mjs <number> (--issue <number>... | --no-issue) [--worktree <path> [--reports-copied]] [--row <match>]` one time, in the background. It runs `merge-when-green.mjs`, then `after-merge.mjs` with the same arguments. Then it waits until the run of `main` ends. It prints one line: `LAND <number> merged; after-merge ok; run <id> green; log <path>` (exit code 0), or a line with `NOT merged`, `after-merge FAILED`, `run <id> FAILED: <jobs>; ci log <folder>`, `run <id> not finished`, or `run <id> watch failed: <error>` (exit code 1). The folder holds the log of each failed job, and the log of `land.mjs` holds their failure lines. A run that a newer run of `main` replaced or that a person cancelled gives `run <id> cancelled` (exit code 0). When `after-merge.mjs` fails and prints a run, `land.mjs` waits for the run of `main` before it prints the line, so the report of the failed step comes when the run ends: this is the design, one line for each merge. Read the log only after exit code 1. Do no step after the merge by hand unless the line names it as failed.
- `merge-when-green.mjs <number>` turns on the auto-merge of GitHub with the squash method, and waits until the pull request is merged. The owner permitted the auto-merge on 2026-12-07 (#1370): the ruleset of `main` holds the required checks. The auto-merge has no REST call, so the script makes one GraphQL call. When GraphQL refuses it, the script merges through REST when the checks pass. Its last line is `<number> merged=<true|false>`. The exit code is 0 when the pull request is merged and 1 when it is not merged.
- **A CI flake gets a rerun, not an empty commit.** The owner gave the App the permission "Actions: write" on 2026-12-07 (#1363). `merge-when-green.mjs` reruns the failed jobs of a failed run (`POST repos/twin-digital/opus/actions/runs/<id>/rerun-failed-jobs`), one time for each pull request. For a run of `main`, the lead agent makes the same call one time. After a rerun of a run of `main`, run one `ci-log.mjs --run <id> --wait` in the background. `main-health.mjs` counts the first attempt of a run, so the flake stays in the count. Rerun only the newest run of `main`: before the call, make sure that `head_sha` of the run is the head of `origin/main`. A rerun of an older run publishes and deploys from an old commit. To test a permission for a rerun, use a failed run of a pull request, never a run of `main`. Reason: on 2026-12-07 the lead agent tested the permission of #1363 with an old run of `main`, and the publish job made the Version Packages pull request again from the old commit. When a check fails again after the rerun, the script turns the auto-merge off and stops. Each rerun is a flake record: the line of `land.mjs` names it (`rerun 1: <checks>`), and the script adds one line to `<state>/flakes.csv` (time, pull request, run, checks, `merged` or `failed again`). The triage of the milestone `[WSH] CI Stability` reads that file, and a check that is there two times gets a `Bug` issue. Then run `ci-log.mjs`, and start a fixer or create a `Bug` issue. Do not push an empty commit to start CI again.
- **At a dispatch**, give the options of `dispatch-check.mjs` in one line `Check:` of the brief, after the `Role:` line and the `Issue:` line: `Check: --implementers <n> --total <n> (--stability | --near-merge | --stability-running <n> --stability-ready <n>) [--row "<row>"]`. Make no separate call of the script. The [dispatch hook](flow/briefs-and-reviews.md#the-dispatch-hook) runs the check with the line. It refuses the dispatch on `DISPATCH no`, with the reasons. It also refuses a brief with no `Check:` line. Do not write `--role`, `--model`, `--owner-rule`, `--issue-number`, or `--issue` in the line: the hook gives them from the call, from the `Owner-rule:` line, and from the `Issue:` line (if the brief has no `Issue:` line, from the first `#<number>` of the description). The hook reads the `Check:` line and the `Issue:` line in the prompt, and then in each brief file that the prompt names. It reads the `Owner-rule:` line only in the prompt. In a row, write `\"` for a `"`. A delegation agent with no issue (a diagnosis, a break-test) needs no issue. A work role needs it in each mode. The roles and their models are in the table `ROLE_MODELS` of the script (see [`flow/scripts.md`](flow/scripts.md#the-scripts)). For an agent that takes an implementation slot, give `--stability`, `--near-merge`, or the two counts (see "The slots and the state of `main`"); the roles `gate-runner`, `final-review`, and `finisher` need none of them. For an agent that works on the milestone `[WSH] Token use` (#1072), the line is `Check: --for-token-use --milestone-slot <n> [--row "<row>"]`. For a delegation agent, the line is `Check: --delegation --total <n> [--row "<row>"]`. For a planner, the line is `Check: --delegation --total <n> (--stability | --stability-running <n> --stability-ready <n>)`. For a Fable slot, see "Limits on agents". Each count is of the agents that run BEFORE the new agent. `--implementers` and `--total` do not include the agents of #1072. `--milestone-slot` counts only the agents of #1072. With `--for-token-use`, the script checks only the slot count (cap 1) and the resources. A delegation agent takes no implementer slot, so `--delegation` checks only the total. A missing count that the mode needs, or a count that is not an integer, refuses the dispatch with the usage of the script. A resource log line that is not valid (wrong number of cells, no memory value, an age that is not from 0 to 3 minutes) gives `DISPATCH no`. The script checks the model of the role, the resource log, the disk, the caps, and the slot split of the state of `main`. For the roles `ruling`, `ab-judge`, `scout-runner`, and `scout`, it does not check the resource log or the disk. It gives `DISPATCH yes` or `DISPATCH no: <reasons>`. On yes, it adds the row of the lead sheet, with the role and the model, and the answer of the hook has the line `dispatch check: DISPATCH yes`. A dispatch makes no board write. If the sheet row fails, the hook refuses the dispatch with one line. The check is the last step of the hook that can refuse, so a refused dispatch adds no row. A subagent that starts an agent gets no check. The switch `gates.hookCheck` of `control/limits.json` turns the check of the hook off. When that switch is `false`, when the file `control/hook-off` exists, or when the settings file has no entry of the hook, run `dispatch-check.mjs --role <role> --model <model> [--issue-number <issue>] [--issue <issue>]` with the same options yourself, and start the subagent only after `DISPATCH yes`.
- **After a merge**, `land.mjs` runs `after-merge.mjs <number> --issue <number>... [--worktree <path> [--reports-copied]] [--row <match>]`. It confirms the merge, sets no status on the board (`board-sync.mjs` sets `Done`), prints the run of `main`, drops the row, and removes a clean worktree with its branch. As its last step it runs `break-test-issue.mjs --change --pr <number>`; the step runs also when an earlier step fails, and a failure of that step gives exit code 1 and stops no other step. `git worktree remove` deletes ignored files, so a file in `.superpowers/` blocks the removal until you run `agent-return.mjs` and give `--reports-copied`. It refuses a worktree that has files or commits that are not merged, the current directory, a locked worktree, and the branches `main`, the default branch, and a branch that another worktree uses. A rerun is safe.
- **For the steps of a finisher**, run `finish-change.mjs <change>` ([steps](flow/scripts.md#finish-changemjs)).
- **At the return of a subagent**, run `agent-return.mjs <worktree> <dest folder>`. It copies each file of `.superpowers/` up to 1 MB out of the worktree, except `triage-test-*`, `ci/`, `quiet/`, and `node_modules/`, and prints the number left out. Run it before you remove the worktree. If the worktree does not exist, it exits 1: an isolated agent with no tracked change loses its worktree, and you can recover its text from its transcript.
- The folder [`flow-scripts`](flow-scripts/) holds the scripts for these steps. [`flow/scripts.md`](flow/scripts.md) describes each one. Run each script with `node`, as its own command, with no pipe: a pipe gives the exit code of the last command of the pipe.
- Use each skill that the workflow names, as the skill is written. A brief does not replace a skill. See [`flow/briefs-and-reviews.md`](flow/briefs-and-reviews.md).
- When the lead agent does a step in a lighter form than the workflow gives, it tells the owner in the same message, with the reason.
- A change that a person can use or see has a section "The test guide" in its design, and each step of it that a program can do is also an automated test. The rules for these steps, and for the brief of each planner and reviewer, are in [`flow/briefs-and-reviews.md`](flow/briefs-and-reviews.md).

## The scope of a task

A task does what its issue and its plan say. Work on a task finds other things: a fault in code that the task did not change, an improvement, a minor finding of a review. Do not do them in the task, except the case of the final fix wave below. Reason: a task that grows causes rework, and its pull request is harder to review.

Correct a finding in the task only when one of these conditions is true:

- The review of the task gives the finding the level Critical or Important. The task is not complete until its review approves it.
- The change does not do what its specification says.
- A check of the pull request fails.
- A later correction needs a breaking change to an interface that the task adds.

One more case: the final fix wave of a change can fix a Minor finding when the finding is in a file that the change already touches and the fix takes less than about 15 minutes. A scoped re-review checks the fix, except a text-only fix (see [Reviews](flow/briefs-and-reviews.md#reviews)). The owner decided this on 2026-11-28 (#704).

For each other finding, create a follow-up issue, and add it to the project. The rules are in [`flow/briefs-and-reviews.md`](flow/briefs-and-reviews.md).

The brief of each subagent says: report each thing that is not in the scope of the task, and do not correct it. The lead agent decides which findings go into the final fix wave.

## The slots and the state of `main`

Owner decision of 2026-12-07 15:21 UTC. The state of `main` sets how many of the implementation slots go to fixes of the milestone `[WSH] CI Stability` (milestone 35), and how many to feature work. It replaces a full stop of feature work.

**The count.** Take the last 10 finished runs of `ci.yaml` on `main` (event push) that were created at or after 2026-12-07T15:21:25Z. Runs before that time do not count (a clean slate). Count only the conclusions `success` and `failure`. A cancelled run does not count. A failure counts only when a check job failed (`lint-build-test` or `ui-tests`: build, lint, test, and the UI tests). A failure of only a `publish` or a `deploy` job does not count. With fewer than 10 such runs, count the failures of the runs that exist: the state is Stable until 3 failures exist.

| State of `main`                                                     | Slots for CI Stability fixes                          | Slots for feature work                                                  |
| ------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------- |
| Stable: 0 to 2 failed                                               | at least 1                                            | the rest                                                                |
| Unstable: 3 to 5 failed                                             | at least 2                                            | the rest; no new planner while a reserved slot has no CI Stability work |
| Broken: 6 or more failed, or the same test fails in 3 runs in a row | all, except work that is in the final review or later | none new, and no new planner, while a CI Stability issue is ready       |

- **No idle slot.** In each state, when no CI Stability issue is open and ready to start, the reserved slots go to feature work.
- "At least 1" in the state Stable is the owner rule of 2026-12-07 08:00 UTC: one fix of the milestone `[WSH] CI Stability` is always in work while the milestone has an open issue that can start.
- "Feature work" in this rule is each implementation work that is not a fix of the milestone `[WSH] CI Stability`.
- Work that is in the final review or later continues in each state: the gate runner, the final review, the fixers and the re-reviews of the final fix wave, a fixer after a gate that failed, the finisher, and the merge. The roles `gate-runner`, `final-review`, and `finisher` are exempt from the split. For each other agent of such a change, give `--near-merge` to `dispatch-check.mjs`. Use it only when the change has a `GATE` output or a final review report. A sublead that runs finishes its tasks.
- A run that was run again counts by its first attempt: a rerun that passes does not remove the failure from the count.
- **The script counts.** `node nodejs/wishem/docs/flow-scripts/main-health.mjs` prints the state and the split, for example `MAIN unstable: 4 of the last 10 runs failed; CI Stability slots: at least 2; feature slots: the rest`. For "the same test", it reads the logs of the failed check jobs of the newest 3 runs when the 3 failed.
- **The dispatch check applies it.** For an agent that takes an implementation slot, and for a planner, give `dispatch-check.mjs` one of these: `--stability` (the work is a fix of the milestone), or `--stability-running <n>` (the CI Stability agents that run now) and `--stability-ready <n>` (the open CI Stability issues that can start now and have no agent). The script reads the state of `main` and answers `DISPATCH no: main is <main-state> ...` when the new agent would take a reserved slot. The lead agent does not count the runs by hand.

## When to stop

Stop and tell the owner in each of these cases:

- A milestone fails its final review two times.
- The checks on `main` stay red after one attempt to correct them.
- The credentials do not work. Read `<creds-status>/`. Continue with the work that needs no credentials, and do not try a different way to get access.
  - The lead agent knows that the vended credentials stalled when a file in `<creds-status>/` says `stalled`, or when `gh` has no token.
  - Send one notice to the owner (see [A notice to the phone of the owner](flow/discovery-and-notices.md#a-notice-to-the-phone-of-the-owner)). Do not send a second notice for the same stall.
  - Go on with the local work: applies and reviews. A step on GitHub waits (a push, a pull request, a merge, an issue, the board).

After each stop, do a retrospective. A subagent that stops because of a usage limit gets one notice to the owner, but no retrospective.

## How a session continues the work

The state of the work is not kept in a summary. Each kind of state has one place, and a script reads the places. The state folder `<state>` is on a mount that survives a rebuild of the devcontainer. The home folder does not. The files `<notice-keys>` and `<user-settings>` and the folder `<owner-rules>` are in the home folder, so they survive a rebuild only if the owner restores the home folder.

The places:

- The tasks, their status, milestones, and blockers: the project and the relations of the issues. An order between two changes that the relations do not show: a "blocked by" relation, which the lead agent removes when the order is met.
- A product question or a review for the owner: an issue of the type `Question` or `Review`, with the owner as assignee.
- A message between the lead agent and the owner that waits, and each question about operation: the mailbox, `<state>/mail`. A message with no ack is in `to-lead/` or `to-concierge/`. `log.csv` holds each send and each ack.
- The short standing rules of the owner, the due items, the numbers of the owner, and the state of each experiment: the control folder, `<state>/control`. The owner and the concierge write it. The lead agent reads it and changes no file of it by hand. `due.mjs done <id>` writes the stamp of a due item. An item with `at` moves to `due/done/`. A second `done` on a moved item exits with code 1.
- A decision of the owner about the process: this file. About the product: `rules.md`, or the specification that it changes.
- A change in work (the task, the base commits, the rulings, the findings that wait): its ledger.
- A fact for the next retrospective: [Process notes](https://github.com/twin-digital/opus/issues/521).
- The work of the lead agent that is not in a ledger (each running subagent with its id, its change, and the step on its return; the queue for a free slot; the list `Open promises`; the steps after a merge; the owner rules that are not yet in this file): the lead sheet, `<state>/lead.md`.

Rules that keep these places complete:

- A decision of the owner is recorded when it is in one of these places on `main`, or in a comment on the issue that it changes. A decision that is only in the conversation of a session, or only in the lead sheet, is not recorded. At each new rule of the owner, add a note with the rule and its time to **Process notes** at once. A cap or a limit of the owner applies from `control/limits.json`. Put its number into this file in the next pull request of the flow. `control.mjs check` prints one line `DIFFERS ...` for each number of `limits.json` that differs from this file. Reason: the caps of 2026-12-08 were only in the lead sheet for 8 hours, with the text "apply by hand", and `dispatch-check.mjs` held the older caps.
- A rule that the concierge writes to the control folder is recorded: `control.mjs` adds one line to `changes.log` and posts the note on **Process notes**. The lead agent adds no second note for it. A cap or a limit of the owner still goes into this file in the next pull request of the flow.
- Add one comment of one or two lines to [Process notes](https://github.com/twin-digital/opus/issues/521) at once after each of these events: a pull request needs more than two rounds of corrections; a review finds a fault that an earlier step could find; a subagent does a task again or fails because its brief lacks a fact; a rule of this file is not clear or two rules disagree; the owner corrects a decision or says that a question was not necessary; a task is blocked for a reason that is not a discovery question; the container stops or the memory is too low to start a subagent.
- Push the branch of a change as a draft pull request when the plan is committed. The plan and each later commit are then not only on one computer.
- Commit the ledger of a change in the folder of the change, as `ledger.md`, after each task and before each push. It is archived with the change, as the record of the rulings.

To start or to continue a session:

1. Read the lead card, [`flow/lead-card.md`](flow/lead-card.md), which the resume hook gives. Read a section of this file at the event that the index of the card names. When a start has no card, read this file in full.
2. Run `node nodejs/wishem/docs/flow-scripts/state.mjs`. It prints the time of the next retrospective (or `RETROSPECTIVE DUE`), the items of the project that are in work or blocked, the open pull requests with their checks, each worktree of this work with the last lines of its ledger, the issues that wait for the owner, the break-test issues, the processes that stayed alive, and one line with the path of the lead sheet. `--sheet` prints the lead sheet.
3. For each change in work, read its ledger in full.
4. Read the comments that the owner added to an issue of the type `Question` or `Review` since the last session, and apply each answer.
5. Continue with each task that is not blocked, to the limit of subagents.

After a summary of the context, read the card again and do steps 2 to 4 again. A summary can lose the steps that this file gives for each event: the commit of `ledger.md` after each task, a note in **Process notes**, and the note of the sheet.

**The mail of the lead agent.** The owner decided on 2026-12-09 that the owner talks with the concierge, a second session, and not in the terminal of the lead agent. The rules are in [`flow/concierge.md`](flow/concierge.md).

- The lead agent does not poll the mailbox. The resume hook prints one line when mail waits, at the start of a session and after each compact: `MAIL <n> for the lead ...`.
- When a hook prints that line, run the command of the line (`mail.mjs read --as lead`).
- Apply each message. Then ack it: `node nodejs/wishem/docs/flow-scripts/mail.mjs ack <id> --as lead`. Do not ack a message before you apply it. When the work of the message is not done and the turn cannot finish it, add one item to the `Open promises` line of `lead.md` first, and name it in the note (`--note`) by its mail id or its issue number. `mail.mjs ack` refuses a note that has the word `queued`, `applying`, `will`, `later`, or `waits` and names no item of that line. The line format is in [`flow/concierge.md`](flow/concierge.md#the-ack-rule).
- A message with no ack stays in the mailbox, and the hook prints the line again. Thus a compact between the read and the ack loses no message.
- To tell or to ask the owner, send mail to the concierge. Each such mail can send a notice to the phone of the owner (see [When to send a notice](flow/discovery-and-notices.md#when-to-send-a-notice)).

A summary must not be the only record of the work of the lead agent. Then a summary with a general hint, such as "continue as lead agent", is sufficient:

- Keep the lead sheet current at each dispatch, at each return of a subagent, at each merge, and at each new rule of the owner. `dispatch-check.mjs --row` adds the row of a new agent, and `land.mjs --row` drops it at the merge. Use `sheet.mjs` for each other change. Keep the sheet at about 5 KB: it holds only the block "Lead now", the running agents, the next steps, the list `Open promises`, and the owner rules that are not yet in this file. The time of the last retrospective is not in the sheet (see [retrospective](flow/retrospective.md#when-to-do-a-retrospective)). `sheet.mjs` prints a warning above 6000 bytes. Then move the done rows and the old lines to a file in `<state>/archive/`. They are also in the ledger, the issue, or the pull request. Run `state.mjs --sheet` to print it.
- The owner starts the session of the lead agent with the command of [`flow/starting-the-lead.md`](flow/starting-the-lead.md), which uses `--settings <state>/lead-settings.json`. The file holds `model` `claude-sonnet-5-5` and `autoCompactWindow` 200000, so that a compact occurs near 165k tokens. It also holds a `SessionStart` hook with the matcher `startup|clear|compact|resume`, which runs `<state>/resume-hook.mjs`, and a `PreCompact` hook with the matcher `auto`, which runs `<state>/no-subagent-compact.mjs`. The global `<user-settings>` has no resume hook for this work. No subagent compacts: the `PreCompact` hook ends with exit code 2 when its input has `agent_id`, because the window of `lead-settings.json` also applies to subagents. The resume hook adds steps 1 to 4, the lead sheet, and the event checklist of the memory to the context after each summary. It also adds the mail line, the due items that are due, and the rules of the control folder for the lead agent. The main checkout is not current, so the hook copies this file and `state.mjs` from `origin/main` to `<state>/main/`, and each file of `docs/flow/` to `<state>/main/flow/`. Steps 1 and 2 use these copies.
- The resume hook gives the lead agent the lead card, [`flow/lead-card.md`](flow/lead-card.md), in place of a full read of this file. The card holds the role, the turn, the limits, and an index of the sections to read for each event. Read one section at the event that the index names. After a compact, the lead agent does not read this file in full. A test, `flow-scripts/lead-card.test.mjs`, checks that each index line names a section that exists.
- If the resume hook does not give the card, read this core file only. Then read a file of `flow/` at the event that the list names.
- The lead agent delegates each long read (a log, a ledger of more than 100 lines, a long file, a long list) to a subagent, and reads the short report.
- After a summary, trust the lead sheet over the summary where they differ.
- **The agents of an earlier session.** After a compact, do not start a subagent that the lead sheet shows as running. Wait for its notification. After a new start or a resume of the lead session, an agent of the earlier process is not running, and its notification does not come. Compare each row that says running with `ListAgents`. Do not wait for a notification. For each agent that is not running, read its worktree and its report file. Then start the agent again, or do the next step of the change. Update the row. Then dispatch into each free slot.
- **The idle event.** One turn handles one event: a return of an agent, a mail, a due line, or a free slot. When a slot is free and no return waits, the lead agent chooses the next work and dispatches.
- **The heartbeat.** The [heartbeat](flow/starting-the-lead.md#the-first-steps-of-the-lead-agent) reads the mail, runs `due.mjs lines`, and does each item. It keeps the lead sheet true. It ends with a dispatch into each free slot, under the caps and the pace, with `dispatch-check.mjs` first. Each brief has the line `Check:`, and the dispatch hook runs `dispatch-check.mjs` with that line.
- **Open promises.** A mail can ask for work that the lead agent cannot finish in the turn. Then, before the lead agent runs `mail.mjs ack`, it adds one line to the list `Open promises` of the lead sheet: the mail id (when a mail started the work), the next step, and what the step waits for. This line is the application of the message. A note on the ack, such as `queued`, names this line. The lead agent removes the line when the work is done. At each return of an agent and at each heartbeat, the lead agent removes each promise that is done, and removes or corrects each row that is not true: an agent that is not running (check with `ListAgents`), and a change that merged. For an agent that is not running, also follow the step "The agents of an earlier session" above: read its worktree and its report file, then start it again or do the next step.
