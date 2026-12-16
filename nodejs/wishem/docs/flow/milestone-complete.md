# When a milestone is complete

Read this file after the last change of a milestone is merged, and before you write the test guide of a milestone.

The milestone is not complete until each issue of the type `Bug` of the milestone is fixed.

1. If the milestone has more than three changes, review the full result of the milestone with a subagent that did not write it. Correct each fault that the review finds.
2. Run a full type check of all Wishem packages, after a build. Run each command from the root of the worktree. Split a command into parts when it takes more than 140 seconds:

   ```bash
   node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter './nodejs/wishem/*'
   node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck --filter './nodejs/wishem/*'
   ```

   A failure is an issue of the type `Bug` in the milestone R1 Tech Debt. Reason: the owner decided on 2026-11-28 to check each package once at each milestone completion. `main` had a type error in `renderer-pixi` from #535 that no check of a pull request found (fixed by #663).

3. Write the test guide of the milestone. See "The test guide of a milestone".
4. Merge the Version Packages pull request with `merge-when-green.mjs <number> --release`, and check the release `@thrashplay/wishem@<version>` and its files (see [Where a change is permitted](../autonomous-flow.md#where-a-change-is-permitted)). Do this before you create the review issue.
   - When no changeset of the milestone bumps `@thrashplay/wishem`, the milestone has no release. Do not merge a Version Packages pull request for it. Go to step 5, and write in the section "Build that a person can install": "No build: the milestone changed no package of Wishem."
   - The release fails when `merge-when-green.mjs` ends with `merged=false`, or when the release `@thrashplay/wishem@<version>` or one of its files is not on GitHub 60 minutes after the merge. Then do not create the review issue. Send one mail: `mail.mjs send --from lead --to concierge --kind notice --ref "#<pull request>" "<text>"` with the pull request, the release, and the failure. Add a row to the lead sheet: `sheet.mjs add "M<n> review: waits for the release"`.
   - Go on to step 6. Steps 5 and 7 of this milestone wait.
   - At each resume, and after each merge that fixes the release, check the release again. When it is good, do step 5 and drop the row of the lead sheet.
   - Reason: the owner decided on 2026-12-10 ([#1937](https://github.com/twin-digital/opus/issues/1937)) that the review issue links to the release.
5. Create one issue with the type `Review` in the milestone `[WSH] Review`, add it to the project, and assign it to the owner. Then send a notice (see [A notice to the phone of the owner](discovery-and-notices.md#a-notice-to-the-phone-of-the-owner)). The issue has these parts:
   - A link to the test guide of the milestone.
   - A link to each specification of the milestone.
   - What was built, how it was built, and the reason.
   - Each important decision that the lead agent made alone.
   - Each change to blueprint text that had the label **Agreed**.
   - A link to each retrospective comment on Process notes (#521) from the period of the milestone. Do no separate retrospective for the milestone. See [Retrospective](retrospective.md#when-to-do-a-retrospective).
   - Each library package that the milestone changed and that has an open break-test issue (see [Break-tests](break-tests.md#the-issues)).
   - A section "Build that a person can install" with the link of the release and the install command (see [Install](../designer-guide.md#install)), or the "No build" line of step 4. Create the issue only when this section is complete.
6. Continue with the next released milestone (see [When a milestone is ready](../autonomous-flow.md#when-a-milestone-is-ready)). Do not wait for the review.
7. When the owner closes the review issue, the milestone closes. The hourly run of `board-sync.mjs` closes each open milestone that has no open issue and whose review issue "Review: the milestone <name>" is closed. It closes the old marker issue of the milestone first, if that issue is open. The lead agent sends the notice to the concierge (see the due item `board-sync`).

## The test guide of a milestone

The owner asked for this document on 2026-11-27. It is the test plan of the milestone, the list of its new features, and a demonstration that a person does alone.

- The file is `nodejs/wishem/docs/milestones/<milestone>.md`, for example `a1-construct.md`. `nodejs/wishem/docs/milestones/README.md` lists the guides.
- The guide starts with what a person needs, and the commands that get it, from a new checkout of the repository.
- The guide has one section for each feature that the milestone added and that a person can use or see. Each section gives the steps as exact commands or actions, and after each step the result that the person sees.
- A feature that only a program can use, such as a function of a library, has a section with the shortest program or command that shows it.
- A subagent that did not build the milestone writes the guide, and it does each step on the `main` branch before it writes the step. A step that does not give its result is a fault: record it as an issue of the type `Bug`, and say so in the guide.
- The guide ends with a list of what the milestone did not build, so that the person does not look for it.

## What the owner checks before the release

- The milestone has its issues, each with its scope. Each open question is decided or is in a `Question` issue. During the work, the lead agent can still ask in `Question` issues.
