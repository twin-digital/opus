Final review of change 2068-metrics-ui-runs (issue #2068, also #2117), branch 2068-apply, HEAD 940afa2e7, draft PR 2119.
Reviewer: final-review (opus). Date: 2026-12-12.

Summary: Critical 0, Important 3, Minor 4.

Steps
1. review-gate.mjs 2068-metrics-ui-runs --receipt .../940afa2e-ef6800bd1d96.json: last line "GATE pass".
2. check-change.mjs verify --need build,typecheck,lint,test,ui: "RECEIPT valid: 1 parts, 0 packages, kinds scripts, base 7d1f386c, replayed 0" and "NARROWED by --need ..." (expected). No package changed, so no dependent and no test:ui part is necessary (step 8: pass). Branch is 0 commits behind origin/main (7d1f386c3).
3. Read: proposal, design (full), delta spec, tasks, triage, flow-review.txt, the full diff (15 files), issues #2068 and #2117.
4. Own probes (scratch copy of flow-scripts in my scratchpad, removed after):
   - node --test ui-run-metrics.test.mjs ui-sweep.test.mjs at HEAD: 100 pass, 0 fail.
   - I1 fix is real for the cases it covers: with ui-run-metrics.mjs of 1d94bfad2 (before the fix), 6 tests fail (4 fixOf tests, 2 durationMs tests).
   - Mutations of HEAD, each killed by the tests: drop the read of the newest fail bug (l.380); inRange = all rows; drop the (?!\d) guard of closesIssue; never take a closing PR; take the first naming PR in place of the latest.
   - Real REST probe of fixOf: #1858 -> pr 1942 (correct; by the fallback, because PR 1942 has no closing keyword); #1985 -> pr 2048 (correct; "Closes #1985").
   - Real receipts probe (341 receipts): 184 failed UI parts; 32 give spec files after the #2117 fix; 152 give only the part id (15 of them are node --test logs with "test at <file>:<line>:<col>" lines; 137 have no test line).
5. Test guide: the result file has 0 changed steps. I did steps 1, 2, 3 myself (fixture state in my scratchpad): step 1 exit 0, 4 runs, 2 days, tile red bug 2201 since day 2 10:00, rework [2200, 2150, 1 part, 6 min, 30 min, 5 units], the two WISHEM_NO_GITHUB error lines; step 2 usage line, exit 2; step 3 (real state and GitHub) exit 0, one error row, tile unknown, errors []. All as the guide says.
6. Architecture: the change adds no package, no process, and no relationship of Wishem (a flow script only). render.mjs --check: "render: each file is current".
7. Items: the delta spec only ADDs a new capability (main has no wishem/flow/ui-run-metrics); the #2117 fix makes ui-sweep meet the existing main requirement "The cells of a log row", so no MODIFIED requirement is necessary. Open Bug issues of the same files: only #2117 (named in proposal and design). Changesets: see M1.
Margins: the CLI test starts 2 processes in sequence, each with a 30 s kill timer, test timeout 90 s (2 x 30 < 90), t.after kills each child, the test folder goes in .superpowers and t.after removes it. Expected time < 2 s. OK. No start-signal test and no restore test in this change.

Findings

I1 Important - nodejs/wishem/docs/flow-scripts/ui-run-metrics.mjs:76-90 (fixOf), design D3, delta spec "The fix cost of each bug"
Claim: the fallback "latest merged pull request that names the bug" still takes the plan pull request as the fix while the plan is merged and the fix is not, so the tile says "fix-merged", the red window ends at the plan merge, and the rework is cut, during exactly the time when the tile matters.
Evidence: the fix PRs of this flow often have no closing keyword: PR 1942 (the fix of #1858) links the issue in the table of its body, with no "Closes". From 2026-12-10T01:56:51Z (plan PR 1902 merged) to 21:48:38Z (fix PR 1942 merged), the only merged cross-reference of #1858 was 1902, so fixOf gives pr 1902; mainTile then gives "fix-merged" (l.274) and redWindows ends the window at 01:56 (l.129). The same holds for a later PR that only mentions a closed bug (the latest mention wins). The flow-review proposed "the latest merged cross-reference at or before closed_at"; the fix left out that limit.
Correction: in fixOf, use the fallback only for a bug with state "closed" (and state_reason not "not_planned"), and only the pull requests merged at or before closed_at. An open bug with no closing pull request has no fix.
  Code: replace l.88 with
    if (issue.state === 'closed' && issue.state_reason !== 'not_planned' && Date.parse(mergedAt) <= Date.parse(issue.closed_at) && later(naming, mergedAt)) naming = entry
  Spec text: "With no such pull request, a bug closed as completed SHALL have the latest merged pull request that refers to the bug and merged at or before the close. An open bug with no such pull request SHALL have no fix."
  D3: the same sentence in place of "When no pull request closes the bug with a keyword, the fix is the one with the latest merged_at."
  Tests: an open bug with a merged plan PR and no closing PR gives pr null and the tile "red"; a closed bug with a PR that mentions it after closed_at keeps the earlier PR.

I2 Important - ui-run-metrics.mjs:130 (redWindows) and :171 (partsOf); design Failure Modes row "A part log is missing" (design.md:201)
Claim: the window specs and the part specs both fall back to the part id ("ui", "ui:g5of20"), so a sweep failure that gives no spec file matches each failed UI part of each other change that also gives no spec file, and the rework counts unrelated work.
Evidence: testsOfPart gives the part id when it finds no failed test (ui-sweep.mjs:231), and ui-sweep writes it to failing_specs. Probe: redWindows of a fail row with failing_specs "ui" plus a part {change 1850, specs ["ui"]} gives one rework entry (bug 2200, change 1850, 1 part). In the real receipts, 152 of 184 failed UI parts give only the part id. The design row says the part id "matches no window spec", which is false when the sweep row holds the same id.
Correction: in ui-run-metrics.mjs, keep only the values that are file paths. Add
    const isSpecFile = (spec) => /\.[cm]?[jt]sx?$/.test(spec)
  and use .filter(isSpecFile) in redWindows (l.130) and in partsOf (l.171). Add a test: a fail row "ui" and a part with specs ["ui"] give no rework. Change the design row to: "testsOfPart gives the part id; the collector keeps only spec file paths, so the part id matches no window".

I3 Important - nodejs/wishem/docs/flow-scripts/ui-sweep.mjs:225-240 (testsOfPart); issue #2117 "Done when"
Claim: the PR closes #2117, but the sweep log still holds the part id for each failed node --test package (workbench-archive, bench, three-renderers, renderer-godot, product-build), so the done-when "The sweep log holds the failing spec names" is not met.
Evidence: a node --test spec reporter log has "<pkg>:test:ui: test at tests/project.guide.test.ts:442:11" lines (receipts/logs/087157ed-15fb76fc1d9f/@thrashplay_wishem__ui.log:139); failedTests does not read them. 15 of the 184 real failed UI parts are such logs and give the part id after the fix.
Correction: in testsOfPart, after the prefix strip, also read the lines /^test at (\S+?):\d+:\d+$/ and give { file: <path>, title: '' } for each; add a ui-sweep test with the prefixed line "@thrashplay/wishem:test:ui: test at tests/project.guide.test.ts:442:11" that gives "tests/project.guide.test.ts". If the lead keeps the scope, the PR body must say "Refs #2117" (not "Closes"), and a new Bug for node --test logs goes to R1 Tech Debt (#11).

M1 Minor - .changeset/ (no file for the #2117 fix)
Claim: the fix of testsOfPart in ui-sweep.mjs (#2117) is a distinct change with no changeset of its own; 2068-03-rework.md names only the windows and the rework.
Correction: add .changeset/2068-06-sweep-specs.md with "---\n---\n\nWrite the failing spec files, not the part id, in the UI sweep log for a part log with turbo prefixes (#2117).\n"

M2 Minor - nodejs/wishem/docs/flow/scripts.md:166
Claim: the list of the errors lines is not complete; the code also writes "sweep: ...", "events: ...", "receipts: ...", "receipt: not a JSON object", "receipt part <worktree>: durationMs is not a number", and "token-log: no rows array".
Correction: "- **The `errors` lines.** `github #<n>: <first line>`, `token-log: <first line>` (also `token-log: no rows array`), `receipt <file>: <first line>`, `receipt: not a JSON object`, `receipt part <worktree>: durationMs is not a number`, `receipts: <first line>`, `sweep: <first line>`, and `events: <first line>`. The other series are still made: a bug with no GitHub data has no fix, and the units are 0."

M3 Minor - ui-run-metrics.mjs:65-69 (closesIssue)
Claim: the closing pattern accepts "Closes other/repo#N" for an issue of another repository, and does not accept the URL form "Closes https://github.com/twin-digital/opus/issues/N", which GitHub accepts.
Correction: replace (?:[\w.-]+/[\w.-]+)?# with (?:(?:twin-digital/opus)?#|https://github\.com/twin-digital/opus/issues/) and add one test for each form.

M4 Minor - openspec/changes/2068-metrics-ui-runs/ (no ledger.md); nodejs/wishem/docs/flow/lead-card.md:59
Claim: the change folder has no ledger.md, and the lead card says to commit it after each task and before each push; the brief asks the review to read it.
Correction: the finisher commits openspec/changes/2068-metrics-ui-runs/ledger.md with the rulings before the archive.

Out of scope (reported, not fixed)
- A sweep fail at a new SHA files a new bug (the title has the short SHA), so one red main can have several bugs; the tile takes the bug of the newest row. Not a fault of this change.
- 137 of 184 failed UI parts have no test line at all (for example a Playwright group that ends with "ERROR run failed" in 21 lines); no spec name can come from them.

What the finisher must do
1. Fix I1, I2, I3 (or for I3 use "Refs #2117" and file the follow-up Bug), with tests that fail on the current code; then a new receipt and gate.
2. Commit ledger.md in the change folder (M4); add the changeset of M1 if the lead takes it.
3. Archive the change (openspec archive 2068-metrics-ui-runs), so openspec/specs/wishem/flow/ui-run-metrics/spec.md is made.
4. PR body (writing-pull-requests skill) with "Closes #2068" and "Closes #2117" (only "Refs #2117" if I3 stays open), and the note that #2114 holds the page wiring.
