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

## finish-change.mjs

`finish-change.mjs <change>` does the fixed steps of a finisher. Run it from the root of the worktree of the change, as its own command, with no pipe. Give the Bash call a long timeout.

```bash
node nodejs/wishem/docs/flow-scripts/finish-change.mjs <change> [--specs-checked] [--no-push]
```

- **Steps.** The script does these steps in order: check that the tree is clean, check that the branch adds a changeset, fetch and merge `origin/main`, compare the specs with `main`, archive the change with its specs (`openspec archive <change> --yes`) and check the result, run Prettier on the files of the branch, validate the changed specs, run `render.mjs --check`, commit, run `finish-check.mjs`, run `check-change.mjs run`, and push with `ship.mjs`. Each heavy command goes through `heavy.mjs`.
- **Validation.** The script runs `openspec validate --strict --json` with the binary of the repository. It counts only the changed specs. It runs the same command on the spec of `main`. An issue that the spec has on `main` does not stop the script. An error of a run stops the script with one line; the script never reads an error as "no issues".
- **Resume.** The script writes each finished step and the head to `.superpowers/finish-<change>.json`. A second call continues after the last step that has the current head. A new commit changes the head, so each step runs again. If a run ends between the archive and the save, the next run checks the result of the archive again. A state file that is not valid JSON gives exit code 2: delete it and run again. The full output of each tool is in `.superpowers/finish-<change>-<step>.log`.
- **Output.** One line for each step, at most 30 lines of at most 300 characters.
- **Stops.** The last lines of the output give the cause of the stop and the next action of the agent.

| Exit code | Meaning                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------- |
| 0         | All steps are done.                                                                               |
| 1         | A step failed. The last lines of its output are printed.                                          |
| 2         | Usage error, branch `main`, a detached HEAD, an unknown change, or a state file that is not JSON. |
| 3         | Merge conflict. The merge is open. `git merge --abort` restores the branch. The files are listed. |
| 4         | A spec needs a decision. See below.                                                               |
| 5         | The branch adds no changeset. Write one, commit it, and run again.                                |
| 6         | The tree has uncommitted files that the script does not own. They are listed.                     |
| 7         | `check-change.mjs run` ended with exit code 3. Run the same command again.                        |
| 75, 124   | `heavy.mjs` has no free slot (run again), or its timeout ended the command (stop).                |

