# Rulings

Read this file before you make a ruling.

The lead agent runs on sonnet. It dispatches, merges, and keeps the record. One opus **ruling agent** makes each ruling.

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
