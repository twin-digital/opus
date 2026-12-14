# The sublead

Read this file before you start a sublead, and when a sublead ends. The owner decided on 2026-11-30 (decision B) that a sublead runs the task loop of a change.

A **sublead** is a sonnet subagent. It runs the tasks of one change in the worktree of the change. The lead agent does the rest.

## The split of the work

1. The lead agent plans the change and reviews the plan. In a new milestone, the agent of the planning issue plans the change (see [The planning issue of a new milestone](../autonomous-flow.md#the-planning-issue-of-a-new-milestone)). The lead agent enters the worktree of the change with `EnterWorktree`. It starts one sublead: the custom agent `sublead` (sonnet), which is the only agent with the tool `Agent`.
   - Give the brief of the sublead the line `Check:` with the counts (see [At a dispatch](../autonomous-flow.md#how-a-change-is-made)). The dispatch hook runs `dispatch-check.mjs` with it. The check refuses another model, and it refuses a sublead that would take a slot that the state of `main` reserves for CI Stability work (see [The slots and the state of `main`](../autonomous-flow.md#the-slots-and-the-state-of-main)). A sublead on another model needs an owner rule (the line `Owner-rule: <YYYY-MM-DD>` of the brief). Reason: five subleads ran on opus from 2026-12-05 to 2026-12-07 with no owner rule, for 44 weighted units.
   - Start the sublead only when each change that the plan depends on is merged, and no open pull request of other work changes a file that the plan changes (`gh api --paginate 'repos/twin-digital/opus/pulls/<number>/files?per_page=100' --jq '.[].filename'` for each open Wishem pull request). Else the planned change waits, and the lead sheet records the pull request that it waits for. Merge `main` into the branch of the change before the sublead starts. Reason: on 2026-12-07 the first sublead of #1272 stopped, because its plan needed #1347, an open pull request that changed the same files.
2. The lead agent keeps these steps: the owner messages, the rulings (see [rulings](rulings.md)), the opus escalation, the break-tests, the gate runner and the final review, the merge, and the board of other work.
3. The sublead runs the task loop. The ledger of the change is the only resume point.

## The task loop

For each task, the sublead does these steps:

1. Check the memory and the memory pressure (the resource log, see [limits](limits.md)).
2. Start the implementer (sonnet).
3. Start the reviewer (sonnet). Start a new fixer (sonnet) if the review has a finding to fix. Then start the re-review. A text-only fix (see [Reviews](briefs-and-reviews.md#reviews)) needs no re-review. Give its commit to the lead agent in the report.
4. Write the triage lines (see [The triage](#the-triage)).
5. Update the ledger. Make no board write: `board-sync.mjs` sets `In Progress` and `Done`.
6. Push with `ship.mjs`.

Rules for the children:

- The sublead ends its turn while a child works. The notification of the child wakes the sublead. The sublead does not poll and does not use a wait loop. The lead agent tested this on 2026-11-30.
- The sublead starts a new agent for each fix. It gives the new agent the report file of the earlier one. It never sends a message to an agent that stopped.
- The sublead starts each child as the custom agent of its role (`implementer`, `task-review`, `fixer`, `re-review`), with the name as `subagent_type`. The agent holds the model. The dispatch hook adds the rules of the owner to the brief of each child (see [The dispatch hook](briefs-and-reviews.md#the-dispatch-hook)). The sublead puts `#<change>` and the task number in each description, for example `#897 T3 implementer`. `token-log.mjs` and the gate G2 read the change from the description.
- A fixer brief that names a Critical or Important finding needs a rulings file of the change or the line `No-ruling: <reason>` (gate G2, see [The ruling gates](rulings.md#the-ruling-gates)). When the review gives the correction and the fix changes no design, specification, or scope, the sublead writes `No-ruling: the review gives the correction`. In each other case the sublead stops and reports the finding to the lead agent.
- The children start no agents. The sublead is the only exception to the rule that a subagent starts no subagent.
- Each child follows the rules of `nodejs/wishem/CLAUDE.md`. The sublead writes the rules of the task in the brief of the child.

## When the sublead ends

The sublead ends in one of these cases:

- It did 4 tasks.
- The tasks are done.
- A stop: a plan fault, a design choice, work outside the scope, a Critical finding, an Important finding that is open after two fix rounds, a blocked task, or resources over the limit.

The lead agent starts a new sublead from the ledger for the next tasks. The ledger is the only resume point. The sublead commits the ledger before it ends.

The report of the sublead has at most 15 lines, plus the triage lines of the tasks that it did. The full reviews stay in files.

## The slots

- One implementer slot is one sublead. The sublead holds the slot until it ends. It holds the slot also while a review runs. It runs one implementer or fixer at a time.
- An implementer or a fixer that the lead agent starts also counts against the cap (see [Limits on agents](../autonomous-flow.md#limits-on-agents)).
- Each sublead takes two places of the total: itself and its current child.
- [Limits on agents](../autonomous-flow.md#limits-on-agents) gives the present caps. The owner set 3 implementation slots and 9 subagents in total at one time on 2026-12-08 at 20:10 UTC ([note](https://github.com/twin-digital/opus/issues/521#issuecomment-7540099985)). The owner set 4 UI test runs (`test:ui` or Playwright) at one time on 2026-12-11 at 14:58 UTC. The cap of UI test runs is `caps.uiRuns` of `limits.json`. The lead agent set 2 heavy slots (the file `heavy-slots`) on 2026-12-08 at 19:58 UTC for the 24 GB host. With a cap of 3, at most 3 subleads run at one time. They take 6 places of the total of 9.
- While a sublead runs, the lead agent stays in the worktree of that change. For other work, it starts only agents with their own isolated worktree. It enters a different worktree only after the sublead ends.
- Subleads do not coordinate with each other. There is no lease script.
- Before the lead agent starts a second sublead, it tests that each sublead stays in its own worktree while the lead agent enters a different one. A sublead that wakes gets the worktree in which the lead agent is at that time (see [subagents](subagents.md)).

## The triage

Each reviewer writes its findings to its report file, `.superpowers/<task>-review.txt` in the worktree. Each finding has one line in this format:

```text
Finding T3-I1: the claim of the finding in one sentence
```

- The ID is `T<task number>-<severity letter><number>`. The severity letter is `C` (Critical), `I` (Important), or `M` (Minor). Examples: `T3-C1`, `T3-I2`, `T3-M1`.
- A re-review continues the numbers of the IDs. An ID is not used twice in the review files of a change.
- Each review file has exactly one line `Findings: <n>`. The number `n` is the number of distinct finding IDs in that file. A review with no finding has `Findings: 0`.
- A line that starts with `Finding` or with `- Finding ` has the exact format above. A `Findings:` line is the exception. Other lines are free text. The check ignores them.

The sublead writes one line for each ID in `openspec/changes/<change>/triage.md`:

```text
T3-I1 | I | the claim in about 10 words | fixed | the reason
```

- The five fields are the ID, the severity letter, the claim, the disposition, and the reason. A space, a bar, and a space separate them.
- The severity letter is the letter of the ID.
- The disposition is `fixed`, `deferred`, `rejected`, or `escalated`.
- The reason is not empty.
- Each ID has one line, and each line has an ID of a given review. A line that starts like an ID (`T3-I1 ...`) has this format.

Rules for the dispositions:

- The sublead can defer a Minor finding only. The reason has the text `follow-up`, for example `follow-up logged`. The reviewer already logged the finding with `minor-log.mjs` (rule R-042, see [Reviews](briefs-and-reviews.md#reviews)). The sublead does not log it again and creates no issue for it.
- The sublead rejects no Critical or Important finding.
- An Important finding is fixed and re-reviewed, or escalated. A text-only fix needs no re-review.
- A Critical finding has the disposition `escalated`, at once. This is a stop. Any other disposition of a Critical finding is a failure.

The sublead runs `node nodejs/wishem/docs/flow-scripts/triage-check.mjs openspec/changes/<change>/triage.md <review file>...` before it ends. It gives the lines to the lead agent. It commits the triage file with the ledger.

## The audit

- For #897, tasks 1 to 4: an opus agent compares each disposition with the review and the diff. It reports only the disagreements.
- For later changes, the lead agent audits a sample.
- The retrospective compares the units, the faults found late, and the time of the changes that a sublead ran with #926 (see [retrospective](retrospective.md)).
- If a sublead is worse, the lead agent takes the loop back from the ledger and tells the owner.
