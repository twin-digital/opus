# Rulings and the trial of a sonnet lead

Read this file before you make a ruling, at the start of each session of the trial, and when the trial ends.

The owner decided on 2026-12-07 to try this setup for 24 hours (recommendation R1 of the process review of 2026-12-07, #1376). The lead agent runs on sonnet. It dispatches, merges, and keeps the record. One opus **ruling agent** makes each ruling.

## What a ruling is

A ruling is a decision that needs judgement and that the rules of the flow do not give. These decisions are rulings:

- **The scope of a plan.** To decompose an outline or to keep it as one change. To start a plan that depends on one interface of a change that is not fully planned. To drop, split, or move a requirement or a task.
- **A finding of a review.** The disposition of each Critical or Important finding of a plan review or of a final review, when the review gives no correction, or the correction changes the design, a specification, or the scope. A finding that a sublead escalated. A finding that an author or a fixer disputes. The Minor findings that go into the final fix wave, when the 15-minute rule does not decide it.
- **A root cause.** The choice between two or more possible causes of a failure. The decision that a fix did not remove the cause. The decision to close or to keep an issue of the milestone `[WSH] CI Stability`.
- **A question of the flow.** A rule that is not clear. Two rules that disagree. A step in a lighter form than the workflow gives. A change of a procedure of the flow.
- **A design decision** that "When to ask the owner" gives to the lead agent, and the decision that a question goes to the owner.

These are not rulings. The lead agent does them:

- A dispatch, the order of the work by the rules of [subagents](subagents.md), a merge, the board, the lead sheet, a notice.
- A rule that has one reading. A correction that the review gives in exact text and that changes no design, specification, or scope.
- The answer of a script (`dispatch-check.mjs`, `review-gate.mjs`, `main-health.mjs`).

When the lead agent is not sure that a decision is a ruling, it is a ruling.

## How the lead agent asks for a ruling

1. Collect the questions of one event (one review, one diagnosis, one escalation) in one brief. One ruling agent answers all of them. Do not start one agent for each question.
2. Run `dispatch-check.mjs --delegation --total <n> --role ruling --model opus`.
3. Start one agent `ruling` (`subagent_type`; the agent holds the model opus) with the description `#<change> ruling <step>`, for example `#1272 ruling final`. For a ruling that has no change, use the issue number. At most one ruling agent runs at one time.
4. On its return, write each ruling as a `Ruling:` line in the ledger of the change, and apply it. The lead agent does not change a ruling. When a ruling cannot be applied, ask for a new ruling with the reason.

## The brief of the ruling agent

The brief has at most about 1 KB, plus the questions. It holds:

- Each question in one sentence, with an ID (`R1`, `R2`). The options, when the lead agent knows them.
- The paths of the evidence: the review report, the ledger, `design.md` and `tasks.md` of the change, the diagnosis report. The agent reads them. The brief does not copy them.
- The rule of the flow that applies, as a file and a section, and the links to the rules of the owner (see [The rules of the owner in a brief](briefs-and-reviews.md#the-rules-of-the-owner-in-a-brief)).
- The path of the rulings file: `/workspace/.agent/wishem/reports/<change>/<change>-<step>-rulings.txt`.

The agent `ruling` ([`agents/ruling.md`](agents/ruling.md)) holds the limits (read only; no change of a file of the repository; no subagent; no heavy command; at most 40 tool calls) and the form of the answer. The brief does not repeat them.

The ruling agent writes one entry for each question to the rulings file:

```text
Ruling R1: <the decision in one sentence>
Reason: <one or two sentences>
Do: <the exact step for the lead agent, a fixer, or the finisher>
```

A question that only the owner can answer gets `Ruling R1: ask the owner`, with the text of the Question issue. The report of the ruling agent to the lead agent has at most 15 lines: one line for each ruling, and the path of the file.

## The trial

- **Start.** The trial starts when the owner starts the lead session on sonnet (see [starting-the-lead](starting-the-lead.md)). As its first step, the lead agent writes the line `TRIAL R1 start: <UTC time>, end: <start + 24 hours>` in the block "Lead now" of the lead sheet, and adds the same line as a comment on [Process notes](https://github.com/twin-digital/opus/issues/521).
- **End.** The trial ends 24 hours after the start. The hours in which the session does not run count.
- **During the trial.** Add one line to Process notes for each of these events, at once: the owner corrects the lead agent; the lead agent breaks a rule of the flow (found by the lead agent, a reviewer, or the owner); the lead agent made a decision that was a ruling.

### What to measure

At the end, the lead agent starts one sonnet subagent that collects these numbers for the 24 hours of the trial, and for the 24 hours of work before 2026-12-07 15:00 UTC as the base:

| Measure                                                                | Source                                                                                             |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Weighted units of the lead session, and its number of calls            | `token-log.mjs --by session --since <start> --until <end>`                                         |
| Weighted units of the ruling agents, and their number                  | `token-log.mjs --by agent --json`, rows with `ruling` in the key                                   |
| All weighted units, and merged pull requests                           | `token-log.mjs --by model`; REST search `is:pr is:merged merged:<range>`                           |
| Lead units and lead calls for each merged pull request                 | the rows above                                                                                     |
| Corrections of the owner, rule faults, and decisions that were rulings | the comments of the trial on Process notes                                                         |
| `Bug` issues that name a change that merged in the trial               | REST search of the issues                                                                          |
| Fail rate of `main`                                                    | `main-health.mjs`, and REST `actions/workflows/ci.yaml/runs?branch=main&event=push` for the period |

The base of the review: the lead agent used 0.101 units for each call, 35 calls and 3.5 units for each merged pull request, and 27.6 % of all units.

### The decision

The lead agent creates one issue of the type `Question` in the milestone `[WSH] Discovery`, assigned to the owner, with the table of the measures and one recommendation. The recommendation is "keep" when the lead units for each merged pull request are at most half of the base, and the trial has at most 2 rule faults and no more corrections of the owner than the base period. Else the recommendation is "go back". The lead agent sends one notice. The owner decides.

Until the owner answers, the lead agent stays on sonnet and the work continues.

### How to go back

1. The owner stops the lead session.
2. The owner restores the settings and the hook from the files `lead-settings.json.bak-1207` and `resume-hook.mjs.bak-1207` in `/workspace/.agent/wishem/`.
3. The owner starts the lead session with `--model claude-opus-5-5` (see [starting-the-lead](starting-the-lead.md#the-end-of-the-trial)).
4. The lead agent, on opus, makes the rulings itself again. It opens a pull request that removes the trial from this file and from "The token budget" of [`autonomous-flow.md`](../autonomous-flow.md). The other rules of #1376 stay.
