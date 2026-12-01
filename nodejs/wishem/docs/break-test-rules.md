# Rules for a break-test in this project

These rules apply on top of the `break-test` skill. Where they differ from the skill, these rules win. They add to the skill. They do not remove a step of it.

## The two passes

- Do each step of the skill. This includes the two passes: the pass by mutation, and the inventory of the tests.
- The inventory gives each test, and each row of a test with a table of cases, the class PROVEN, WEAK, or CANNOT FAIL. Examine the helpers and the fixtures also.
- Record the first-pass totals before you change a test.
- A brief does not replace the skill. If a brief and the skill disagree on a step, do the step and say so in your report.

## The runner

- Use [`mutate.mjs`](flow/scripts.md#mutatemjs) for the mutations of its kinds, and the runner of the skill, `scripts/mutants.mjs` in the folder of the `break-test` skill, for each other mutation. Do not write your own script for the mutations. Run `init` of `mutants.mjs` once before the first mutation that you run by hand, and `verify` after the last one. `mutate.mjs` needs neither.
- The runner keeps its files in `.superpowers/break-test/` of your own worktree. Git ignores that folder. Put your list of mutations in that folder also.
- Do not write a file to a place that other agents share, such as the scratchpad of the session or `/tmp`.
- The runner restores each mutant from the object database of git and compares the git blob ID of each protected file with its ID at `init`. Do not use `git checkout` or `git stash` to restore: a different git process in the worktree can make them fail.

## The script `mutate.mjs`

[`mutate.mjs`](flow/scripts.md#mutatemjs) makes the mutations of the kinds that it lists, runs the tests that cover each one through `heavy.mjs`, in a sandbox of its own. Use it for the first pass of each source file of the scope. Run it in the foreground in parts: run the same command again after exit code 3, 5, or 75.

It replaces these steps of the skill:

- Step 3 (run each mutation) for the mutations that it makes: apply in a sandbox, type check the mutated file, run the tests that import the file, and record the first failed test of a machine report (`--bail=1`: one name for each kill, no count of the others, no log of the output). A kill needs a failed test; `invalid`, `unclear`, and `timeout` results are outside the score and stay open for you to judge. It never writes to the worktree of the agent. It runs the tests with no mutation at the start and at the end of each call. It runs the tests that import the file, not the full suite: say so in your report, and run the full suite yourself. It replaces neither `init` nor `verify` of `mutants.mjs`. Commit the source and test files before each call: `run` refuses a file that differs from HEAD.
- Step 4 (first-pass totals): `report` gives the totals for each file and for all files. Record the score before you change a test or run `--only`.
- In step 2, the list of the mutations of its kinds. The limit of 90 mutations for one source file stays and counts the mutations that you write by hand: set `--max-per-file` to 90 minus their number. `list` and `report` print how many mutations the limit left out.

It does not replace these steps:

- Step 1 and the rest of step 2: you still read the requirements and the code, and you list the mutations that a requirement needs and that the script cannot make (a different constant, a different method, a removed property, a changed return value, a message, a data file, a sequence of features, real processes). Run these with the runner `mutants.mjs`.
- Step 5 and the pass by test (the inventory of the tests, the helpers, the fixtures). Use the results of `report` and the full report file as input. The inventory needs a test for each kill, and `report` has one name for each kill, so it needs more runs.
- The decision for each survivor: you decide if the behavior is required. Mark an equivalent survivor with `judge <id> equivalent "<reason>"`. Write the missing tests. Prove each new test with a mutation: commit the test, then `run ... --only <id>` gives the proof. A kill stays only when its test passes with no mutation.
- Step 7 and the end of this file: three runs of the suite, the final check, the report with its nine items, and the commit.
- A timeout is not a kill. Decide by the rule of the skill, or run it again with a longer `--timeout`.

Each other rule of the skill and of this file stays: one run at a time in a tree and no background work. `mutate.mjs` changes only its sandbox, so a commit in your worktree is safe. Run `mutate.mjs clean <package folder>` after your report. Do not run `mutate.mjs` and `mutants.mjs` at the same time in one tree.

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
