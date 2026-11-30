# Flow scripts

Read this file before you use a flow script that "How a change is made" in [`autonomous-flow.md`](../autonomous-flow.md) does not show.

## The commands for the project

Set `GH_ORG=twin-digital` for each command.

```bash
# Add an issue. The output has the ID of the item.
gh project item-add 6 --owner twin-digital --url <issue URL> --format json --jq .id

# Set the status of an item.
gh project item-edit --project-id PVT_kwDOBTuvM84Bte_U --id <item ID> \
  --field-id PVTSSF_lADOBTuvM84Bte_UzhroRF0 --single-select-option-id <option ID>

# List the items with their status.
gh project item-list 6 --owner twin-digital --limit 200 --format json \
  --jq '.items[] | "\(.status)\t\(.content.number)\t\(.title)"'
```

| Status        | Option ID  |
| ------------- | ---------- |
| `Todo`        | `d9fe5c0f` |
| `In Progress` | `f04b0216` |
| `Blocked`     | `6e1cb228` |
| `Done`        | `f27ade21` |

## The scripts

- To push, run `node nodejs/wishem/docs/flow-scripts/ship.mjs "<message>" [--all | <path>...] [--no-push]` from the root of the worktree. It stages, commits with `--no-verify`, runs `finish-check.mjs`, pushes with `git push --no-verify origin HEAD:<branch>`, and checks that the git config holds no `x-access-token`. It pushes only when `finish-check.mjs` prints no FAIL line. It refuses `main` and a detached HEAD. After a failed CI run, run `ci-log.mjs --pr <number>` and read only its output.
- The folder [`flow-scripts`](../flow-scripts/) holds the scripts for these steps. `merge-when-green.mjs <number>` waits for the checks of a pull request, merges it, and updates the branch and waits again when `main` moved. The step "merge, or update the branch and wait for the checks" holds the lock file `/tmp/wishem-merge.lock` (`flock`), so that one pull request at a time is in that step. The wait for the first checks is outside the lock. Reason: each merge moves `main`, the other runs then update their branch and lose their round; three runs lost four rounds each on 2026-11-28. Its last line is `<number> merged=<true|false>`. The exit code is 0 when the pull request is merged and 1 when it is not merged. The lead agent does the steps after the merge (the worktree, the board) only after exit code 0 and the last line `<number> merged=true`. Reason: on 2026-11-28 the lead agent ran it with `| tail`, did not see `861 merged=false`, closed #842, and removed its worktree. `board.mjs <item ID>=<todo|progress|blocked|done>` sets the status of an item of the project. `break-test-issue.mjs --milestone <number> --package <name> --pr <pull request number> [--pr <pull request number> ...] <file>...` creates the one break-test issue of a library package at the completion of a milestone. The script reads the merge commit of each merged pull request itself, lists the range `<sha>~1..<sha>` of each pull request in the issue, and refuses a pull request that is not merged. Reason: on 2026-11-28 the lead agent three times sent the read of a merge commit and its use in one batch and used a guessed commit, and two break-test issues got a wrong range. The flow uses only this form. The script refuses a file that does not exist on the tree of each merge commit or on `main`, and a milestone or pull request that is not a number. Reason: break-test issue #776 got a path in the place of the range (#799). The option `--dry` prints the title and the body of the issue and creates nothing. `heavy.mjs <command>` runs a heavy command in a slot, and `heavy-stats.mjs` summarizes the waits (see [Limits on agents](../autonomous-flow.md#limits-on-agents)). `finish-check.mjs` runs the checks before a push. `ship.mjs "<message>" [--all | <path>...] [--no-push]` commits, runs `finish-check.mjs`, and pushes in one call, and prints one summary line. `sheet.mjs row <match> "<text>" | add "<text>" | drop <match>` edits one row of the lead sheet and sets its `Updated:` stamp. `ci-log.mjs --pr <number> | --run <id> [--wait] [--out <dir>] [--max <lines>]` prints one line for each job of a CI run, saves the log of each failed job to `.superpowers/ci/`, and prints only its failure lines. `quiet.mjs <command>` runs a command in a slot of `heavy.mjs`, saves the full output to `.superpowers/quiet/`, and prints the exit code, the duration, the summary lines, and at most 30 failure lines. `failure-lines.mjs` is the filter for the failure lines that `ci-log.mjs` and `quiet.mjs` share. `resource-log.mjs` writes the resource log (see [Limits on agents](../autonomous-flow.md#limits-on-agents)). `triage-check.mjs <triage file> <review file>...` checks the triage of a sublead against the reviews: it exits 1 with a list when a finding ID of a review has no triage line, a triage line has no valid disposition or no reason, a severity differs from its ID, or a Critical or Important finding is deferred or rejected, and it exits 0 otherwise (formats in [sublead](sublead.md#the-triage)). `compact-log.mjs record` adds the compacts of the lead sessions to `/workspace/.agent/wishem/compacts.csv`. Run it after each compact and before each retrospective. `compact-log.mjs report` gives the facts for the retrospective (see [tokens](tokens.md#tools)). `token-log.mjs` and `usage-report.mjs` give the tokens and the weekly pace (see [The token budget](../autonomous-flow.md#the-token-budget)). The last column of `token-log.mjs --by agent` is `parent`: the ID of the parent agent of a nested agent, from `parentAgentId` of its `.meta.json`, or `-`. The key of an agent with no name from the lead transcript uses the `description` of its `.meta.json`. Run each script with `node`, as its own command, with no pipe: a pipe gives the exit code of the last command of the pipe.
