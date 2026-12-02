# Scout

Read this file before you start a planner of a change (proposal and plan), a plan reviewer, or a final reviewer. Do not use a scout before a task reviewer, an implementer, a finisher, or a break-test.

The scout finds the places in the repository that answer "where" questions about the work. It gives the planner or the reviewer a list of confirmed places, `places.txt`. The scripts and the briefs are in [`flow-scripts/scout/`](../flow-scripts/scout/). The scripts are in [scripts](scripts.md#the-scripts).

## The procedure

1. Choose the run name: `<issue>-<role>`, for example `1015-plan`. The run folder is `/workspace/.agent/wishem/scout/<run name>`. Make the folder.
2. Find the commit and the subject. The commit is the commit that the planner or reviewer works on (for a reviewer, the head). The subject is the issue number, or the pull request number when the work has a pull request. The question writer reads the text of the issue, or the text and the diff of the pull request, itself. It does not search or read the code. It needs no other input file.
3. Run `node nodejs/wishem/docs/flow-scripts/scout/scout.mjs briefs <run name> --commit <sha> --subject <subject>`. The output has one prompt for each agent. Each line starts with a tag such as `[haiku] judge Q1:`. The tag gives the model and the name. The prompt is the text after the tag. Use the prompt exactly.
4. Run the pace check and the dispatch check once (see [the rules](#the-rules)). Then start the question writer (sonnet) with its prompt. It writes `questions.json` in the run folder. Its brief `briefs/questions.txt` names that file.
5. Run `scout.mjs prepare <run name> --commit <sha>`. It makes the snapshot and the batch files.
6. Start the terms agent (haiku) with its prompt. It writes `terms.json`.
7. Run `scout.mjs search <run name>`.
8. Run `scout.mjs briefs <run name>` again. The output now has one judge prompt for each question and one for the map.
9. Start all judges (haiku) in one turn: one for each question and one map judge. The slot of step 4 covers them.
10. Run `scout.mjs merge <run name>`. It writes `places.txt` and prints the counts.
11. Give the path of `places.txt` in the brief of the planner or the reviewer (see [briefs-and-reviews](briefs-and-reviews.md#what-each-brief-of-a-planner-and-of-a-reviewer-holds)).

## The rules

- A scout agent is read only. It has no worktree isolation. It writes only the files that its prompt, its brief, or its batch file names, in its run folder `/workspace/.agent/wishem/scout/<run name>/`. This is an exception to the rule "Write no file to a place that other agents share" (see [subagents](subagents.md)).
- The whole scout is one dispatch and takes one slot: the question writer, the terms agent, and the judges. The owner decided on 2026-12-02 that the judges take one slot, and the lead agent extended it to the whole scout on the same day. Run `usage-report.mjs status` and `dispatch-check.mjs --delegation --total <n>` once, before the question writer. Start all judges in one turn.
- A HOLD of the pace check or a `DISPATCH no` stops the scout. The planner or the reviewer then starts without places.
- When `merge` reports `places=0`, or a step of the scout fails, start the planner or the reviewer without places. Record the reason in the lead sheet.
- A scout does not replace the work of the planner or the reviewer. The list is a help to find places (see [briefs-and-reviews](briefs-and-reviews.md#what-each-brief-of-a-planner-and-of-a-reviewer-holds)).

## The cost

For the first 5 scouts, record the weighted tokens of each scout agent: the question writer, the terms agent, and the judges. Take them from the transcripts of the agents (see [tokens](tokens.md#tools)). Write them in a comment on #1082: the run name, the number of questions, the places, and the tokens of each agent. The live test did not measure the question writer, so the owner decided on 2026-12-02 to count it from the first use.

## Reason

The owner decided on 2026-12-02 to use this setup (#1082). A live test used 21 "where" questions from 6 open issues. The mean recall for each question was 90 % with the scout, against 71 % for Opus alone. The cost of the scout was 22 % of the cost of Opus alone. The key was the union of what the two search arms found: each arm misses places that the other one finds. The sample is small, and the recall is an upper limit. The numbers are in [the comment of #1082](https://github.com/twin-digital/opus/issues/1082#issuecomment-7339558858).