- **Spec stop (exit code 4).** The archive replaces the whole requirement of `main` for each MODIFIED requirement of the delta. The script lists a requirement that the delta names and that `main` changed after the base. The base is the older of the merge base of the first call and the parent of the commit that added the delta. It lists a MODIFIED requirement of the delta that lacks a scenario that `main` has. Compare them with `main`. Fix the delta and commit, or run again with `--specs-checked`. The flag covers the commit of `main` that the script fetched in that call. If `main` changes a requirement that the delta names after that commit, the script stops again. A name that is `.`, `..`, has a slash, or starts with a dash gives exit code 2.
- **`--no-push`.** The script runs `ship.mjs` with `--no-push` and leaves the step `push` open.
- **The script does not** force push, delete a branch, remove a file outside the change, skip a failed check, or write the text of the pull request, the changesets, the rulings, or the follow-up issues.
- Run the tests with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/finish-change.test.mjs`.

## mutate.mjs

`mutate.mjs` makes the mutations of the pass by mutation, runs the tests that cover each one, and never writes to a file of the worktree of the agent. It writes only to `.superpowers/mutate/`. Run it from a worktree, in the foreground, with no pipe. The script mutates the files of HEAD in a sandbox. The agent commits the source files and the test files before `list` and `run`.

```bash
node nodejs/wishem/docs/flow-scripts/mutate.mjs setup <package folder>
node nodejs/wishem/docs/flow-scripts/mutate.mjs list <package folder> <file>... [--max-per-file <n>]
node nodejs/wishem/docs/flow-scripts/mutate.mjs run <package folder> <file>... [--tests <file or pattern>]... [--max-minutes <n>] [--only <id>...] [--timeout <s>] [--max-per-file <n>]
node nodejs/wishem/docs/flow-scripts/mutate.mjs report [<package folder>]
node nodejs/wishem/docs/flow-scripts/mutate.mjs judge <id> equivalent "<reason>"
node nodejs/wishem/docs/flow-scripts/mutate.mjs clean <package folder>
```

- **Paths.** The package folder is relative to the current folder. Each file is relative to the package folder. A call with an absolute path, a path outside the package, a file that HEAD does not track, a test file, or a symbolic link ends with exit code 2.
- **`setup`.** It makes the sandbox: a detached worktree of HEAD in `.superpowers/mutate/<package>/tree`. It installs the dependencies (`pnpm install --frozen-lockfile --offline`, then a normal install when that fails) and builds the package and its dependencies (`pnpm exec turbo run build --filter=<package name>...`), both through `heavy.mjs`. The build runs again when HEAD changes. Each step ends in less than 150 seconds and keeps its result. When a step does not end, `setup` exits with 3: run it again. `setup` also exits with 5 (resource limit) and 75 (no free slot): run the same command again later. It prints the time and the disk use. It exits with 2 when the disk has less than 10 GB free or when `git worktree add` is refused.
- **`clean`.** It stops the processes of the sandbox and removes the sandbox. It is safe to run again.
- **`list`.** It writes the mutations of the committed files to `.superpowers/mutate/<package>/list.txt` (id, `file:line`, kind, line before and after) and runs nothing. It keeps at most 90 mutations of a file and prints how many it left out (`left out by --max-per-file <n>`). `--max-per-file` sets another number. The kept mutations are the ones with the lowest hash, so the choice is stable.
- **Parser.** The script uses the `typescript` package of the repository. A mutation changes one range of the text of one file. Its ID is `<file name without extension>:<line>:<kind>:<hash>`. One program text gives one mutation. The hash covers the path, the position, the kind, and the old and new text, so the ID stays the same while the file stays the same.
- **Kinds that the script makes.**
  - `compare`: `<`, `<=`, `>`, `>=` changed to the next boundary.
  - `equality`: `===`, `!==`, `==`, `!=` reversed.
  - `logical`: `&&` and `||` exchanged.
  - `negate`: the condition of an `if` or of `?:` negated.
  - `guard`: the condition of an `if` that ends in `return`, `throw`, `break`, or `continue` replaced by `false`.
  - `early-return`: a `return` statement in an `if` removed.
  - `call`: a statement that holds a call (also with `await`) removed. A declaration is not a call.
  - `await`: `await` removed.
  - `finally` and `catch`: the body replaced by `{}`.
  - `boolean`: `true` and `false` exchanged.
  - `number`: a number literal plus one.
  - `error-code`: a string such as `ENOENT` or `ERR_X`, a string for the property `code`, or a string that a `.code` is compared with, with `_` added.
  - `optional-arg`: the last argument of a call with two or more arguments, or an options object that is the only argument. A removed required argument does not compile: the result is `invalid`.
  - `nullish`: `a ?? b` changed to `a`.
- **Kinds that the script does not make.** Type-only code (types, interfaces, `declare`, type arguments), comments, imports and re-exports, and calls to `console`, `log`, and `logger` (also their arguments). Conditions of loops (a loop that does not end gives a timeout). Text of messages. Other values: a different constant, a different method (`some` for `every`), a different index, a removed property, a swapped argument, and a changed return value. The agent writes these by hand.
- **Tests for a mutation.** `--tests` (each is a vitest file or pattern, relative to the package folder), else the test files of the package that import the file directly or through other files of the package (the import graph of the sources), else all the test files of the package.
- **Run.** `run` needs `setup` first and refuses when a named file, a test file of the package, or the lockfile differs from HEAD in the worktree of the agent (exit code 2, the line names the files). For each mutation the script writes the changed file in the sandbox, runs the tests through `heavy.mjs` (`env NODE_OPTIONS=--max-old-space-size=1024 NO_COLOR=1 MUTATE_REPORT=<file> sh -c 'date +%s%3N ><start file>; exec "$@"' sh timeout -k 5 <s> pnpm exec vitest run --maxWorkers=2 --bail=1 --reporter=json <files>`, or `node --test --test-reporter=tap <files>`, with no bail, for a package without vitest), and goes on. Before each call the sandbox moves to HEAD. The limit `timeout` is three times the time of the baseline, from 20 to 100 seconds. The time starts when the command starts, so a wait for a slot does not count. `--timeout` sets it (at most 120, and it must fit `--max-minutes`). Exit code 75 of `heavy.mjs` (no free slot) is tried again after one second, until the time of the call ends. A test command that exits with 75 and does not print the message of `heavy.mjs` runs twice, and then the result is `unclear`. The script starts no run when the resource log (`resources.csv`, last line, at most 3 minutes old) shows memory above 80 % or throttling above 20 %. It prints the cause and exits with 5. Run the same command later.
- **Result of a mutation.** A kill needs the name of a failed test in a machine report (vitest JSON, or `node --test` TAP). A test that fails by an assertion or a thrown error is a kill. Each other result has its own state and is outside the score: `survived`, `timeout` (the tests ended by the limit, by exit code 124 or 137, or one test exceeded its limit; run again with a longer `--timeout`), `invalid` (the type check of the TypeScript language service finds a new error; no test ran), `unclear` (no report, no executed test, a failed hook or file, an unhandled error, or a signal or exit code with no failed test), `not run` (the baseline fails), and `unclear (flaky)` (the test of a kill fails with no mutation).
- **Baseline.** At each call, before the first mutation of a set of tests, the tests run once with no mutation. At least one test must run and none may fail, else the call ends with exit code 4 and the last lines of the output. At the end of the call, the script runs each set of tests with a kill once with no mutation. A kill stays only when its test passes there. A kill that the call cannot check stays open and runs again. A call needs time for one mutation run and one run with no mutation; when the tests are too slow for that, `run` ends with exit code 2.
- **Parts.** A call ends in `--max-minutes` minutes (default 2, at most 140 seconds), the wait for a slot included. It starts a test run only when the limit, the wait for a slot, and the end of the run fit in the time that is left. The script keeps the state in `.superpowers/mutate/<package>/state.json`. A next call goes on with the next mutation. A result stays only when the source file, the test files, and the lockfile have the same hashes as at the call that made it. The script prints how many results it drops.
- **Lock.** Each command of a package takes one lock for the life of the process (`flock`). A second call of the package ends with exit code 2. The lock is free after each end of the process, also after SIGKILL. Two packages have two sandboxes and share no file.
- **Killed call.** After SIGKILL the helper of the lock ends the processes of the sandbox and releases the lock. A next call of `run`, `setup`, or `clean` sweeps the processes that remain.
- **Processes.** The script starts the tests in their own process group, with no core file. After each run it records the descendants of the run and the processes that name the sandbox in the environment, the working folder, or the command line. It kills the group, waits, scans up to three times, and kills the rest. A call of `run`, `setup`, or `clean` also stops the processes that a dead call left. The end of a run does not wait for the output of a child. After a SIGINT, SIGTERM, or SIGHUP the script stops these processes and exits. The script never uses `git stash`. A cut run leaves nothing to restore: the file of the agent has no change, and the sandbox moves to HEAD at the next call.
- **Report.** `report` prints at most 40 lines for each package that has at most 20 files: the commit, a `STALE` line when a source file, the test files, or the lockfile differ from the state (exit code 1), the totals for all files and for each file (the counts of the states add up to the number of mutations; `--max-per-file` leaves some out, and the line counts them), each survivor (`file:line`, kind, the line before and after), and each timeout, invalid, unclear, and not run mutation. When a test file reads built output (see **Does not do**), one `DIST TESTS` line names these test files, and each survivor that they cover has the mark `(dist tests do not see it)`. It writes the full list to `.superpowers/mutate/<package>/report.txt`. `judge <id> equivalent "<reason>"` marks a survivor as equivalent. Record the first-pass totals before a `--only` rerun, which replaces the result of its mutation.
- **Does not do.** The script does not run the full suite (it runs the tests that import the file, or all tests), does not keep the list of all failing tests (`--bail=1` gives the first), and does not run the pass by test or `init` and `verify`. It type checks the mutated file only. It does not build for each mutation, so a test that reads built output (a test or a source file that it imports holds a path with `dist/`) cannot see a mutation: write the mutation by hand and build, or leave it out. It does not type check the files that import the mutated file. Aliases and `new URL` workers are not in the import graph: use `--tests`.
- **Exit codes of `run` and `setup`.**

| Exit code     | Meaning                                                                                 |
| ------------- | --------------------------------------------------------------------------------------- |
| 0             | The call ended with no stop. Read `report` for the results.                             |
| 1             | An error.                                                                               |
| 2             | Usage error, a file that differs from HEAD, a refused path, no setup, or a second call. |
| 3             | The time of the call ended. Run the same command again.                                 |
| 4             | The baseline fails (a test fails, no test runs, or the run ends with no report).        |
| 5             | The resource log shows too much memory or throttling. Run the same command again later. |
| 75            | `heavy.mjs` has no free slot until the time ends. Run the same command again.           |
| 129, 130, 143 | Stopped by SIGHUP, SIGINT, or SIGTERM. The script stops its processes.                  |

`report` exits with 0 when no survivor, timeout, mutation not run, or pending mutation is open, with 1 when one is open, and with 2 when there is no state. `judge` exits with 1 for an unknown mutation or a mutation that is not a survivor, and with 2 for a usage error.

- Run the tests with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/mutate.test.mjs nodejs/wishem/docs/flow-scripts/mutate-safety.test.mjs nodejs/wishem/docs/flow-scripts/mutate-classify.test.mjs nodejs/wishem/docs/flow-scripts/mutate-limits.test.mjs`. The four files take about 190 seconds together: run one file at a time.

