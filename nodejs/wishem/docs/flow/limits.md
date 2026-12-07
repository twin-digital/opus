# Limits on agents: caps, steps, and slots

Read this file before you change the number of slots, or when you read the resource log to decide on slots.

The caps of the section [Limits on agents](../autonomous-flow.md#limits-on-agents) in [`autonomous-flow.md`](../autonomous-flow.md) are the current ones: at most 4 subagents on the implementation of changes, 2 Fable slots, and at most 10 subagents in total. The caps override the target of ten subagents and the steps for the limit of subagents in this file. The rules for the slots of heavy commands apply.

In this file, "memory" is the anon memory of the container in percent of its limit (`anon_mb` and `mem_max_mb` of the resource log), not `mem_pct`. Reason: `mem_pct` counts the file cache, which the system can free. On 2026-12-06 it was at 95 to 100 % during `test:ui` while the anon memory was 6 to 10 GB of 26 GB and no process was stopped. `dispatch-check.mjs` refuses a dispatch at an anon memory of 80 % or more, or at a memory pressure (`mem_psi_some10`) of 10 or more.

## The caps

- At most 4 subagents work at one time on the implementation of changes. The owner set this on 2026-12-07 at about 08:00 UTC: 4 implementation slots, a throttle only on the system resources (memory, disk, CPU throttling), and always one fix of the milestone `[WSH] CI Stability` in work while it has open issues. The owner set the split of the slots by the state of `main` on 2026-12-07 at 15:21 UTC (see [The slots and the state of `main`](../autonomous-flow.md#the-slots-and-the-state-of-main)). Before that, the owner set the cap to 2 on 2026-11-29 at 03:50 UTC ([note](https://github.com/twin-digital/opus/issues/521#issuecomment-7250213359)) and to one on 2026-11-29 at 19:28 UTC ([note](https://github.com/twin-digital/opus/issues/521#issuecomment-7261305936)). The reason for the caps of 2026-11-29 was the token use: with 4 to 5 subagents, the work used about 6 % of the weekly limit in one hour. That reason does not apply since 2026-12-07: the tokens do not limit the slots. The cap of 4 overrides the target and the steps of [Limits on agents](../autonomous-flow.md#limits-on-agents) until the owner changes it.
- **The cap does not count the delegation of the lead agent.** The cap of working subagents (now 4) is for the implementation work of changes: implementers, fixers of a change, task reviews, and finishers. A break-test does not count against that cap: one break-test runs at one time in parallel with one implementation agent, counts in the total of 10, and runs on sonnet (see [Break-tests](break-tests.md#the-order-and-the-start)); the owner decided this on 2026-12-01. A subagent for work that the lead agent does not do inline (the investigation of a failure, the read of logs, a diagnosis run, a fix of CI) does not count against that cap. The total of subagents that run at one time, of each kind, is at most 10: the target of the owner of 2026-11-28 and the value of `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`. The resource check of `dispatch-check.mjs` (memory below 80 %, CPU throttling below 20 %, 10 GB free in `/tmp`) is the only other stop. Reason: the owner rule of 2026-12-07 gives 4 implementation slots with a throttle only on the system resources. Each sublead takes two places, so 4 subleads take 8, and the break-test, a planner, a review, and a Fable slot also take places. The total was 7 from the step of 2026-11-28 at 05:22 UTC ([note](https://github.com/twin-digital/opus/issues/521#issuecomment-7234630922)) to 2026-12-07. The heavy slots stay as they are. Use a delegation agent when it keeps work out of the context of the lead agent, not to start more work. The owner decided this on 2026-11-30.

- **The Fable slots.** 2 slots take only issues with the label `agent:fable`, with the model fable. They do not count against the cap of 4, and they count in the total of 10. A normal slot never takes an issue with that label. The owner decided this on 2026-12-07 at 16:05 UTC. `dispatch-check.mjs --role fable-slot` holds the count, and `--issue-number` checks the label: only the work roles refuse an issue with the label, so its reviews and its gate start in normal roles (see [Limits on agents](../autonomous-flow.md#limits-on-agents) for the steps of such a ticket).

- **The slot for token use.** One more subagent works on the milestone `[WSH] Token use` (#1072) at one time, and does not count against the two caps. The owner decided this on 2026-12-01.

## The steps for the limit of subagents

The caps above override these steps until the owner changes the caps.

Lint, type checks, tests, and builds use much memory. They can stop the container.

- The owner raised the target to ten subagents at one time on 2026-11-28. The lead agent raises the limit one step at a time, from six.
- The limit goes up one step when the current step lasted at least 30 minutes or had at least three task reports of build-and-test work (an implementer, a break-test, or a final review that ran tests), and the resource log shows memory below 70 % and CPU throttling below 10 % in that period. The owner set this minimum on 2026-11-28.
- The harness of Claude Code also limits the subagents (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, six by default). Only the owner can change it. A step above that limit waits for the owner.
- The limit goes back one step when memory is above 80 % or throttling is above 20 % for ten minutes.
- The lead agent adds a note to **Process notes** at each step.

## The slots

- Lint, type check, test, and build commands run in slots. One lock for each slot makes sure that each slot runs one command at a time. The file `/workspace/.agent/wishem/heavy-slots` holds the number of slots (default 2, at most 4). The owner set two slots on 2026-11-28 (#686), and asked for a target of four, reached one step at a time. Each agent, and this includes the lead agent, runs each such command from the root of its worktree in this form:

  ```bash
  node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>
  ```

  The script takes the lock of a free slot (`/tmp/wishem-heavy.lock`, then `/tmp/wishem-heavy-2.lock` to `-4.lock`) and runs `<command>` with a time limit of 140 seconds. It holds one lock only, so two commands cannot block each other. The locks are the same files for each worktree. The system releases a lock when the command ends or its agent stops.

- `heavy.mjs` sets `TURBO_CONCURRENCY` for the command that it runs, so that turbo runs 4 tasks at one time in each slot. The file `/workspace/.agent/wishem/turbo-concurrency` holds a different number (default 4, at most 8). The owner set 4 on 2026-12-01, for local runs only. `turbo.json` holds 2 for each other local run, and CI sets its own number.
- If the resource log shows memory above 80 % or CPU throttling above 20 % for ten minutes, or an `oom_kills` value that increases, the lead agent writes 2 in that file first, before it removes a slot, and adds a note to **Process notes**.
- Each call of `heavy.mjs` adds one line to `/workspace/.agent/wishem/heavy-log.csv`: the slot (or `busy`), the wait before the run, the time of the run, and the exit code. `node nodejs/wishem/docs/flow-scripts/heavy-stats.mjs [<since>]` gives the share of busy calls, the median and the 90th percentile of the wait, and the use of each slot.
- The lead agent adds one slot when the current number of slots lasted at least 30 minutes or had at least three task reports of build-and-test work, and, over at least 20 calls at the current number, the 90th percentile of the wait is more than 30 seconds or more than 20 % of the calls are busy, and the resource log shows memory below 70 % and CPU throttling below 10 %.
- If the resource log (`/workspace/.agent/wishem/resources.csv`) shows memory above 80 % or CPU throttling above 20 % for ten minutes, the lead agent removes one slot.
- The lead agent changes the number of slots or the limit of subagents, not both in one step, and adds a note to **Process notes** at each step. It also counts the task reports in each hour, to see if a step gives more work done or only more waits.
- The system moves a foreground command of a subagent to the background after approximately 180 seconds, and the subagent then loses the result. Thus each command, with its wait for the lock, ends in less than 150 seconds. Divide a longer job into parts, for example one package for each command.
- The script stops the wait for a slot after 15 seconds, with exit code 75 and no run of the command. The agent then tries the same command again, at most 40 times. Each other exit code is the exit code of the command: do not run the command again for it.
- A command that does not end holds the lock. The time limit sends SIGTERM to the process group of the command after 140 seconds, and SIGKILL to the group 10 seconds later, with exit code 124. The command has these 10 seconds for its own cleanup (for example `docker rm -f`). The script also ends each process that the run started and that stays, also a server in another process group: SIGTERM, and SIGKILL after the same 10 seconds. A nested run keeps the marks of the outer runs, so the outer run also ends the leftovers of an inner run. The worst case of one call is about 166 seconds: 15 seconds of wait for a slot, 140 seconds of run, 10 seconds of grace, and 1 second after SIGKILL.
- A subagent that gets exit code 124, or that does not get the lock in 40 tries, does not try again. It stops and reports the result, with the output of `lslocks`, which shows the process that holds the lock.
- Reading, writing, and design work of an agent need no lock.
