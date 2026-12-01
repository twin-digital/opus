# Break-tests

Read this file before you create or start a break-test.

The owner decided on 2026-12-01 that break-tests live in the milestone `[WSH] Break-tests` (number 33). A break-test does not belong to the milestone of the change. Reason: a break-test does not hold a milestone open. The owner decided on 2026-11-28 that a change gets no break-test itself. Reason: on 2026-11-28, 39 of 121 merged pull requests were test pull requests, most of them break-tests of one change, and changes waited for break-tests of their packages.

## The issues

- A change gets no break-test when it is complete. A change is merged after its final review. The milestone of a change is complete without break-tests.
- A library package is a package of `nodejs/wishem/` that a different package of `nodejs/wishem/` has in `dependencies`. A package in `devDependencies` only does not count. Reason: the package `docs-check` has each other package in `devDependencies`, and the owner decided on 2026-11-28 that this does not make each package a library package.
- Only source files count: the files in `src/` and in `godot/` of a library package. A test file and a document do not count.
- After the merge of a change, `after-merge.mjs` runs `break-test-issue.mjs --change --pr <pull request number>`. The script gives each library package whose source files the change changed one issue, as follows.
- A library package has at most one break-test issue that waits (board status `Todo`). The issue has the type `Review`, the title "Break-test: `<package>`", the label `app:wishem`, the milestone `[WSH] Break-tests`, and both projects. Do not assign it to the owner.
- If the package has no issue that waits, the script creates one. If it has one, the script adds the pull request and the files to that issue.
- An issue that is `In Progress` does not count. Reason: the owner decided on 2026-12-01 that its break-test covers the code at its base commit, so a new issue is correct for the later change.
- The Review issue of a milestone lists each library package that the milestone changed and that has an open break-test issue. A break-test issue needs no label for this.

## The scope

- The scope of a break-test is the current code of the files that its issue names. The pull requests of the issue show where to look first.
- Skip a line that an earlier break-test covered and that did not change.

## The order and the start

- The lead agent chooses the order of the break-tests:
  1. The packages that the next work changes.
  2. The packages that many packages use.
  3. The packages with the most issues of the type `Bug`.
- A break-test of a package does not start while a branch of a change in apply changes that package.
- A break-test does not delay the start of a planned change. When a break-test of a package conflicts with a planned change, the lead agent takes another package.
- One break-test runs at one time, in parallel with one implementation agent. It does not count in the cap for the implementation of changes, and it does not count in the one-agent limit of the throttle. It counts in the total of 7 subagents.
- A break-test runs on sonnet.
- Before each dispatch, run `dispatch-check.mjs --delegation --total <n>`. See [Limits on agents](../autonomous-flow.md#limits-on-agents).
- Before each dispatch, run the token guard from a worktree: `node /workspace/.agent/wishem/bt-guard.mjs`. See [The token limits of break-tests](../break-test-rules.md#the-dispatch-and-the-token-limits).
- The pace limit of the throttle (`pace.mjs`) applies to break-tests while it is in force.

## The run

- A break-test runs in a worktree of its own, from `main`. Its result is a pull request that changes tests only, and that closes the issue. The description of the pull request gives the totals of the two passes.
- The lead agent pushes a break-test branch only when the report shows that the final check of `break-test-rules.md` passed (lint, type check, and test of the package).
- When a break-test finds no gap and changes no test, close its issue with a comment that gives the totals of the two passes. No pull request is necessary.
- When a break-test finds a fault of the source, create an issue of the type `Bug` for the fault in the milestone `[WSH] R1 Tech Debt`. Do not correct the source in the pull request of the break-test.
