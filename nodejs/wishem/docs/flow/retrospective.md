# Retrospective

Read this file before you do a retrospective, add a note to Process notes, or change a procedure of [`autonomous-flow.md`](../autonomous-flow.md).

A retrospective examines this process, not the product. Its result is a change to this file, to a brief, or to nothing.

## Notes during the work

The issue [Process notes](https://github.com/twin-digital/opus/issues/521) holds the notes. Add one comment, of one or two lines, immediately after each of these events:

- A pull request needs more than two rounds of corrections before its checks are green.
- A review finds a fault that an earlier step could find.
- A subagent does a task again, or fails because its brief lacks a fact.
- A rule of this file is not clear, or two rules disagree.
- The owner corrects a decision, or says that a question was not necessary.
- A task is blocked for a reason that is not a discovery question.
- The container stops, or the memory is too low to start a subagent.

Reason: a session loses the details of an event when its context is summarized. A note that is written at the time of the event stays.

## When to do a retrospective

- When a milestone is complete, before you create its review issue.
- Immediately after each stop that [When to stop](../autonomous-flow.md#when-to-stop) names.

Do not do a retrospective for each pull request or at fixed times. One pull request gives too little data, and the quantity of work in a period of time is not constant.

## How to do a retrospective

1. Collect the facts for the period: the number of changes, the rounds of corrections for each pull request, the faults that each review found, the discovery questions and how long each one blocked a task, the notes in **Process notes**, the tokens of the period by change and by model (`token-log.mjs`), the weekly pace (`usage-report.mjs status`), and each gap of a plan that a task review or a final review found (see [The token budget](../autonomous-flow.md#the-token-budget)).
2. For each note and each fact that is not usual, find the cause. Ask which rule, which brief, or which missing rule permitted it.
3. Select at most three improvements. Prefer an improvement that removes a cause to one that adds a check.
4. Make the improvements in one pull request that changes this file or the briefs. See "Changes to this process".
5. Write the result in the review issue of the milestone: the facts, the causes, the improvements that were made, and the improvements that wait for the owner. After a stop, write the result in the message to the owner.
6. Add a comment to **Process notes** that says which notes the retrospective used.

## Changes to this process

- The lead agent can change a procedure of this file with no question. Examples: the parts of a discovery issue, the events that get a note, the content of a brief.
- A change that makes a limit of the owner less strict needs a discovery question. These limits are: [Limits on agents](../autonomous-flow.md#limits-on-agents), [Where a change is permitted](../autonomous-flow.md#where-a-change-is-permitted), [When to ask the owner](../autonomous-flow.md#when-to-ask-the-owner), [When to stop](../autonomous-flow.md#when-to-stop), and the rule to open a pull request and to wait for green checks before a merge.
- Divide a section of this file into a skill in `nodejs/wishem/.claude/skills/` when a subagent needs the section, or when the section is longer than this file can hold clearly.

## The steps after a summary of the context

After a summary of the context, do steps 1 to 4 again. A summary keeps the state of the work, but it can lose the steps that this file gives for each event: the commit of `ledger.md` after each task, a note in **Process notes**, and the status on the board. Reason: on 2026-11-29, after a summary at about 12:15 UTC, the lead agent did no commit of a ledger for nine tasks, wrote no note for four events, and did not set the status of two issues, until the owner asked (#521).
