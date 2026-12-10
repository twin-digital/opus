# Tasks

Run each heavy command as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` from the root of the worktree (exit 75: try again, at most 40 times; exit 124: stop and report `lslocks`). Report each finding outside the task, and do not correct it. A narrow or full `test:ui` run needs the one UI test run of the lead agent (design.md "Rules of the tests").

## Task 1: The script ui-times.mjs

Read: design.md "Context", D1, "Rules of the tests", "The test guide", "Examples", "Failure Modes"

Files: `nodejs/wishem/docs/flow-scripts/ui-times.mjs` (new), `nodejs/wishem/docs/flow-scripts/ui-times.test.mjs` (new), `nodejs/wishem/docs/flow/scripts.md`, `.changeset/1955-ui-times-flow.md` (new, empty)

- [ ] 1.1 Write `ui-times.test.mjs` with fake receipts and logs under `.superpowers/` (a Playwright log with ANSI codes and the turbo prefix, a `node --test` log with nested subtests, a receipt part whose log is gone, two style-guide shards and one other shard of `workbench-app`). Cover: the three blocks, `--top`, `--since`, `--receipt`, the leaf rule, the part keys `ui:style-guide` and `ui:other`, the overhead, the skipped log, the empty case, and exit code 2 for an unknown option and for an option with no value. Run it and record the failing run.
- [ ] 1.2 Write `ui-times.mjs` as D1 says. Run `node --test nodejs/wishem/docs/flow-scripts/ui-times.test.mjs` through `heavy.mjs` until it passes.
- [ ] 1.3 Run `node nodejs/wishem/docs/flow-scripts/ui-times.mjs --top 15` on the real receipts. Save the output to `.superpowers/ui-times-before.txt` and put its path in the report.
- [ ] 1.4 Add the script to "The scripts" of `docs/flow/scripts.md` (usage, the blocks, the leaf rule). Add the empty changeset `.changeset/1955-ui-times-flow.md` for the flow scripts and docs of the change (`pnpm exec changeset --empty`, then rename the file). Run Prettier on the changed files.

## Task 2: One style-guide build for each tree

Read: design.md "Context", D2, "Interfaces", "Failure Modes", "Rules of the tests", "The test guide", "Package Impact"

Files: `nodejs/wishem/workbench-app/src/test/style-guide-build.ts` (new), `nodejs/wishem/workbench-app/src/test/style-guide-build.test.ts` (new), `nodejs/wishem/workbench-app/scripts/browser-server.ts`, `nodejs/wishem/workbench-app/README.md` (the section of `browser-server.ts`), `.changeset/1955-style-guide-build-reuse.md`

- [ ] 2.1 Write `style-guide-build.test.ts` with a fake io: a clean tree with no key file builds and writes the key; a second call with the same key makes no build and logs the `reused` line; a different key builds again; a dirty worktree always builds and writes no key; a failed git gives no key; a failed build gives `failed`, writes no key, and leaves no old key. Run it and record the failing run.
- [ ] 2.2 Write `style-guide-build.ts` as the Interfaces of the design say. Make `browser-server.ts` use it with the real io (git, the key file in `dist-style-guide/`, `pnpm exec vite build --mode style-guide`). Run the test until it passes.
- [ ] 2.3 Update the README section of the browser server: step 1 says when the build is reused. Add the patch changeset `.changeset/1955-style-guide-build-reuse.md` for `@thrashplay/wishem-workbench-app`.
- [ ] 2.4 Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with a turbo filter. With the one UI test run, run step 3 of "The test guide" two times in a clean worktree (commit first) and record the `reused` line.

## Task 3: Fewer style-guide shards

Read: design.md "Context", D3, "Order with #1954", D1

Files: `nodejs/wishem/docs/flow-scripts/check-change.mjs` (the table `UI_SPLITS`), `nodejs/wishem/docs/flow-scripts/check-change.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` (item "Long `test:ui`")

- [ ] 3.1 Check that #1954 is on `main` and that `main` is merged into the branch. If not, stop and report to the sublead.
- [ ] 3.2 Change the tests of `check-change.test.mjs` that name the parts of `workbench-app` to 3 style-guide shards (11 parts: `g1of11` to `g11of11`). Run them and record the failing run.
- [ ] 3.3 Set the style-guide shards of `UI_SPLITS` to 3. Run `node --test nodejs/wishem/docs/flow-scripts/check-change.test.mjs` through `heavy.mjs` until it passes.
- [ ] 3.4 With the one UI test run, run `check-change.mjs run --ui --packages @thrashplay/wishem-workbench-app` (run it again after exit code 3). Run `ui-times.mjs --receipt <key>`. When a style-guide shard is longer than 90 s, set the count to 4, update the tests, and run again. Put the shard times in the report.
- [ ] 3.5 Update item "Long `test:ui`" of `docs/flow/scripts.md` with the count. Run Prettier on the changed files.

## Task 4: Faster Playwright specs

Read: design.md "Context", D4, "Rules of the tests", "Package Impact"

Files: `nodejs/wishem/workbench-app/tests/link-retry.spec.ts`, `nodejs/wishem/workbench-app/tests/tasks.motion.guide.spec.ts`, `.changeset/1955-faster-ui-specs.md`

- [ ] 4.1 With the one UI test run, run `link-retry.spec.ts` and `tasks.motion.guide.spec.ts` (narrow runs) and record the time of each test.
- [ ] 4.2 Change `link-retry.spec.ts` as D4 says. Show the failing run with a route that never connects the second socket, then put the route back. Run it 5 times (3 plain, 2 under load) and record the times.
- [ ] 4.3 Change `tasks.motion.guide.spec.ts` as D4 says. Show the failing run with one condition changed so that it is false, then put it back. Run it 5 times (3 plain, 2 under load) and record the times.
- [ ] 4.4 Add the patch changeset `.changeset/1955-faster-ui-specs.md` for `@thrashplay/wishem-workbench-app`. Run typecheck and lint of the package.

## Task 5: Split the slow node --test tests

Read: design.md "Context", D5, "Rules of the tests", "Package Impact"

Files: `nodejs/wishem/three-renderers/tests/three-renderers.guide.ui.test.ts`, `nodejs/wishem/three-renderers/tests/three-renderers.lifecycle.guide.ui.test.ts`, `nodejs/wishem/workbench-archive/tests/godot.ui.test.ts`, `nodejs/wishem/workbench-archive/tests/install.guide.test.ts`, `nodejs/wishem/workbench-archive/tests/scripts.guide.test.ts`, `nodejs/wishem/workbench-archive/tests/release-assets.guide.test.ts`, `.changeset/1955-split-slow-tests.md`

- [ ] 5.1 Split each test of the table of design.md "Context" in these files into subtests, as D5 says. Keep each assertion and each hold point. Check with `git diff --word-diff` that no `assert` line is removed.
- [ ] 5.2 Show the failing run: change one assertion of one step of `three-renderers.guide.ui.test.ts` so that it is false, run the full `test:ui` of the package through `check-change.mjs run --ui --packages @thrashplay/wishem-three-renderers` (with the one UI test run), and record the line of the failed subtest. Put the assertion back.
- [ ] 5.3 With the one UI test run, run `check-change.mjs run --ui --packages @thrashplay/wishem-three-renderers,@thrashplay/wishem`. Run `ui-times.mjs --receipt <key>`. Put in the report each subtest of 10 s or more, with its time and its operation.
- [ ] 5.4 Add the patch changeset `.changeset/1955-split-slow-tests.md` for `@thrashplay/wishem-three-renderers` and `@thrashplay/wishem`. Run typecheck and lint of the two packages.

## Task 6: The numbers before and after

Read: design.md D6, D1, "Order with #1954", D5

Files: none (a comment on #1955)

- [ ] 6.1 Commit each change, so that the worktree is clean.
- [ ] 6.2 With the one UI test run, check out the merge base of the branch with `main` (detached), and run the full local UI run of D6. Run it again after exit code 3. Record the key of the receipt.
- [ ] 6.3 Check out the head of the branch, and run the same command. Record the key of the receipt.
- [ ] 6.4 Run `ui-times.mjs --receipt <key>` for each key. Post the comment of D6 on #1955 with `GH_ORG=twin-digital gh api repos/twin-digital/opus/issues/1955/comments -F body=@<file>` (the file in `.superpowers/`). Put the URL of the comment in the report.
