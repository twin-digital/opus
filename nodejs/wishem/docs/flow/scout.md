# Scout

Read this file before you start a planner of a change (proposal and plan). The owner decided on 2026-12-07 that only a planner gets a scout. Do not use a scout before a plan reviewer, a final reviewer, a task reviewer, an implementer, a finisher, or a break-test. Reason: the plan and the diff name the places of a reviewer (process review of 2026-12-07, R4).

The scout finds the places in the repository that answer "where" questions about the work. It gives the planner a list of confirmed places, `places.txt`. The scripts and the briefs are in [`flow-scripts/scout/`](../flow-scripts/scout/). The scripts are in [scripts](scripts.md#the-scripts).

## When a planner gets a scout

Run `node nodejs/wishem/docs/flow-scripts/scout-ab.mjs status` before each planner of a full plan.

- `AB open: ...` (exit code 0): the change is a run of the paired trial. Follow [The paired trial](#the-paired-trial).
- `AB complete: scout KEEP ...` (exit code 3): start one scout, then one planner with the places.
- `AB complete: scout REMOVE ...` (exit code 3): start one planner with no scout.

The owner can change the verdict. An outline, a reviser of a plan, and a small plan agent get no scout and are not in the trial.

## The procedure

One sonnet **scout runner** does the whole scout. The lead agent makes one dispatch and gets one notification.

1. Choose the run name: `<issue>-plan`, for example `1015-plan`. The run folder is `/workspace/.agent/wishem/scout/<run name>`.
2. Find the commit that the planner works on. The subject is the issue number.
3. Run `dispatch-check.mjs --role scout-runner --model sonnet --delegation --total <n>` (see [the rules](#the-rules)).
4. Run `node nodejs/wishem/docs/flow-scripts/scout/scout.mjs runner <run name> --commit <sha> --subject <issue>`. The output is one line `[sonnet] #<issue> scout runner: <prompt>`. Start one subagent with the model sonnet, the description `#<issue> scout runner`, and the prompt exactly as the text after the tag.
5. The runner replies with one line: `places=<n> dropped=<n> notFound=<n> -> <path>`, or `scout failed at step <number>: <reason>`.
6. Give the path of `places.txt` in the brief of the planner (see [briefs-and-reviews](briefs-and-reviews.md#what-each-brief-of-a-planner-and-of-a-reviewer-holds)).

The runner follows [`briefs/runner.txt`](../flow-scripts/scout/briefs/runner.txt). It is the question writer (sonnet): it writes `questions.json` from the text of the issue, and does not search or read the code. It runs `scout.mjs prepare`, starts the terms agent (haiku), runs `scout.mjs search`, starts all judges (haiku) in one turn, and runs `scout.mjs merge`. It gives each child the description `#<issue> scout <name>`, so that `token-log.mjs` and `scout-ab.mjs` find the tokens of the scout.

## The rules

- The scout runner starts subagents. This is an exception to the rule that a subagent starts no subagent, as for the sublead (see [subagents](subagents.md)). The children start no agents.
- A scout agent is read only. It has no worktree isolation. It writes only the files that its prompt, its brief, or its batch file names, in its run folder `/workspace/.agent/wishem/scout/<run name>/`. This is an exception to the rule "Write no file to a place that other agents share" (see [subagents](subagents.md)).
- The whole scout is one dispatch and takes one place in the total: the runner, the terms agent, and the judges. The owner decided on 2026-12-02 that the judges take one slot, and the lead agent extended it to the whole scout on the same day. Run `usage-report.mjs status` and `dispatch-check.mjs` once, before the runner.
- A HOLD of the pace check or a `DISPATCH no` stops the scout. The planner then starts without places.
- When the runner reports `places=0` or a failure, start the planner without places. Record the reason in the lead sheet. In a run of the paired trial, run `scout-ab.mjs cancel <issue>` first: the change is then not a run of the trial.
- A scout does not replace the work of the planner. The list is a help to find places (see [briefs-and-reviews](briefs-and-reviews.md#what-each-brief-of-a-planner-and-of-a-reviewer-holds)).

## The paired trial

The owner decided on 2026-12-07 to measure the scout with a paired trial on the next 8 changes that get a full plan (#1082). For each change, two planners work at the same time on the same issue and the same base commit. Planner A gets `places.txt`. Planner B gets no places. A judge compares the two plans and does not know which plan had the scout. The script `scout-ab.mjs` holds the state of the trial in `/workspace/.agent/wishem/scout-ab/`: the changes, the keys, the count, and the results. The lead agent does not track them.

The steps for one change:

1. Run `scout-ab.mjs start <issue> --base <sha>`. It prints the output folders `scout-ab/<issue>/a` and `scout-ab/<issue>/b`.
2. Run the scout with the run name `<issue>-plan` (see [The procedure](#the-procedure)).
3. Start the two planners in one turn, both with the model opus and with worktree isolation on the base commit. The descriptions are `#<issue> AB planner A` and `#<issue> AB planner B`. The two briefs are the same, with these differences:
   - The brief of planner A gives the path of `places.txt`. The brief of planner B does not name the scout.
   - Each brief gives the output folder of its planner (`.../a` or `.../b`). The planner writes the change in `openspec/changes/<name>/` of its own worktree, commits it, and does not push. As its last step it copies the folder of the change to its output folder.
   - Each brief says: do not write in the plan how you found a place, and do not name a scout or a list of places.
4. When both planners returned, run `scout-ab.mjs blind <issue>`. It copies the two plans, in a random order, to a new judge folder `scout-ab/judge/<random id>/X` and `.../Y`, and prints that folder. The folder holds nothing else, and its path does not name the issue. The key and the id are in `scout-ab/keys/<issue>.json`. The script refuses a plan that holds a file `places.txt`, or the text `places.txt`, "scout run", or "scout list": correct the plan folder (`a` or `b`), and run `blind` again.
5. Start one judge with the model fable (`dispatch-check.mjs --role ab-judge --model claude-fable-5-2 --delegation --total <n>`), the description `#<issue> AB judge`, and the prompt `Follow nodejs/wishem/docs/flow-scripts/scout/briefs/ab-judge.txt. Issue: <issue>. Base commit: <sha>. Judge folder: <the folder that blind printed>.` Do not name the key, the scout, or the folders of the planners in the prompt.
   - The judge scores each plan from 1 to 5 for five criteria: the issue (correct and complete), the places in the code, the risks and the test plan, the scope, and the features that are not dropped. It names the better plan, or a tie, with its reasons, in `blind.json`.
   - Then the judge runs `scout-ab.mjs reveal <issue>` itself. The script gives the key and `places.txt` only when `blind.json` is valid. At the first reveal it writes the hash of `blind.json` to `scout-ab/keys/`, and it refuses a second reveal of a `blind.json` that changed. The judge then writes `scout.json`: how much the places helped or hurt the plan (from -2 to +2), the places that the plan used or needed, the places that the scout missed, and the places that misled the planner.
6. Run `scout-ab.mjs record <issue>`. It refuses a `blind.json` that changed after the reveal. It reads the weighted units and the minutes of planner A, planner B, the scout (all its agents), and the judge from `token-log.mjs`, by the descriptions of the agents. It gives the totals "A + scout" against "B". It posts one comment on #1082 with both judgements and the numbers, and prints the plan that wins. A tie uses plan X.
7. The worktree and the branch of the planner that wins become the worktree and the branch of the change. Push the branch as a draft pull request. Remove the worktree and the branch of the other planner. The plan then gets the usual plan review.

Rules of the trial:

- **Slots.** A planner takes no implementer slot. Each planner takes one place in the total of 10, so run `dispatch-check.mjs --role planner --model opus --delegation --total <n> --stability-running <n> --stability-ready <n> --issue-number <issue>` for planner A and the same command with a total of `<n> + 1` for planner B. The slot split of the state of `main` applies to both. Start both planners or none. The scout takes one place before them, and the judge takes one place after them.
- **The judge is blind as far as a brief can make it.** The judge folder holds only X and Y, and no path in it or in the prompt leads to the folders of the planners or to the key. The brief forbids each read outside the judge folder and the repository. The script cannot stop such a read. It can only prove that the blind judgement did not change after the reveal.
- `scout-ab.mjs cancel <issue>` moves the key of a cancelled run to `keys/<issue>.cancelled-<time>.json`, so the issue can start again.
- **After 8 recorded runs**, `record` says that the trial is complete. Run `scout-ab.mjs summary --post`. It posts the table of the runs, the means, and the verdict on #1082. Then create a Question issue for the owner with a link to the comment.
- **The decision rule** was set before the first run. It uses the quality and the cost. Keep the scout for planners when one of these is true:
  - The mean score of plan A is at least 1 point (of 25) above plan B, plan A wins more runs than plan B, and "A + scout" costs at most 15 % more weighted units and at most 15 more minutes than "B" (means of the runs).
  - "A + scout" costs no more units and no more minutes than "B", and the mean score of plan A is not below plan B.

  In each other case, remove the scout. `scout-ab.mjs status` gives the verdict, and the lead agent follows it until the owner decides.

- **The cost of the trial.** Each run costs one more planner (about 11 weighted units) and one judge. The units of the judge are in each comment, and are not in the comparison.

## Reason

The owner decided on 2026-12-02 to use the scout (#1082). A live test used 21 "where" questions from 6 open issues. The mean recall for each question was 90 % with the scout, against 71 % for Opus alone. The cost of the scout was 22 % of the cost of Opus alone. The key was the union of what the two search arms found: each arm misses places that the other one finds. The sample is small, and the recall is an upper limit. The numbers are in [the comment of #1082](https://github.com/twin-digital/opus/issues/1082#issuecomment-7339558858).

The process review of 2026-12-07 measured about 125 weighted units for the scout with its lead calls, three runs for each change, and no saving. The owner then limited the scout to planners, asked for one runner, and started the paired trial.
