# Release of Wishem

Read this file before you merge the Version Packages pull request, and before you make the files of a release.

- A release of Wishem is a release on GitHub, in `twin-digital/opus`, on the condition that each npm package of Wishem is private. Each archive has the notice "All rights reserved". Wishem has no licence. The owner decided on 2026-11-29 ([#851](https://github.com/twin-digital/opus/issues/851)) that the changesets publish makes the release `@thrashplay/wishem@<version>`, and that the `release-assets` script of `@thrashplay/wishem` gives its files (the change `550-release-workflow`). The lead agent makes the files of a release by hand only when the job `release-assets` fails (the release steps of `workbench-archive/README.md`).
- The lead agent can merge the Version Packages pull request of changesets (the branch `changeset-release/main`, now #454). This is a temporary rule of the owner from 2026-11-29. It ends when the owner removes it. The merge makes the changesets publish of each package that the pull request bumps, also of packages outside `nodejs/wishem/`. Before the merge, check that each package that the pull request bumps is private, and list each package outside `nodejs/wishem/` in the report of the milestone. If a package is not private, do not merge, and ask in a discovery issue.
  - Merge it when a milestone is complete (step 4 of [When a milestone is complete](milestone-complete.md#when-a-milestone-is-complete)).
  - Merge it one time when the change `550-release-workflow` is merged, to test the release from CI and to give the first build. Then do the steps of its test guide that check the release `@thrashplay/wishem@<version>` and its files, and record the result on #550.
- Merge it only with the argument `--release` (`merge-when-green.mjs <number> --release`, or `land.mjs <number> --no-issue --release`). Without the argument, the script does not merge and prints the packages of the release. Use the argument only when your task or a mail of the owner permits the release of each of these packages.
- After the merge, `merge-when-green.mjs` and `land.mjs` hold each merge to `main` until the run of `main` for the release merge ends. The scripts do not hold a merge by hand or a Renovate automerge: each can make a new run that cancels a run that waits, and then there is no release. Do not merge by hand in that time. Merge the release pull request when no Renovate pull request with automerge has checks that are near the end. When a run was cancelled, follow [A cancelled run of a release merge](#a-cancelled-run-of-a-release-merge).

## A cancelled run of a release merge

The run of `main` for a release merge makes the release. When that run was cancelled:

1. Read `head_sha` of the run (`gh api repos/twin-digital/opus/actions/runs/<id>`) and the head of `origin/main`.
2. When they are equal, run all jobs of the run again: `gh api --method POST repos/twin-digital/opus/actions/runs/<id>/rerun`. Then wait for the run (`ci-log.mjs --run <id> --wait`) and check the release.
3. When they are not equal, do not run the run again: a run of an older commit publishes and deploys old code. The versions of that release stay unpublished. Make the next release:
   1. Merge a change with a changeset that bumps each package that must have a release.
   2. Wait until the run of `main` updates the Version Packages pull request. Make sure that it lists versions higher than the cancelled ones.
   3. Merge it with `--release`.
   4. Record each unpublished version in the report of the milestone.
