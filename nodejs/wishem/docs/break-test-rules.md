# Rules for a break-test in this project

These rules apply on top of the `break-test` skill. Where they differ from the skill, these rules win. They add to the skill. They do not remove a step of it.

## The two passes

- Do each step of the skill. This includes the two passes: the pass by mutation, and the inventory of the tests.
- The inventory gives each test, and each row of a test with a table of cases, the class PROVEN, WEAK, or CANNOT FAIL. Examine the helpers and the fixtures also.
- Record the first-pass totals before you change a test.
- A brief does not replace the skill. If a brief and the skill disagree on a step, do the step and say so in your report.

## The runner

- Use the runner of the skill, `scripts/mutants.mjs` in the folder of the `break-test` skill, for each mutation. Write no script of your own for the mutations. Run `init` once before the first mutation, and `verify` after the last one.
- The runner keeps its files in `.superpowers/break-test/` of your own worktree. Git ignores that folder. Put your list of mutations in that folder also.
- Do not write a file to a place that other agents share, such as the scratchpad of the session or `/tmp`.
- The runner restores each mutant from the object database of git and compares the git blob ID of each protected file with its ID at `init`. Do not use `git checkout` or `git stash` to restore: a different git process in the worktree can make them fail.

## The lister `mutate.mjs`

[`mutate.mjs`](flow/scripts.md#mutatemjs) lists the mechanical mutations of a source file in the format of the runner. It runs no test and writes no source file.

- Step 2 of the skill: run the script one time, with all source files of the scope: `node nodejs/wishem/docs/flow-scripts/mutate.mjs <file>...`. The list is `.superpowers/break-test/mutations.json`. A second call with the same output is refused. Do not use `--force` to add files: it replaces the list. The script supports `.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`, `.mjs`, and `.cjs`. For other source files, such as `.gd` and `.cs`, write the mutations by hand.
- Give `--valid` to `init` of the runner, for example `--valid "cd pkg && pnpm exec tsc --noEmit"`. The test runner does not check types. Without `--valid`, a mutation that does not compile counts as a kill.
- An entry that the runner marks `NOT VALID` is not a result. Do not count it. Discard it, or write a valid mutation in its place with the same ID.
- The limit of 90 mutations for one source file counts the mutations that you add by hand. Set `--max` to 90 minus their number. The script prints how many it left out.
- You still read the requirements and the code. Add the mutations that a script cannot express: a different constant, a different method, a removed property, a changed return value, a message, a data file, a sequence of features, real processes. Put them in a second list file in `.superpowers/break-test/`, and run it with the runner.
- You still do the inventory of the tests, the helpers, and the fixtures. You still judge each survivor: decide if the behavior is required, write the missing test, and prove it with a mutation.
- Record the first-pass totals of `report` before you change a test.

## The lock

- Give the runner the shared lock at `init`: `--lock-file /tmp/wishem-heavy.lock`. Each run of the tests then takes the lock for that run only.
- If the runner stops with exit code 4 and says that the wait for the lock ended, call the same range again, at most 40 times. Then stop and report it with the output of `lslocks`.
- Each other heavy command, such as the final check, has the form `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with at most 40 tries when both slots are busy.
- Give the runner a test command that runs only the test files that cover the mutated files, where that is sufficient. Never run a command for the whole repository.

## No background work

- Do not use `run_in_background`, the Monitor tool, `nohup`, or `&`. A session that waits for background work can lose its worktree.
- Call `run` of the runner in the foreground. Each call stops after its time budget and prints the `--from` value for the next call. Give each call `--budget-seconds 120`, so that it ends in less than 150 seconds. The system moves a longer foreground command to the background.

## Scope

- For a mutant that survives where the spec requires the behavior, add or strengthen a test so that the mutant dies. Do not change non-test source.
- Rework each WEAK test and each CANNOT FAIL test so that it checks what its name says, and prove it with a mutation. This is in the scope of a break-test. Do not change a PROVEN test.
- If a survivor shows a real defect, an ambiguity of the spec, or dead code, do not correct it: put it in the list "Out of scope findings" of your report.
- Put each new test in the describe block of the behavior that it covers. No block named after the break-test. Test names and comments use ASD-STE100 Simplified Technical English and are short.
- Limit the mutants to a number that the time permits: at most 90 for one source file. Prefer mutants of conditions, boundaries, return values, and removed statements to mutants of message text.

## The end

- `verify` of the runner says that the protected files are equal to the state at `init`, and `git status` shows no change to a non-test source file.
- Run the final check under the lock: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run lint typecheck test --filter <package>`. `finish-check.mjs` does not run lint. Reason: the break-test pull request #863 failed lint in CI. Then format the changed files with `pnpm exec prettier --write`, and commit the new tests with `git commit --no-verify` and no attribution lines. Do not push.
- Write the full report of the skill, with each of its nine items, to `.superpowers/break-test/report.txt` of your worktree. A subagent cannot write a `.md` file there.
- Reply to the lead agent with a summary of less than 350 words: the first-pass totals of the mutants and of the tests for each file, each survivor and each test that is not PROVEN with what you did, the list "Out of scope findings", each step of the skill that you did not do with the reason, and the commit SHA or "no commit".

## For the lead agent

- When a break-test reports, run `verify` of the runner in that worktree before you continue. Look for a test process that stays alive and for a file with the name `core` in the package folder.
- Read the list of steps that the agent did not do. A break-test with a step that is not done is not complete. Send the agent back, or tell the owner.
- Push a break-test branch only when its report shows that the final check passed.
- Put the totals of the two passes in the description of the pull request.

### The dispatch and the token limits

The owner decided on 2026-12-01 that excess tokens stop new break-tests. The lead agent chose these limits. The start, the order, the cap, and the pace limit are in [Break-tests](flow/break-tests.md#the-order-and-the-start).

- Before each dispatch, run `node /workspace/.agent/wishem/bt-guard.mjs` from a worktree. The script prints GO or HALT. These limits give HALT:
  - 75 weighted units in 24 hours (about 50 is expected for one agent all day).
  - 4 units for each agent hour over the last three break-test agents (about 2 is expected).
  - 10 units for one agent.
- At a HALT, the lead agent starts no break-test, tells the owner, and adds a note to **Process notes**. A HALT stops new break-tests only.
