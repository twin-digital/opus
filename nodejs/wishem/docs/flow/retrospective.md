# Retrospective

Read this file before you do a retrospective, add a note to Process notes, or change a procedure of [`autonomous-flow.md`](../autonomous-flow.md).

A retrospective examines this process, not the product. Its result is a change to `autonomous-flow.md`, to a file of `flow/`, to a brief, or to nothing.

## Notes during the work

The issue [Process notes](https://github.com/twin-digital/opus/issues/521) holds the notes. The events that need a note are in "How a session continues the work" of [`autonomous-flow.md`](../autonomous-flow.md#how-a-session-continues-the-work). Add one comment, of one or two lines, immediately after each of them.

Reason: a session loses the details of an event when its context is summarized. A note that is written at the time of the event stays.

## When to do a retrospective

- After each 8 hours of wall-clock time since the end of the period of the last retrospective, while the lead agent runs. The owner decided this on 2026-12-07, because milestones close too rarely. The record of the end of a period is the line `**Period end:** <YYYY-MM-DDTHH:MMZ>` in the result comment of the retrospective on **Process notes**. `state.mjs` reads the newest such line and prints `RETROSPECTIVE DUE` when the period ended 8 hours ago or more. Reason: the time was a row of the lead sheet. A cut of the sheet on 2026-12-08 moved the row to the archive, and no retrospective ran from 2026-12-07 20:40 UTC to 2026-12-09 04:00 UTC.
- Immediately after each stop that [When to stop](../autonomous-flow.md#when-to-stop) names.

The period of a retrospective starts at the end of the period of the last retrospective. When a milestone is complete, its review issue links the retrospective comments of its period. The milestone gets no separate retrospective, because the 8-hour retrospectives already examined each part of its period.

## How to do a retrospective

1. Collect the facts for the period: the number of rows that `control/ruling-skips.csv` got in the period, for the lead agent and for the subagents (`node nodejs/wishem/docs/flow-scripts/control.mjs gates | grep '^G2 '` gives the total and the two numbers in one line: `skips <total> (lead <n>, subagent <m>)`), the number of changes, the rounds of corrections for each pull request, the faults that each review found, the discovery questions and how long each one blocked a task, the notes in **Process notes**, the tokens of the period by change and by model (`token-log.mjs`), the weekly pace (`usage-report.mjs status`), the table of `compact-stats.mjs --windows 200000,250000` (see [tokens](tokens.md#tools)), the report of `compact-log.mjs` (run `record` first; the cost, the saving, and the break-even calls of each compact), each measure of resource use (memory pressure, swap, and the timeouts of tests and browsers), and each gap of a plan that a task review or a final review found (see [The token budget](../autonomous-flow.md#the-token-budget)). Compare the planning units, the tasks, and the gaps found late of the plans before 2026-11-30 and after it (see [The size of a plan](briefs-and-reviews.md#the-size-of-a-plan)). Compare the units, the faults found late, and the time of the changes that a sublead ran with #926 (see [sublead](sublead.md#the-audit)). Then review the lead fault pool. Run `node nodejs/wishem/docs/flow-scripts/lead-fault.mjs rotate`. When it prints a pool file, run `node nodejs/wishem/docs/flow-scripts/lead-fault-review.mjs <pool file>`, and read the notes file that its last line names. Each real fault of the notes is a fact of the period. When `rotate` prints `no pool file`, the fact is "lead faults: no pool". When the review exits with a code that is not 0, the fact is "lead faults: review failed (exit <code>)", and the pool file stays in `lead-faults/done/` for a run by hand.
2. For each note and each fact that is not usual, find the cause. Ask which rule, which brief, or which missing rule permitted it. Find the cause of each real lead fault of step 1 the same way.
3. Decide if the lead agent can keep the token pace inside the hard caps of `control/limits.json` (the limits of the owner, see [limits](limits.md)). If it cannot, send a `question` mail to the concierge that asks the owner again (see [An operation question](discovery-and-notices.md#an-operation-question)). Give the facts of resource use and pace in the mail.
4. Run the Minor review. Run `node /workspace/.agent/wishem/tools/minor-log.mjs rotate`. When it prints a pool file, run `node /workspace/.agent/wishem/tools/minor-review.mjs <pool file>`, and put its line in the report of step 7. The script discards a finding that will not become a user-facing problem or that a future code review finds again, and promotes the others to an issue in `[WSH] R1 Tech Debt`.
5. Select at most three improvements. Prefer an improvement that removes a cause to one that adds a check.
6. File each improvement as one issue in milestone 49 '[WSH] Retro items': type Task, label `app:wishem`, title 'Flow: ...' or 'Tools: ...', and a body with the source (the retrospective comment and the cause), the problem, and a 'Done when' checklist. First search the open issues of milestones 44, 45, 46, and 49, and add a comment to an issue that exists. An improvement that changes an owner rule, a cap, a limit, or an owner label gets the line 'Needs the owner: <what>'; the lead asks the concierge before it builds such an issue. Use `gh api` with `GH_ORG=twin-digital`. A change to `autonomous-flow.md`, `flow/`, or the briefs follows "Changes to this process".
7. Write the result in one comment on **Process notes**: the line `**Period end:** <YYYY-MM-DDTHH:MMZ>`, the period, the notes that the retrospective used, the facts, the heading line `## Lead faults (...)` of the notes of step 1 (or the fact of no pool or of a failed review), the causes, the issues that were filed (with their numbers), and the improvements that wait for the owner. After a stop, also write the result in the message to the owner.
8. Run `state.mjs` and make sure that it prints the next retrospective time from the comment of step 7.

## Changes to this process

- The lead agent can change a procedure of `autonomous-flow.md` or of `flow/` with no question. Examples: the parts of a discovery issue, the events that get a note, the content of a brief.
- A change that makes a limit of the owner less strict needs a discovery question. These limits are: [Limits on agents](../autonomous-flow.md#limits-on-agents), [Where a change is permitted](../autonomous-flow.md#where-a-change-is-permitted), [When to ask the owner](../autonomous-flow.md#when-to-ask-the-owner), [When to stop](../autonomous-flow.md#when-to-stop), and the rule to open a pull request and to wait for green checks before a merge.
- Divide a section of `autonomous-flow.md` or of `flow/` into a skill in `nodejs/wishem/.claude/skills/` when a subagent needs the section, or when the section is longer than this file can hold clearly.

## Why the lead agent repeats the steps after a summary

On 2026-11-29, after a summary at about 12:15 UTC, the lead agent did no commit of a ledger for nine tasks, wrote no note for four events, and did not set the status of two issues, until the owner asked (#521). The steps are in "How a session continues the work" of [`autonomous-flow.md`](../autonomous-flow.md#how-a-session-continues-the-work).
