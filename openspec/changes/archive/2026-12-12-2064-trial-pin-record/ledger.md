# Ledger

## Final review

Final review: change 2064-trial-pin-record, issue #2064, draft PR #2099, branch 2064-apply, HEAD 2a4b79867.
Reviewer: final-review (opus). Date: 2026-12-12.

Result: 0 Critical, 0 Important, 2 Minor. Ready for the finisher.

1. Gate and receipt

- review-gate.mjs 2064-trial-pin-record --receipt .../2a4b7986-92a8d47c5faa.json: last line "GATE pass" (guide: 6 steps, 0 changed).
- check-change.mjs verify --need build,typecheck,lint,test,ui: "RECEIPT valid: 12 parts, 3 packages, kinds build,lint,test,typecheck, base f6b03102, replayed 3", then "NARROWED by --need build,typecheck,lint,test,ui" (expected).
- Receipt packages: art-judge, trial-game, docs-check. The only workspace package that depends on art-judge or trial-game is docs-check, so each dependent is in the receipt. No package of the three has test:ui, so no UI part is due. The test groups of the receipt hold each of the 25 test files of art-judge.
- Own run (heavy.mjs, the 3 test groups of the receipt): g1 9 files/102 tests pass (100 s); g2 8 files/75 tests pass (88 s); g3 8 files/64 tests pass (7 s). cli.pin.test.ts: 5 tests in 4.4 s; pin.test.ts: 6 tests in 0.5 s.
- render.mjs --check: "render: each file is current". openspec validate: valid. git merge-tree with origin/main (ae7aeaf21): clean.

2. Diff against the plan, specs, and design

- pin.ts agrees with D1 (git rev-parse, execFile, 10 s limit, SIGKILL; run goes only to checkPin; import from the trial-pin subpath). trial-game dist has trial-pin.js, so the built bin resolves it.
- cli.ts agrees with D2 and D4: --pin parsed, readPin before readManifest, PinError gives the faults plus the last line and exit 1; the pin line is between the summary and "wrote".
- result.ts agrees with D3: pin after input, default null, copy of the four fields.
- READMEs (art-judge, trial-game), architecture row art-judge, CLAUDE.md bullet, package view (new arrow art-judge -> trial-game, SVGs regenerated): all show the new import. No new process type, no container change (art-judge and trial-pin are dev tools outside the container view; checkPin already ran git).
- Delta specs are ADDED only. No requirement name clashes with main. The main requirement "The result file and the judge version" lists no exhaustive key set, so no MODIFIED copy is needed.
- Changesets: art-judge minor (the pin record), trial-game patch (the run report template), docs-check patch (dependent). One changeset per distinct change; agrees with changesets.md.
- Open Bug issues (app:wishem): none touch art-judge, trial-game, or the pin (only #1058, unrelated).

3. Own probes (fixture repo, fresh copy, built bin)

- judge --samples 3 --no-pairwise with fake-claude, --pin ../../pin relative, cwd a subfolder of the repository: exit 0, pin line, result.json keys judgeVersion,input,pin,...; pin fields right.
- --pin "" : exit 1, "trial-pin: <cwd>/trial-pin.json does not exist", no out folder.
- --pin with no value: exit 2, usage (parseArgs).
- compare ... --pin x: --pin ignored, as D design says.
- Test guide step 5 (reading step, not run by the implementer): the section "The run report" has the four pin fields, the tag rule, the exact command, and the copy rule. Pass.
- Margin rule (cli.pin.test.ts): wait 24 s < test timeout 30 s; expected run ~1 s (measured), >= 3x; detached group killed in afterEach and on the wait limit; fixtures and folders removed in afterEach. pin.test.ts: 30 s per test, git limit 10 s. No signal test and no restore step in the change.

4. Findings

F-M1 Minor. nodejs/wishem/art-judge/src/pin.test.ts:35 (pin.ts:64-67).
Claim: no test passes the option run to readPin, so a mutation that drops the run pass-through survives.
Evidence: each call in pin.test.ts is readPin(folder, { cwd }) with no run; cli.pin.test.ts uses the default runner.
Correction text: add to pin.test.ts the test "passes run to checkPin": make a runner that records each call and calls the default runner of trial-pin; readPin(folder, { cwd: repo, run }); expect the result commit to be pin.commit and the record to have at least one call.
Logged: minor-log F-M1.

F-M2 Minor. nodejs/wishem/art-judge/src/cli.pin.test.ts:105.
Claim: the spec gives --pin to measure and judge, but only measure is tested with a pin that agrees.
Evidence: the tests with exit 0 use args('measure') only; judge appears only in the refused case. My manual probe of judge with a pin passed.
Correction text: add the test "records the pin for judge": run args('judge') plus '--samples', '3', '--no-pairwise' with env WISHEM_ART_JUDGE_CLAUDE=<PKG>/fake/fake-claude.mjs; expect exit 0, the line "pin gate-check <commit> <sha256>", and json.pin equal to the four fields.
Logged: minor-log F-M2.

Known, deferred by triage (not counted again): T2-M1 (cli.pin.test.ts:164, vacuous assertion in the outside-repository test).

5. Notes on the brief and the process (no finding)

- The brief names reports/2064/flow-review.txt and ledger.md. Neither exists: /workspace/.agent/wishem/reports/2064/ has plan*.txt and gate.json only, and openspec/changes/2064-trial-pin-record/ has no ledger.md. The minor pool holds 6 plan-review Minors (M-1..M-6, PR 2074) and T2-M1. M-1 (65-hex sha), M-2, M-3, M-5, M-6 are addressed in the code and docs.
- The PR #2099 body is stale ("Task 1 is done. Tasks 2 and 3 follow.").

6. Outside scope (not corrected)

- --pin "" prints "the pin does not agree" (empty name, two spaces). Cosmetic.
- anchors and health do not take --pin (design non-goal).

7. What the finisher must do

- Archive the change: pnpm exec openspec archive 2064-trial-pin-record (sync the two ADDED delta specs into openspec/specs/wishem/asset-trial/art-judge and trial-pin).
- Rewrite the body of PR #2099 with the writing-pull-requests skill: the full scope (pin module, --pin, key pin, run report template, docs), and the line "Closes #2064". Use gh api PATCH, not gh pr edit.
- Mark the PR ready after the archive commit, and run the receipt again for the new HEAD if the gate needs it.
