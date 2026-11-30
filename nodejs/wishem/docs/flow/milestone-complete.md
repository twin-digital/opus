# When a milestone is complete

Read this file after the last change of a milestone is merged, and before you write the test guide of a milestone.

1. After the last change of the milestone is merged, create one break-test issue for each library package whose source the changes of the milestone changed. Use `break-test-issue.mjs --milestone <number> --package <name> --pr <n> [--pr <n> ...] <file>...` with the merged pull requests of the milestone that changed the package. See [Break-tests](break-tests.md#break-tests) for the scope.
2. Start the break-tests. Break-tests of different packages can run at the same time. Do one break-test of a package at a time. The milestone is not complete until each break-test is done and each issue of the type `Bug` of the milestone is fixed. A fix of a `Bug` in a library package is in the scope of the break-test of that package when that break-test is still open. When it is closed, the fix gets no new break-test.
3. If the milestone has more than three changes, review the full result of the milestone with a subagent that did not write it. Correct each fault that the review finds.
4. Run a full type check of all Wishem packages, after a build. Run each command from the root of the worktree. Split a command into parts when it takes more than 140 seconds:

   ```bash
   node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter './nodejs/wishem/*'
   node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck --filter './nodejs/wishem/*'
   ```

   A failure is an issue of the type `Bug` in the milestone R1 Tech Debt. Reason: the owner decided on 2026-11-28 to check each package once at each milestone completion. `main` had a type error in `renderer-pixi` from #535 that no check of a pull request found (fixed by #663).

5. Write the test guide of the milestone. See "The test guide of a milestone".
6. Create one issue with the type `Review` in the milestone `[WSH] Review`, add it to the project, and assign it to the owner. The issue has these parts:
   - A link to the test guide of the milestone.
   - A link to each specification of the milestone.
   - What was built, how it was built, and the reason.
   - Each important decision that the lead agent made alone.
   - Each change to blueprint text that had the label **Agreed**.
   - The result of the retrospective. See [Retrospective](retrospective.md#retrospective).
   - If the milestone published a build that a person can install, and where it is.
7. Merge the Version Packages pull request with `merge-when-green.mjs`, and check the release `@thrashplay/wishem@<version>` and its files (see [Where a change is permitted](../autonomous-flow.md#where-a-change-is-permitted)). Put the link of the release in the review issue.
8. Continue with the next released milestone (see [When a milestone is ready](../autonomous-flow.md#when-a-milestone-is-ready)). Do not wait for the review.

## The test guide of a milestone

The owner asked for this document on 2026-11-27. It is the test plan of the milestone, the list of its new features, and a demonstration that a person does alone.

- The file is `nodejs/wishem/docs/milestones/<milestone>.md`, for example `a1-construct.md`. `nodejs/wishem/docs/milestones/README.md` lists the guides.
- The guide starts with what a person needs, and the commands that get it, from a new checkout of the repository.
- The guide has one section for each feature that the milestone added and that a person can use or see. Each section gives the steps as exact commands or actions, and after each step the result that the person sees.
- A feature that only a program can use, such as a function of a library, has a section with the shortest program or command that shows it.
- A subagent that did not build the milestone writes the guide, and it does each step on the `main` branch before it writes the step. A step that does not give its result is a fault: record it as an issue of the type `Bug`, and say so in the guide.
- The guide ends with a list of what the milestone did not build, so that the person does not look for it.

## What the owner checks before the label

- **What the owner checks before the label.** The milestone has its issues, each with its scope. Each open question is decided or is in a `Question` issue. During the work, the lead agent can still ask in `Question` issues.
- **The rules are general.** The steps of this file (planning, apply, review, and completion of a milestone) apply to each released milestone. A rule that names the architecture applies only to the architecture.
