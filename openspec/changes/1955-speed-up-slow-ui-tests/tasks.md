# Tasks

Run each heavy command as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` from the root of the worktree (exit 75: try again, at most 40 times; exit 124: stop and report `lslocks`). Report each finding outside the task, and do not correct it. A narrow or full `test:ui` run needs the one UI test run of the lead agent (design.md "Rules of the tests").

## Task 1: The script ui-times.mjs

Read: design.md "Context", D1, "Rules of the tests", "The test guide", "Examples", "Failure Modes"

Files: `nodejs/wishem/docs/flow-scripts/ui-times.mjs` (new), `nodejs/wishem/docs/flow-scripts/ui-times.test.mjs` (new), `nodejs/wishem/docs/flow/scripts.md`, `.changeset/1955-ui-times-flow.md` (new, empty)

- [x] 1.1 Write `ui-times.test.mjs` with fake receipts and logs under `.superpowers/` (a Playwright log with ANSI codes and the turbo prefix, a `node --test` log with nested subtests, a receipt part whose log is gone, two style-guide shards and one other shard of `workbench-app`). Cover: the three blocks, `--top`, `--since`, `--receipt`, the top-level rule, the part keys `ui:style-guide` and `ui:other`, the overhead, the skipped log, the empty case, and exit code 2 for an unknown option and for an option with no value. Run it and record the failing run.
- [x] 1.2 Write `ui-times.mjs` as D1 says. Run `node --test nodejs/wishem/docs/flow-scripts/ui-times.test.mjs` through `heavy.mjs` until it passes.
- [x] 1.3 Run `node nodejs/wishem/docs/flow-scripts/ui-times.mjs --top 15` on the real receipts. Save the output to `.superpowers/ui-times-before.txt` and put its path in the report. Record the start time of the tasks server from the logs of the g19 shard, and the time of one `the writer: <n> ms` line, and fill the numbers in design.md (Non-Goals and D5).
- [x] 1.4 Add the script to "The scripts" of `docs/flow/scripts.md` (usage, the blocks, the top-level rule). Add the empty changeset `.changeset/1955-ui-times-flow.md` for the flow scripts and docs of the change (`pnpm exec changeset --empty`, then rename the file). Run Prettier on the changed files.

## Task 2: One style-guide build for each tree

Read: design.md "Context", D2, "Interfaces", "Failure Modes", "Rules of the tests", "The test guide", "Package Impact"

Files: `nodejs/wishem/workbench-app/src/test/style-guide-build.ts` (new), `nodejs/wishem/workbench-app/src/test/style-guide-build.test.ts` (new), `nodejs/wishem/workbench-app/scripts/browser-server.ts`, `nodejs/wishem/workbench-app/README.md` (the section of `browser-server.ts`), `.changeset/1955-style-guide-build-reuse.md`

- [x] 2.1 Write `style-guide-build.test.ts` with a fake io: a clean tree with no key file builds and writes the key; a second call with the same key makes no build and logs the `reused` line; a different key builds again; a dirty worktree always builds and writes no key; a failed git gives no key; a failed build gives `failed`, writes no key, and leaves no old key; the fake io sees the exact args `['status', '--porcelain']` and `['rev-parse', 'HEAD^{tree}']`. Run it and record the failing run.
- [x] 2.2 Write `style-guide-build.ts` as the Interfaces of the design say. Make `browser-server.ts` use it with the real io (git, the key file in `dist-style-guide/`, `pnpm exec vite build --mode style-guide`). Run the test until it passes.
- [x] 2.3 Update the README section of the browser server: step 1 says when the build is reused. Add the patch changeset `.changeset/1955-style-guide-build-reuse.md` for `@thrashplay/wishem-workbench-app`.
- [x] 2.4 Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with a turbo filter. With the one UI test run, run step 3 of "The test guide" two times in a clean worktree (commit first) and record the `reused` line.

## Task 3: Fewer style-guide shards

Read: design.md "Context", D3, "Order with #1954", D1

Files: `nodejs/wishem/docs/flow-scripts/check-change.mjs` (the table `UI_SPLITS`), `nodejs/wishem/docs/flow-scripts/check-change.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` (item "Long `test:ui`")

- [x] 3.1 Check that #1954 is on `main` and that `main` is merged into the branch. If not, stop and report to the sublead.
- [x] 3.2 Change the tests of `check-change.test.mjs` that name the parts of `workbench-app` to 3 style-guide shards (11 parts: `g1of11` to `g11of11`); 3.4 set the count to 4 (12 parts). Run them and record the failing run.
- [x] 3.3 Set the style-guide shards of `UI_SPLITS` to 3. Run `node --test nodejs/wishem/docs/flow-scripts/check-change.test.mjs` through `heavy.mjs` until it passes.
- [x] 3.4 With the one UI test run, run `check-change.mjs run --ui --packages @thrashplay/wishem-workbench-app` (run it again after exit code 3). Run `ui-times.mjs --receipt <key>`. When a style-guide shard is longer than 90 s, set the count to 4, update the tests, and run again. Put the shard times in the report.
- [x] 3.5 Update item "Long `test:ui`" of `docs/flow/scripts.md` with the count. Run Prettier on the changed files.

## Task 4: Faster Playwright specs

Read: design.md "Context", D4, "Rules of the tests", "Package Impact"

Files: `nodejs/wishem/workbench-app/tests/link-retry.spec.ts`, `nodejs/wishem/workbench-app/tests/tasks.motion.guide.spec.ts`, `.changeset/1955-faster-ui-specs.md`

- [x] 4.1 With the one UI test run, run `link-retry.spec.ts` and `tasks.motion.guide.spec.ts` (narrow runs) and record the time of each test.
- [x] 4.2 Change `link-retry.spec.ts` as D4 says. Show the failing run with a route that connects no socket (no `route.connectToServer()` call; expected: the poll fails at `RETRY_MS`), then put the route back. Run it 5 times (3 plain, 2 under load) and record the times.
- [x] 4.3 Change `tasks.motion.guide.spec.ts` as D4 says. Show the failing run with the condition `'moving'` always true (the read ends at the first frame; expected: step 2 fails on `run.ticks > 0`), then put it back. Run it 5 times (3 plain, 2 under load) and record the times.
- [x] 4.4 Add the patch changeset `.changeset/1955-faster-ui-specs.md` for `@thrashplay/wishem-workbench-app`. Run typecheck and lint of the package.

## Task 5: One archive write for each run

Read: design.md "Context", D5, "Slow tests with no lever", "Rules of the tests", "Package Impact"

Files: `nodejs/wishem/workbench-archive/tests/global-setup.ts` (new), `nodejs/wishem/workbench-archive/tests/support.ts`, `nodejs/wishem/workbench-archive/package.json` (the `test:ui` script), `.changeset/1955-one-archive-write.md` (new)

- [x] 5.1 Show the failing run first: a test of the setup module, or the count of writer runs in the log of the part (6 or more before the change). Record the line.
- [x] 5.2 Write the setup module and change `installWorkbench` as D5 says. Run the test until it passes.
- [x] 5.3 With the one UI test run, run `check-change.mjs run --ui --packages @thrashplay/wishem`, then `ui-times.mjs --receipt <key>`. Record the part time before and after, and the count of writer runs.
  - Run in the full head run (receipt `112b619b-9da567690f05`): the part `wishem` `ui` took 90.1 s before and 49.8 s after; the writer runs are 6 before and 2 after.
- [x] 5.4 Add the patch changeset `.changeset/1955-one-archive-write.md` for `@thrashplay/wishem` only. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm turbo run build lint --filter @thrashplay/wishem`. An error of Bug #1761 is reported, not corrected.

## Task 6: The numbers before and after

Read: design.md D6, D1, "Order with #1954", D5, D4

Files: none (a comment on #1955)

- [x] 6.1 Commit each change, so that the worktree is clean.
- [x] 6.2 With the one UI test run, check out the merge base of the branch with `main` (detached), and run the full local UI run of D6. Run it again after exit code 3. Record the key of the receipt.
- [x] 6.3 Check out the head of the branch, and run the same command. Record the key of the receipt.
- [x] 6.4 Run `ui-times.mjs --receipt <key>` for each key. Post the comment of D6 on #1955 with `GH_ORG=twin-digital gh api repos/twin-digital/opus/issues/1955/comments -F body=@<file>` (the file in `.superpowers/`). Put the URL of the comment in the report.
