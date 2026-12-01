# Break-tests

Read this file before you create or start a break-test.

The owner decided on 2026-11-28 that a break-test runs once for each library package when a milestone is complete, and not after each change. Reason: on 2026-11-28, 39 of 121 merged pull requests were test pull requests, most of them break-tests of one change, and changes waited for break-tests of their packages.

- A change gets no break-test issue and no break-test when it is complete. A change is merged after its final review.
- A library package is a package of `nodejs/wishem/` that a different package of `nodejs/wishem/` has in `dependencies`. A package in `devDependencies` only does not count. Reason: the package `docs-check` has each other package in `devDependencies`, and the owner decided on 2026-11-28 that this does not make each package a library package.
- [When a milestone is complete](milestone-complete.md#when-a-milestone-is-complete) gives the step that creates the break-test issues.
- The issue of a package has the type `Review`, the title "Break-test: `<package>` in milestone `<milestone number>`", the label `app:wishem`, and the milestone. Add it to the project. Do not assign it to the owner. Create it with `break-test-issue.mjs`.
- The scope of the break-test is the source lines of the package that the merged pull requests of the milestone changed, and the tests that these pull requests added or changed for these lines. Do not include a line that an earlier break-test covered. The issue lists the files and gives the range of commits of each pull request.
- Do one break-test of a package at a time. Break-tests of different packages can run at the same time. A break-test does not take a slot that other work can use: when fewer subagents than the limit run, start the break-tests to fill the slots.
- A break-test runs in a worktree of its own, from `main`. Its result is a pull request that changes tests only, and that closes the issue. The description of the pull request gives the totals of the two passes.
- The lead agent pushes a break-test branch only when the report shows that the final check of `break-test-rules.md` passed (lint, type check, and test of the package).
- A break-test uses [`mutate.mjs`](scripts.md#mutatemjs) for the first pass of each source file. The script replaces the steps "run each mutation" and "first-pass totals". The agent still judges the survivors, writes the missing tests, and makes the mutations that the script cannot make. [`break-test-rules.md`](../break-test-rules.md#the-script-mutatemjs) lists each step.
- When a break-test finds no gap and changes no test, close its issue with a comment that gives the totals of the two passes. No pull request is necessary.
- When a break-test finds a fault of the source, create an issue of the type `Bug` for the fault in the milestone. Do not correct the source in the pull request of the break-test.
