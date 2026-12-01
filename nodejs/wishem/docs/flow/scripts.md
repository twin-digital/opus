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

## check-change.mjs

`check-change.mjs` runs the checks of a change in parts and writes a receipt. Run it from the root of the worktree, with no pipe.

```bash
node nodejs/wishem/docs/flow-scripts/check-change.mjs run [--base <ref>] [--node26] [--repeat <n>] [--ui] [--packages a,b] [--test-groups <n>] [--max-minutes <n>]
node nodejs/wishem/docs/flow-scripts/check-change.mjs verify <receipt> [--commit <sha>] [--packages a,b] [--need build,typecheck,lint,test,node26,ui,repeat:<n>]
```

- **Packages.** `run` takes the packages that changed against the merge base with `origin/main` (`--base` sets another ref) and the packages that depend on them, from the `package.json` files of the workspace. `--packages` sets the exact list instead.
- **Parts.** Each part is one command through `heavy.mjs`: `build`, `typecheck`, `lint`, and `test` for each package on the default Node.js. `--node26` adds `test` on Node.js 26. `--repeat <n>` adds `n` more runs of `test`. `--ui` adds `test:ui` for a package that has the script. The runs on Node.js 26 and the repeats use `turbo --force --only`, so that the turbo cache does not replace them.
- **Slots.** Exit code 75 of `heavy.mjs` (no slot) is tried again, at most 40 times. Exit code 124 is a failed part with the word `CUT`. The limits of `heavy.mjs` do not change.
- **A test that is too long.** When a `test` part prints `CUT`, run the same command again with `--test-groups <n>`. The script sorts the test files of the package and sends each file to one of `n` groups. Each group is one part (`test:g1of3`) that passes its files to vitest after `--`. Use a higher `n` until no group is cut. The command list is different, so the new run has its own receipt.
- **Resume.** `run` again for the same commit and the same command list skips the parts that passed. `--max-minutes <n>` (default 8) stops between parts, prints how many parts remain, and exits with code 3. Run the same command again, in a new foreground call.
- **Output.** At most 40 lines: one line for each package, the failure lines of the failed parts (at most 30), and the path of the receipt. The exit code is 0 (all parts passed), 1 (a part failed), 2 (usage error, or a worktree that is not clean), or 3 (stopped).
- **Receipt.** The receipt is a JSON file in `/workspace/.agent/wishem/receipts/` with the name `<short sha>-<hash of the command list>.json`. It holds the full commit, the tree SHA, the packages, and each part with its command, the Node.js version of the child, the exit code, the start, the duration, the path and the SHA-256 of its log, and whether the worktree was clean before and after the part. The logs are in `receipts/logs/`, so that they outlive the worktree. One writer at a time holds `<receipt>.lock`. The script writes the receipt by rename. A part that leaves the worktree dirty (a changed file or an untracked file that git does not ignore) has the result `dirty` and stops the run.
- **Verify.** `verify` prints `RECEIPT valid: <n> parts` (exit 0) or `RECEIPT not valid: <reasons>` (exit 1). A receipt is valid only when: the commit and the tree are those of HEAD (or of `--commit`; with HEAD the worktree must be clean now); each part passed, and was clean before and after; each needed part exists for each needed package with the expected command; the Node.js 26 parts ran on Node.js 26; a split `test` has each group and covers each test file that exists now; and each log exists with the recorded hash. The needed packages are the changed packages and their dependents from git, or `--packages`. Git gives them again, so the receipt cannot lower them. The needed parts default to `build,typecheck,lint,test`. A missing, malformed, or older-format receipt is not valid.
- **Limit.** A receipt is evidence of an honest run. It gives no protection against an agent that writes a false file.

## The scripts

