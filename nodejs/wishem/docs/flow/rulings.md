# Rulings

Read this file before you make a ruling.

The lead agent runs on sonnet. It dispatches, merges, and keeps the record. One opus **ruling agent** makes each ruling.

## What a ruling is

A ruling is a decision that needs judgement and that the rules of the flow do not give. These decisions are rulings:

- **The scope of a plan.** To decompose an outline or to keep it as one change. To start a plan that depends on one interface of a change that is not fully planned. To drop, split, or move a requirement or a task.
- **A finding of a review.** The disposition of each Critical or Important finding of a plan review, a task review, or a final review that a fixer, an implementer, or the agent `plan-fix` applies, also when the review gives the exact correction. A finding that a sublead escalated. A finding that an author or a fixer disputes. The Minor findings that go into the final fix wave, when the 15-minute rule does not decide it.
- **A root cause.** The choice between two or more possible causes of a failure. The decision that a fix did not remove the cause. The decision to close or to keep an issue of the milestone `[WSH] CI Stability`.
- **A question of the flow.** A rule that is not clear. Two rules that disagree. A step in a lighter form than the workflow gives. A change of a procedure of the flow.
- **A design decision** that "When to ask the owner" gives to the lead agent, and the decision that a question goes to the owner.

These are not rulings. The lead agent does them:

- A dispatch, the order of the work by the rules of [subagents](subagents.md), a merge, the board (`board-sync.mjs` sets `In Progress` and `Done`), the lead sheet, a notice.
- A rule that has one reading.
- The answer of a script (`dispatch-check.mjs`, `review-gate.mjs`, `main-health.mjs`).

When the lead agent is not sure that a decision is a ruling, it is a ruling.

## How the lead agent asks for a ruling

1. Collect the questions of one event (one review, one diagnosis, one escalation) in one brief. One ruling agent answers all of them. Do not start one agent for each question.
2. Give the brief the line `Check: --delegation`. The dispatch hook runs `dispatch-check.mjs` with it.
3. Start one agent `ruling` (`subagent_type`; the agent holds the model opus) with the description `#<change> ruling <step>`, for example `#1272 ruling final`. For a ruling that has no change, use the issue number. At most one ruling agent runs at one time.
4. On its return, write each ruling as a `Ruling:` line in the ledger of the change, and apply it. The fixer dispatch that applies a ruling passes the gate G2 when its brief has the line `Ruling-report: <file name>` with the file name of the rulings file. The lead agent does not change a ruling. When a ruling cannot be applied, ask for a new ruling with the reason.

## The ruling gates

Four gates refuse a dispatch, a merge, or a write that needs a ruling or a gate result. `node nodejs/wishem/docs/flow-scripts/control.mjs gates` prints each gate with its switch.

| Gate | Where                                | It refuses                                                                                                                                                                                |
| ---- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1   | `review-gate.mjs`, the dispatch hook | The start of the agent `final-review` when the newest gate record of the change is not `pass` for the head commit of its worktree.                                                        |
| G2   | The dispatch hook                    | The start of the agent `fixer`, `implementer`, or `plan-fix` when the brief names a Critical or Important finding and the brief gives no id of a ruling report that a ruling agent wrote. |
| G3   | `land.mjs`                           | The merge with an `--issue` of the milestone `[WSH] CI Stability` when the issue has no rulings file for the close.                                                                       |
| G4   | The dispatch hook                    | A call of `Edit`, `Write`, `MultiEdit`, or `NotebookEdit` whose file is in the control folder.                                                                                            |

The exact conditions:

