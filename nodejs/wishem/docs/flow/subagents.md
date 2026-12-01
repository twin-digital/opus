# Subagents

Read this file before you start a subagent, once for each session and again after each compact.

- Enter the worktree of a change before you start a subagent for it. A subagent works only in the worktree in which the lead agent is when it starts the subagent. Enter it with the tool EnterWorktree, never with `cd`. A subagent that the lead agent starts after a `cd` is not bound to that worktree, and it cannot write or run commands when the lead agent enters a different worktree (the first planner of #611). A subagent that works keeps the worktree in which it starts, also when the lead agent enters a different worktree. A subagent that starts in the main checkout cannot enter a worktree.
- Start an agent with worktree isolation in its own worktree. Do not tell it to enter another worktree. Name a commit that it branches from. An isolated agent that stops with no change loses its worktree. Start a new agent, and do not resume it.
- Do not send a message to a subagent that stopped. Such a subagent gets the worktree in which the lead agent is at that time, and the lead agent then cannot leave that worktree until the subagent reports. Start a new subagent, and give it the report file of the first one.
- A subagent does no background work: no command in the background, no monitor, and no wait for a later event. A subagent starts no subagent. The sublead is the one exception to both rules (see [sublead](sublead.md)). A subagent that wakes from a wait gets the worktree in which the lead agent is at that time, and then it cannot use git in its own worktree. A long job runs in the foreground, in parts that each end in less than 150 seconds.
- A subagent writes no file to a place that other agents share, such as the scratchpad of the session or `/tmp`. It writes its scripts and its results in `.superpowers/` of its own worktree, which git ignores. The lock file is the one exception. A subagent cannot write a `.md` file there, so each report file of a subagent has the extension `.txt`.
- Two changes that each add a package both change `pnpm-lock.yaml` and the package list of the root `README.md`. After the first one is merged, update the branch of the second one, and make the two files again if they have a conflict.

### Work at the same time

Keep the lead agent free:

- When the final review of a change is clean, the lead agent starts a finisher subagent (sonnet) in the worktree of the change. The owner decided this on 2026-11-28. The finisher writes the changesets, then runs `finish-change.mjs <change>`. The script merges `main`, archives the change with the sync of its specs, runs the checks, and pushes (see [scripts](scripts.md#finish-changemjs)). The finisher then writes the description of the pull request with the `writing-pull-requests` skill, creates the follow-up issues of "Follow-up" of `design.md`, and marks the pull request ready. Its report lists each "Ruling:" line of the ledger.
- The lead agent keeps the steps that wait or that change the board: it gives the rulings to the owner, runs `merge-when-green.mjs`, sets the board, and removes the worktree after the merge.
- While a long step runs, such as an implementer or a break-test, start the plan of the next change on the board in a new worktree. A plan does not need the merge of the change that it depends on. It needs only the full plan of that change (see [The token budget](../autonomous-flow.md#the-token-budget)).
- While a long step runs and no plan can start, start a follow-up issue that touches a different package. Do not start work of R1 Tech Debt that is not a `Bug` issue. See [The token budget](../autonomous-flow.md#the-token-budget).
- Work is not limited to one milestone. A task can start when each issue that blocks it is closed, in any released milestone. When fewer subagents than the limit run, look at the tasks of each released milestone and start one that is not blocked. See [When a milestone is ready](../autonomous-flow.md#when-a-milestone-is-ready).
- When two items can start, start the item of the milestone that has the fewest open items. The owner asked on 2026-11-28 for the selection that closes milestones fastest.
- A task of review findings that blocks no outcome of its milestone goes to the milestone `[WSH] R1 Tech Debt` when it is created.
