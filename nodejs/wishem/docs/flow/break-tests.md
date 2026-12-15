# Break-tests

Read this file before you create or start a break-test.

The owner decided on 2026-12-01 that break-tests live in the milestone `[WSH] Break-tests` (number 33). A break-test does not belong to the milestone of the change. Reason: the owner wants to throttle the effort for break-tests and to let the lead agent spend that quota on the break-test of the highest value. The owner decided on 2026-11-28 that a change gets no break-test itself. Reason: on 2026-11-28, 39 of 121 merged pull requests were test pull requests, most of them break-tests of one change, and changes waited for break-tests of their packages.

## The issues

- A change gets no break-test when it is complete. A change is merged after its final review. The milestone of a change is complete without break-tests.
- A library package is a package of `nodejs/wishem/` that a different package of `nodejs/wishem/` has in `dependencies`. A package in `devDependencies` only does not count. Reason: the package `docs-check` has each other package in `devDependencies`, and the owner decided on 2026-11-28 that this does not make each package a library package.
- Only source files count: a code file (`.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.gd`, `.cs`) anywhere in a library package. A test file (`*.test.*`, `*.spec.*`, `e2e`, a test folder), `*test-support*`, a fixture, a generated file (`*.gen.*`), a document, and a tool config (`*.config.*`, `*.config.d`) do not count.
- After the merge of a change, `after-merge.mjs` runs `break-test-issue.mjs --change --pr <pull request number>`. The script gives each library package whose source files the change changed one issue, as follows.
- A library package has at most one break-test issue that waits (board status `Todo`). The issue has the type `Review`, the title "Break-test: `<package>`", the label `app:wishem`, the milestone `[WSH] Break-tests`, and the project 6. Do not assign it to the owner.
- If the package has no issue that waits, the script creates one. If it has one, the script appends one block to the end of the body of that issue: the heading `## Added by #<number>`, the marker `<!-- break-test-pr:<number> -->`, the range of the merge commit, and the files. It keeps the old text. A pull request that the body already lists (the marker, or a list line `- #<number>:`) is not added again. A rerun repairs the type, project 6, and a missing status `Todo` of an open issue. It never changes the status `In Progress`, `Blocked`, or `Done`.
- An issue that is `In Progress` does not count. Reason: its break-test covers the code at its base commit, so a new issue is correct for the later change.
- The Review issue of a milestone lists each library package that the milestone changed and that has an open break-test issue. A break-test issue needs no label for this.

## The scope

- The scope of a break-test is the current code of the files that its issue names. The pull requests of the issue show where to look first.

## The order and the start

No break-test starts at this time (owner decision of 2026-12-07). The switch `breakTest.enabled` of `control/limits.json` (default `false`) controls this: the dispatch hook refuses a dispatch with the role `break-test` (the role name or the line `Role: break-test`) while the switch is not `true`. The hook does not refuse a dispatch with the role `other` or the skill `break-test`: the rule "Start no break-test" covers them. These rules apply when the owner sets the switch to `true`.

- The lead agent chooses the order of the break-tests:
  1. The packages that the next work changes.
  2. The packages that many packages use.
  3. The packages with the most issues of the type `Bug`.
- A break-test of a package does not start while a branch of a change in apply changes that package.
- A break-test does not delay the start of a planned change. When a break-test of a package conflicts with a planned change, the lead agent takes another package.
- One break-test runs at one time, in parallel with one implementation agent. It does not count in the cap for the implementation of changes, and it does not count in the one-agent limit of the throttle. It counts in the total of subagents (see [Limits on agents](../autonomous-flow.md#limits-on-agents)).
- A break-test runs on sonnet.
- Give each brief the line `Check: --delegation --total <n>`, with the role `break-test` and the model sonnet. The dispatch hook runs `dispatch-check.mjs` with it. See [Limits on agents](../autonomous-flow.md#limits-on-agents).
- Before each dispatch, run the token guard from a worktree: `node <state>/bt-guard.mjs`. See [The token limits of break-tests](../break-test-rules.md#the-dispatch-and-the-token-limits).
- The pace check of the throttle measures the tokens with `token-log.mjs` (rules R-011 and R-032). The soft caps of the pace check apply to break-tests. See [Limits on agents](../autonomous-flow.md#limits-on-agents).

## The run

- A break-test runs in a worktree of its own, from `main`. Its result is a pull request that changes tests only, and that closes the issue. The description of the pull request gives the totals of the two passes.
- The lead agent pushes a break-test branch only when the report shows that the final check of `break-test-rules.md` passed (lint, type check, and test of the package).
- When a break-test finds no gap and changes no test, close its issue with a comment that gives the totals of the two passes. No pull request is necessary.
- When a break-test finds a fault of the source, create an issue of the type `Bug` for the fault. The lead agent chooses its milestone: the milestone of the outcome, or `[WSH] R1 Tech Debt`. Do not correct the source in the pull request of the break-test.