## check-change.mjs

`check-change.mjs` runs the checks of a change in parts and writes a receipt. Run it from the root of the worktree, with no pipe. An unknown flag, a single-dash argument, or a stray argument gives exit code 2. `--flag=value` works as `--flag value`.

```bash
node nodejs/wishem/docs/flow-scripts/check-change.mjs run [--base <ref>] [--repeat <n>] [--ui] [--packages a,b] [--test-groups <n>] [--max-minutes <n>]
node nodejs/wishem/docs/flow-scripts/check-change.mjs verify <receipt> [--commit <sha>] [--packages a,b] [--base <ref>] [--need build,typecheck,lint,test,ui,repeat:<n>]
```

- **Packages.** `run` takes the changed files against the merge base with `origin/main`. `--base` sets another ref. It must be a commit that is an ancestor of `origin/main`. A changed file maps to the needed packages as follows.
  - A file of a package: that package and the packages that depend on it, from the `package.json` files of the workspace. A moved file counts for its old path and its new path.
  - A file of a package that the change deletes: the packages that depended on it at the merge base.
  - A file in `.changeset/`: no check.
  - A file that a test of a package reads: that package and its dependents. The table `READERS` in the script lists these files (for example `nodejs/wishem/docs/architecture/**` for `@thrashplay/wishem-docs-check`). A file that a package owns can also be in the table. Then the readers are needed in addition to the owner. A test of the script searches the tests of `nodejs/wishem/` for reads that leave their package and fails for a read that is neither a dependency nor in the table.
  - Other documentation (`nodejs/wishem/docs/**`, `openspec/**`, `docs/**`, `*.md`) that no test reads: no check.
  - A file in `nodejs/wishem/docs/flow-scripts/`: one part that runs `node --test` on each `*.test.mjs` of that folder.
  - Each other file that no package owns (lock file, `turbo.json`, `pnpm-workspace.yaml`, `.github/**`, `.prettierrc`, other `tooling` files): all packages.

  `run` prints one line `CHECK scope: <reasons>` for each file that no package owns. When nothing needs a check, `run` prints `CHECK not needed: <reason>` and exits with code 0. `--packages` sets the exact list instead. An empty value of `--packages` or `--need` is a usage error.