- To push, run `node nodejs/wishem/docs/flow-scripts/ship.mjs "<message>" [--all | <path>...] [--no-push]` from the root of the worktree. It stages, commits with `--no-verify`, runs `finish-check.mjs`, pushes with `git push --no-verify origin HEAD:<branch>`, and checks that the git config holds no `x-access-token`. It pushes only when `finish-check.mjs` prints no FAIL line. It refuses `main` and a detached HEAD. After a failed CI run, run `ci-log.mjs --pr <number>` and read only its output.
- The folder [`flow-scripts`](../flow-scripts/) holds the scripts for these steps. `merge-when-green.mjs <number>` waits for the checks of a pull request, merges it, and updates the branch and waits again when `main` moved. The step "merge, or update the branch and wait for the checks" holds the lock file `/tmp/wishem-merge.lock` (`flock`), so that one pull request at a time is in that step. The wait for the first checks is outside the lock. Reason: each merge moves `main`, the other runs then update their branch and lose their round; three runs lost four rounds each on 2026-11-28. Its last line is `<number> merged=<true|false>`. The exit code is 0 when the pull request is merged and 1 when it is not merged. The lead agent does the steps after the merge (the worktree, the board) only after exit code 0 and the last line `<number> merged=true`. Reason: on 2026-11-28 the lead agent ran it with `| tail`, did not see `861 merged=false`, closed #842, and removed its worktree. `board.mjs <item ID>=<todo|progress|blocked|done>` sets the status of an item of the project. `break-test-issue.mjs --milestone <number> --package <name> --pr <pull request number> [--pr <pull request number> ...] <file>...` creates the one break-test issue of a library package at the completion of a milestone. The script reads the merge commit of each merged pull request itself, lists the range `<sha>~1..<sha>` of each pull request in the issue, and refuses a pull request that is not merged. Reason: on 2026-11-28 the lead agent three times sent the read of a merge commit and its use in one batch and used a guessed commit, and two break-test issues got a wrong range. The flow uses only this form. The script refuses a file that does not exist on the tree of each merge commit or on `main`, and a milestone or pull request that is not a number. Reason: break-test issue #776 got a path in the place of the range (#799). The option `--dry` prints the title and the body of the issue and creates nothing. `check-change.mjs run | verify` runs the checks of a change in parts and writes or checks a receipt (see [check-change.mjs](#check-changemjs)). `heavy.mjs <command>` runs a heavy command in a slot, and `heavy-stats.mjs` summarizes the waits (see [Limits on agents](../autonomous-flow.md#limits-on-agents)). `finish-check.mjs` runs the checks before a push. `ship.mjs "<message>" [--all | <path>...] [--no-push]` commits, runs `finish-check.mjs`, and pushes in one call, and prints one summary line. `sheet.mjs row <match> "<text>" | add "<text>" | drop <match>` edits one row of the lead sheet and sets its `Updated:` stamp. `ci-log.mjs --pr <number> | --run <id> [--wait] [--out <dir>] [--max <lines>]` prints one line for each job of a CI run, saves the log of each failed job to `.superpowers/ci/`, and prints only its failure lines. `quiet.mjs <command>` runs a command in a slot of `heavy.mjs`, saves the full output to `.superpowers/quiet/`, and prints the exit code, the duration, the summary lines, and at most 30 failure lines. `failure-lines.mjs` is the filter for the failure lines that `ci-log.mjs` and `quiet.mjs` share. `resource-log.mjs` writes the resource log (see [Limits on agents](../autonomous-flow.md#limits-on-agents)). `triage-check.mjs <triage file> <review file>...` checks the triage of a sublead against the reviews: it exits 1 with a list when a finding ID of a review has no triage line, a triage line has no valid disposition or no reason, a severity differs from its ID, or a Critical or Important finding is deferred or rejected, and it exits 0 otherwise (formats in [sublead](sublead.md#the-triage)). `compact-log.mjs record` adds the compacts of the lead sessions to `/workspace/.agent/wishem/compacts.csv`. Run it after each compact and before each retrospective. `compact-log.mjs report` gives the facts for the retrospective (see [tokens](tokens.md#tools)). `token-log.mjs` and `usage-report.mjs` give the tokens and the weekly pace (see [The token budget](../autonomous-flow.md#the-token-budget)). The last column of `token-log.mjs --by agent` is `parent`: the ID of the parent agent of a nested agent, from `parentAgentId` of its `.meta.json`, or `-`. The key of an agent with no name from the lead transcript uses the `description` of its `.meta.json`. Run each script with `node`, as its own command, with no pipe: a pipe gives the exit code of the last command of the pipe.