- **The change of a dispatch.** For G1 and G2, the change is the first `#<number>` of the description of the `Agent` call, for example `#1556 final review` or `#897 T3 fixer`. The report folder of the change is `<state>/reports/<number>/`.
- **A rulings file.** A rulings file of a change is a file `<number>-<step>-rulings.txt` in the report folder of the change that has a line that starts with `Ruling `. A file with a different name does not count. For G2, the rulings file of each step of the change counts when the brief names it.
- **G1.** `review-gate.mjs` writes the gate record `gate.json` to the report folder at each run. The hook refuses when the file does not exist, when its result is `fail`, or when its commit is not the head commit of the worktree that the record names. After a new commit, run `review-gate.mjs` again.
- **G2: a finding.** The brief is the prompt of the call and each file of `<state>/briefs/` that the prompt names. The brief names a Critical or Important finding when it holds a finding ID with the severity letter `C` or `I` (`T3-C1`, `T3-I2`, `F-I1`, `I1`, `C-1`), or the words `Critical finding` or `Important finding`. The words `C4 model`, `C4 diagram`, and `C4 level` are not a finding. A brief with only Minor findings passes.
- **G2: the line `Ruling-report:`.** The id of a ruling report is the file name of the rulings file that a ruling agent wrote, for example `897-final-rulings.txt`. Put the line `Ruling-report: <file name>` in the brief. The hook permits the dispatch when the report folder of the change has that file, the file has a line that starts with `Ruling `, and the work events (`work/events-<UTC date>.jsonl`) show that a ruling agent of the change (a `dispatched` event with the role `ruling` and the issue of the change) was dispatched before the file was written and returned after it. The mtime of the file must be inside the run of the ruling agent: the ruling agent writes the file itself during its run. A copy (`cp`, a move, a rewrite by the lead agent) gets a new mtime and fails G2. A file that the lead agent copies after the ruling agent returned does not count. A rulings file of the change that the brief does not name does not count. A path, a file of another change, and a file that does not exist do not count. No line permits a dispatch with no ruling report. When the review gives the exact correction, the lead agent still asks for a ruling (see [What a ruling is](#what-a-ruling-is)). `control.mjs gates` still gives the rows of `control/ruling-skips.csv` that the hook wrote before.
- **G3.** The rulings file for the close is `<issue>-close-rulings.txt` in the report folder of the issue. `land.mjs` reads the milestone of each issue of `--issue` before the merge, and prints `LAND <pr> NOT merged: gate G3: ...`. The step of the ruling brief for this decision is `close`.
- **G4.** The gate applies to the lead agent and to each subagent of the lead session. It reads the real path of the file, so a link to the control folder does not go around it. The tools are `Edit`, `Write`, `MultiEdit`, and `NotebookEdit`.
- **A gate that cannot decide refuses.** Examples: the description names no change; the gate record does not parse; git gives no head commit; a brief file that the prompt names does not exist; GitHub does not give the milestone. The reason has the words `cannot decide`. Correct the cause. Do not go around the gate.
- **The switches.** `gates.G1` to `gates.G4` of `control/limits.json`. Only the owner, or the concierge on the word of the owner, turns a gate off (see [concierge](concierge.md#the-control-folder)). The file `control/hook-off` turns off G1, G2, and G4 together with the hook.

## The brief of the ruling agent

The brief has at most about 1 KB, plus the questions. It holds:

- Each question in one sentence, with an ID (`R1`, `R2`). The options, when the lead agent knows them.
- The paths of the evidence: the review report, the ledger, `design.md` and `tasks.md` of the change, the diagnosis report. The agent reads them. The brief does not copy them.
- The rule of the flow that applies, as a file and a section, and the links to the rules of the owner (see [The rules of the owner in a brief](briefs-and-reviews.md#the-rules-of-the-owner-in-a-brief)).
- The class of a fault. When a finding is one case of a class (for example, tests that hard-code a list), the brief says so. The ruling agent then searches all of `nodejs/wishem` for the class and rules on each place that it finds, not only on the place of the finding.
- The path of the rulings file: `<state>/reports/<number>/<number>-<step>-rulings.txt`. `<number>` is the issue number of the change. The gates G2 and G3 read only this path (see [The ruling gates](#the-ruling-gates)).

The agent `ruling` ([`agents/ruling.md`](agents/ruling.md)) holds the limits (read only; no change of a file of the repository; no subagent; no heavy command; at most 40 tool calls) and the form of the answer. The brief does not repeat them.

The ruling agent writes one entry for each question to the rulings file:

```text
Ruling R1: <the decision in one sentence>
Reason: <one or two sentences>
Do: <the exact step for the lead agent, a fixer, or the finisher>
```

A question that only the owner can answer gets `Ruling R1: ask the owner`, with the text of the Question issue. The report of the ruling agent to the lead agent has at most 15 lines: one line for each ruling, and the path of the file.