- **Parts.** Each part is one command through `heavy.mjs`. `build`, `typecheck`, and `lint` each run as one group for all needed packages (`turbo run build --filter a --filter b`). When a group prints `CUT`, `run` splits it in two halves and runs each half. When a group fails, `run` reads the turbo `ERROR` lines. The packages of these lines have the result `failed`. The other packages of the group have the result `not known` (not failed, not passed). A resume runs the `not known` packages again in their own group. The receipt names the packages of each group. `test` is one part for each package on the default Node.js. `--repeat <n>` adds `n` more runs of `test`. `--ui` adds `test:ui` for a package that has the script. The build group also builds `@twin-digital/vitest-config`, because the test parts need it.
- **No cache for tests.** The parts `test`, `repeat`, and `ui` use `turbo --only --cache=local:,remote:`. This option neither reads nor writes the turbo cache, so a replay never replaces a test run. The groups of `build`, `typecheck`, and `lint` may replay. The receipt holds `cached: {hit, total}` from the turbo summary for each part.
- **Node.js version.** Each part must run on the Node.js major of `engines` (or `.nvmrc`) in the root `package.json`. Before the first part, `run` compares the Node.js of `PATH` with that major. On a mismatch, `run` prints one line with the required major, the found version, and the prefix `PATH=<folder>:$PATH` (when a matching Node.js is under `~/.nvm/versions/node/`), and exits with code 2. No part runs. Each part records its Node.js version.
- **Count of tests.** The receipt holds the number of tests that passed or failed for each `test` part. Skipped and todo tests are not in the count. The count comes from the vitest line `Tests ...` or from the `pass` and `fail` lines of `node --test`. A `test` part with 0 counted tests has the result `zero` and fails, when git tracks a test file in the package. The failure line names the number of skipped and todo tests. When git tracks no test file, the part has the result `notests` and does not block.
- **No scripts.** A changed package with none of the scripts `build`, `typecheck`, `lint`, and `test` is recorded as `no scripts`. It does not block.
- **Slots.** Exit code 75 of `heavy.mjs` (no slot) is tried again, at most 40 times. Exit code 124 is a failed part with the word `CUT`. The limits of `heavy.mjs` do not change.
- **A test that is too long.** When a `test` part prints `CUT`, run the same command again with `--test-groups <n>`. The script sorts the test files of the package and sends each file to one of `n` groups. Each group is one part (`test:g1of3`) that passes its files to vitest after `--`. Use a higher `n` until no group is cut. The command list is different, so the new run has its own receipt.
- **Resume.** `run` again for the same commit and the same command list skips the parts that passed. `--max-minutes <n>` (default 8, at least 3) stops between parts, prints how many parts remain, and exits with code 3. Run the same command again, in a new foreground call. A resume reuses only the parts that ran in the same worktree path.
- **Output.** At most 40 lines: one line for each package, the failure lines of the failed parts (at most 30), and the path of the receipt. The exit code is 0 (all parts passed, or no check needed), 1 (a part failed), 2 (usage error, or a worktree that is not clean), or 3 (stopped).
- **Receipt.** The receipt is a JSON file in `/workspace/.agent/wishem/receipts/` with the name `<short sha>-<hash of the command list>.json`. It holds the full commit, the tree SHA, the packages, and each part with its command, the Node.js version of the child, the exit code, the start, the duration, the path and the SHA-256 of its log, and whether the worktree was clean before and after the part. The logs are in `receipts/logs/`, so that they outlive the worktree. `run` deletes the receipts and logs that are older than 7 days. It deletes only files with its own name form, one file at a time. One writer at a time holds `<receipt>.lock`. The script writes the receipt by rename. A part that leaves the worktree dirty (a changed file or an untracked file that git does not ignore) has the result `dirty` and stops the run.
- **Verify.** `verify` finds the needed packages with the same function as `run`. Git gives the changed files again, so the receipt cannot lower them. The output and the exit code are one of the following.
  - `RECEIPT valid: <n> parts, <m> packages, kinds <list>, base <short sha>, replayed <k>` and exit 0. `<k>` is the number of group parts that turbo replayed from its cache.
  - `RECEIPT not valid: <reasons>` and exit 1.
  - `RECEIPT not needed: <reason>` and exit 3, when no part is needed. This is never `valid`.
  - `RECEIPT usage error: <reason>` and exit 2.

  When `--packages`, `--need`, or `--base` is in use, a valid receipt prints a second line `NARROWED by <options>`. A narrowed `valid` does not cover the whole change.

- **Valid receipt.** A receipt is valid only when all of the following are true.
  - The commit and the tree are those of HEAD. With `--commit`, they are those of that commit, and the tree of HEAD is equal to it.
  - With HEAD, the worktree is clean now.
  - Each part passed, and was clean before and after.
  - Each needed part exists for each needed package, with the expected command.
  - Each part ran on the Node.js major of the repo, also `build`, `typecheck`, `lint`, and the flow script tests.
  - A split `test` has each group and covers each test file that exists now.
  - Each log exists with the recorded hash.
  - A missing, malformed, or older-format receipt is not valid.
  - The needed parts default to `build,typecheck,lint,test`.
- **Limit.** A receipt is evidence of an honest run. It gives no protection against an agent that writes a false file.

## The scripts

- **Event scripts of the lead agent.** Each prints at most 10 lines. Each has a test (`*.test.mjs`) that touches no real state, GitHub, or worktree.
  - `dispatch-check.mjs --implementers <n> --total <n> [--issue <item ID> --row "<row>"]` (also `--for-token-use --milestone-slot <n>` and `--delegation --total <n>`) checks that the newest line of `resources.csv` is valid and at most 3 minutes old, memory is below 80 %, throttling is below 20 %, and `/tmp` has at least 10 GB free. A line is valid when it has the same cell count as the header, finite memory and throttling values in non-empty cells, and an age from 0 to 3 minutes (at most 5 seconds in the future). Else the reason is `resource log line not valid`. The script reads the cells by the header names. It compares the counts with the caps in `CAPS` (implementers 1, total 7, milestone slot 1). A script cannot see the running agents, so the caller gives the counts of the agents that run BEFORE the new agent. `--implementers` and `--total` do not include the agents of the milestone `[WSH] Token use` (#1072); `--milestone-slot` counts only those agents. With `--for-token-use` (the new agent works on #1072), only the slot count and the resources count. A delegation agent takes no implementer slot, so `--delegation` checks only the total. A missing count that the mode needs, a count that is not an integer, or a flag value that starts with `--` gives exit 2. It prints `DISPATCH yes` (exit 0) or `DISPATCH no: <reasons>` (exit 1). Only on yes, `--issue` sets the board item to progress and `--row` adds the row of the lead sheet. If the sheet row fails after the board write, it prints one line that says what it wrote and exits 1.
  - `after-merge.mjs <number> --issue <number>... [--worktree <path> [--reports-copied]] [--row <match>]` confirms with the REST API that the pull request is merged. It closes no issue. It sets the board item of each issue to `Done` (the item matches the number and the repository `twin-digital/opus`), prints the run id of `main` for the merge commit (it polls for at most 60 seconds), and drops the sheet row with `--row`. With `--worktree`, it removes the worktree and its local branch only when all of these are true: the path is under `.claude/worktrees/`; the worktree is not the worktree of the current directory and is not locked; it has no uncommitted and no untracked file that Git does not ignore; `.superpowers/` (and its subfolders) holds no file, or you gave `--reports-copied` after `agent-return.mjs`; the branch head is the head commit of the pull request or an ancestor of it (compare API, `behind_by` 0; `merge-when-green.mjs` can merge `main` into the pull request on GitHub, and a squash merge keeps the commits off `main`); and the branch is not `main`, not the default branch, and not in use by another worktree. `git worktree remove` deletes ignored files, so the check of `.superpowers/` protects the reports. It names at most 3 files. Other ignored files do not block. After the branch delete, it removes the `branch.<name>` config section. Otherwise it prints the reason and exits 1. It never forces. As its last step it runs `break-test-issue.mjs --change --pr <number>`. The step runs also when an earlier step fails. A failure of that step does not stop or undo the other steps. The output then has the line `break-test step failed`, and the exit code is 1. A rerun is safe: a row that is gone and a worktree that is already removed are reported and skipped.
  - `agent-return.mjs <worktree> <dest folder>` copies each file of `.superpowers/` and its subfolders out of a worktree and keeps the relative path. It leaves out a file over 1 MB, a symbolic link (it follows none), and each file in the folders `triage-test-*`, `ci/`, `quiet/`, and `node_modules/` (a file with such a name is copied). It refuses a `.superpowers` that is a symbolic link. It prints `left out <n> file(s)`. It compares the destination with `realpath` and refuses a destination inside the worktree. It never overwrites a file that has other content: the copy gets the suffix `-<hash>`. It prints the copied paths and `git status --short`. If the worktree does not exist, it exits 1 with one line: an isolated agent with no tracked change loses its worktree, and its text can be recovered from its transcript.
  - `finish-change.mjs <change> [--specs-checked] [--no-push]` does the fixed steps of a finisher. See [finish-change.mjs](#finish-changemjs).
  - Run the tests with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/<name>.test.mjs`.
- **Read scripts of a planner and of a reviewer.** Each script uses no model and reads only files and Git. Both scripts share `read-limit.mjs`. Each has a test.
  - Output limit: at most 40,960 bytes in one output. The limit counts bytes, not characters.
  - A part that does not fit prints as far as the space goes. Later parts that fit still print.
  - A cut or unprinted part has one line with the full argument `<path>:<from>-<to>` for `read-many.mjs`. The path is relative to the repository root. An argument with a space or a special character is in quotes.
  - Several unprinted parts also have one last command line with all arguments. The hint lines, the notes, and this command count in the limit. When all arguments do not fit, the command has whole arguments only. The next line is `and <n> more not listed: run again with fewer reads`. The exit code is 1.
  - A part with no path (the requirement names) has no argument. Its line says `no command prints the rest` or `no command prints it again alone`. The exit code is 1.
  - A line over 8 KB prints cut. The marker gives the byte range. The argument `<path>:<line>@<fromByte>-<toByte>` reads the rest to the end of the line, so a chain of the markers gives each byte. A cut ends at a whole character.
  - A list of notes that is too long ends with `and <n> more`.
  - Exit codes: 1 for an error note or a cut note list (it wins over 3), 3 for a cut output, 2 for a bad call.
  - `read-pack.mjs <change> [--task <n>] [--base <ref>]` reads `openspec/changes/<change>/` or the same name in `openspec/changes/archive/` (the newest archive wins).
    - It prints the section `## Task <n>` of `tasks.md`, each part that the `Read:` lines of the task name, and the diff stat last.
    - A `Read:` line may be `**Read:**`, `- Read:`, or in any case. It may continue on the next lines, up to a blank line, a list item, or a heading. The script reads each `Read:` line.
    - A task with no `Read:` line, or with an empty one, gives `NOTE:` and exit 1.
    - `D<n>` or `"<heading>"` prints a design section with its sub-sections. A name in quotes after `of this file` prints a section of `tasks.md`.
    - The words `test guide` print the section "The test guide".
    - A requirement name, or a scenario name (it prints its requirement), prints the requirement from the delta spec of the change first, then from `openspec/specs/`.
    - Spec qualifiers: `(from "<name>")` prints from that requirement to the end of the spec. `(the first <number> requirements)` (one to ten, or digits) and `(the last requirement)` print exactly these. `(all)` prints the whole spec.
    - A requirement name together with `from`, `first`, or `last` prints the union. `from` together with `first` or `last` prints the union.
    - A qualifier in parentheses that the script does not know prints the whole section or spec. The line `WHOLE: <label> (the qualifier "<text>" is not applied)` follows.
    - Text of a spec reference outside quotes, parentheses, and the words `spec`, `requirement`, `scenario`, `and`, `or` gives the line `NOT APPLIED: <text>` and exit 1.
    - A capability with no name prints the whole delta spec, or the main spec when there is no delta.
    - A section that two names select, or that overlaps another, prints once. The label names all names.
    - A `design-record.md` name prints the line `SKIPPED:`.
    - A part that the script cannot place, a name that is not in the files, a missing task, and a missing base give `NOT FOUND: ...` and exit 1.
    - A heading in a code fence (the same character and at least the same length close it) or in an HTML comment is no heading.
    - The diff stat has at most 60 file lines and the summary line. The script keeps its space.
    - Without `--task`, it prints the proposal, the headings of `design.md` and `tasks.md` with line numbers, the requirement names of the delta specs, and the diff stat.
  - `read-many.mjs <file>[:<from>-<to> | :<line> | :<line>@<fromByte>-<toByte>] ...` prints each file range with a header line and line numbers.
    - A relative path starts at the repository root. A path outside the root is refused (`REFUSED:`), except `/workspace/.agent/wishem/`.
    - A range past the end of the file is clamped, or reported when it starts past the end.
    - An empty file prints `EMPTY: <path>` (exit 0).
    - A missing file, a folder, a bad range, and a refused path give one line and exit 1.
- To push, run `node nodejs/wishem/docs/flow-scripts/ship.mjs "<message>" [--all | <path>...] [--no-push]` from the root of the worktree. It stages, commits with `--no-verify`, runs `finish-check.mjs`, pushes with `git push --no-verify origin HEAD:<branch>`, and checks that the git config holds no `x-access-token`. It pushes only when `finish-check.mjs` prints no FAIL line. It refuses `main` and a detached HEAD. After a failed CI run, run `ci-log.mjs --pr <number>` and read only its output.
- The folder [`flow-scripts`](../flow-scripts/) holds the scripts for these steps. `merge-when-green.mjs <number>` waits for the checks of a pull request, merges it, and updates the branch and waits again when `main` moved. The step "merge, or update the branch and wait for the checks" holds the lock file `/tmp/wishem-merge.lock` (`flock`), so that one pull request at a time is in that step. The wait for the first checks is outside the lock. Reason: each merge moves `main`, the other runs then update their branch and lose their round; three runs lost four rounds each on 2026-11-28. Its last line is `<number> merged=<true|false>`. The exit code is 0 when the pull request is merged and 1 when it is not merged. The lead agent does the steps after the merge (the worktree, the board) only after exit code 0 and the last line `<number> merged=true`. Reason: on 2026-11-28 the lead agent ran it with `| tail`, did not see `861 merged=false`, closed #842, and removed its worktree. `board.mjs <item ID>=<todo|progress|blocked|done>` sets the status of an item of the project. `break-test-issue.mjs --change --pr <pull request number> [--dry]` runs after the merge of a change. It reads the merged pull request and its changed files from GitHub, and it keeps the source files of library packages: a code file (`.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.gd`, `.cs`). A test file, `*test-support*`, a fixture, a generated file, a document, and a tool config do not count. The library packages come from the `package.json` files of `origin/main`. For each such package it keeps one break-test issue that waits (board status `Todo`) in the milestone `[WSH] Break-tests`: it appends one block (the pull request and the files) to the end of its body, or it creates the issue with the type `Review`, the label `app:wishem`, and both projects. An issue that is `In Progress`, `Blocked`, or `Done` does not wait. A rerun appends nothing; it repairs the type, the projects, and a missing status of an open issue. A status that the script cannot read for an open issue is an error: the script exits 1 and writes nothing for that package. A package with no source change gets no issue. The option `--dry` prints what the script would do and writes nothing. `after-merge.mjs` runs it as its last step (see [Break-tests](break-tests.md)). The script has only this mode. `check-change.mjs run | verify` runs the checks of a change in parts and writes or checks a receipt (see [check-change.mjs](#check-changemjs)). `heavy.mjs <command>` runs a heavy command in a slot, and `heavy-stats.mjs` summarizes the waits (see [Limits on agents](../autonomous-flow.md#limits-on-agents)). `finish-check.mjs` runs the checks before a push. `ship.mjs "<message>" [--all | <path>...] [--no-push]` commits, runs `finish-check.mjs`, and pushes in one call, and prints one summary line. `sheet.mjs row <match> "<text>" | add "<text>" | drop <match>` edits one row of the lead sheet and sets its `Updated:` stamp. `ci-log.mjs --pr <number> | --run <id> [--wait] [--out <dir>] [--max <lines>]` prints one line for each job of a CI run, saves the log of each failed job to `.superpowers/ci/`, and prints only its failure lines. `quiet.mjs <command>` runs a command in a slot of `heavy.mjs`, saves the full output to `.superpowers/quiet/`, and prints the exit code, the duration, the summary lines, and at most 30 failure lines. `failure-lines.mjs` is the filter for the failure lines that `ci-log.mjs` and `quiet.mjs` share. `resource-log.mjs` writes the resource log (see [Limits on agents](../autonomous-flow.md#limits-on-agents)). `triage-check.mjs <triage file> <review file>...` checks the triage of a sublead against the reviews: it exits 1 with a list when a finding ID of a review has no triage line, a triage line has no valid disposition or no reason, a severity differs from its ID, or a Critical or Important finding is deferred or rejected, and it exits 0 otherwise (formats in [sublead](sublead.md#the-triage)). `compact-log.mjs record` adds the compacts of the lead sessions to `/workspace/.agent/wishem/compacts.csv`. Run it after each compact and before each retrospective. `compact-log.mjs report` gives the facts for the retrospective (see [tokens](tokens.md#tools)). `token-log.mjs` and `usage-report.mjs` give the tokens and the weekly pace (see [The token budget](../autonomous-flow.md#the-token-budget)). The last column of `token-log.mjs --by agent` is `parent`: the ID of the parent agent of a nested agent, from `parentAgentId` of its `.meta.json`, or `-`. The key of an agent with no name from the lead transcript uses the `description` of its `.meta.json`. Run each script with `node`, as its own command, with no pipe: a pipe gives the exit code of the last command of the pipe.
