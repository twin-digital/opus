# Ledger of the final review

I-1 is fixed in the test guide (step 4 and step 6 of `design.md`). Follow-ups F-M1 to F-M7 are in the Minor log only.

```text
Final review of #2067 (change 2067-ui-gate-changed-specs, PR #2082 draft, branch 2067-apply, HEAD 7d51fd445)
Reviewer: final-review (opus). Own worktree: /workspace/opus/.claude/worktrees/final-2067 (detached at 7d51fd445, removed at the end).

Counts: Critical 0, Important 1, Minor 7 (new, logged F-M1..F-M7). Earlier Minor findings (plan P-M1..7, task T1/T3, flow-review M-1..M-8) stay logged; M-8 is raised to Important here (I-1).

STEPS
1. review-gate.mjs 2067-ui-gate-changed-specs --receipt 7d51fd44-164ea7bade7c.json: GATE pass (PASS guide: 6 steps, 5 changed).
   Note: the brief names the change "2067-ui-select"; that folder does not exist (GATE fail: 1 check). The exact folder is 2067-ui-gate-changed-specs.
2. verify --need build,typecheck,lint,test,ui: "RECEIPT valid: 1 parts, 0 packages, kinds scripts, base 54e4779f, replayed 0" + "NARROWED by --need ...". No --packages/--base narrowing.
3. Read: diff origin/main...HEAD (27 files), proposal, design (full), both delta specs, tasks, triage, issue #2067, flow-review.
4. Probes and break checks: see below.
5. Test guide: result file .superpowers/guide-run.txt (commit 82de7643, an ancestor with only docs after it): steps 1,3,4,5,6 changed, 2 pass.
   The brief says to run no UI test. Steps 2-5 run UI tests (step 3 needs the receipt of step 2, which is gone with the removed $G), so I did not run them.
   I checked step 1 as a selection probe (workbench-app/src/App.test.tsx selects none for each package) and read the gate runner outputs .superpowers/tg1.txt and tg2.txt (they hold the expected CHECK ui lines and CHECK passed).
   I checked the text of step 4 against origin/main: see I-1.
6. Architecture: render.mjs --check: "render: each file is current". The change adds no package and no product container; flow scripts are not in the architecture document (as for all earlier flow scripts). No finding.
7. Items:
   - Architecture document and READMEs: no package, process of the product, or import changes. No finding.
   - Delta specs: both have ADDED requirements only (wishem/flow/ui-gate, wishem/flow/ui-sweep); neither exists on main. No main requirement (gate-scope, guide-run, bash-hook) is contradicted. openspec validate: valid.
   - Open Bug issues of app:wishem (11): none touches flow-scripts or the UI gate. The design names #1756 and #2076 (Task) correctly as Tasks.
   - Changesets: 5 empty changesets (00 plan, 01 ui-select, 02 gate, 03 sweep, 04 docs), one for each distinct change, no package. Rule met. (Text mismatch: F-M7.)
8. Receipt scope: the change touches no package, so no dependent and no test:ui is needed; the scripts part covers the flow-script tests.

PROBES (own worktree)
- selectUi on the real repo: refs fixture -> refs.guide spec; a tests/ support file no spec imports -> all; pixi-page/src -> all; renderer-pixi/src -> 3 pixi-page specs; three-renderers/tests -> all; unit test -> none; vite.config.ts -> all.
- No map source lies in a package-level UI package (bench, three-renderers, workbench-archive, renderer-godot, product-build), so a map hit never hides the own 'all' of such a package.
- Probe with the test world: a mapped source outside the scope (nodejs/wishem/update/src/x.ts) adds workbench-app as uiExtra with 6 specs AND its unit test part (F-M1).
- ui-sweep.mjs read in full: lock, detached start, sweep loop (exit 3, 3 h), result rules, bug find-or-create, mail. Matches D5-D7. Side issues F-M4, F-M5.

BREAK CHECKS (21 mutants, node --test through heavy.mjs, each restored; git status clean after)
- Killed 16: verify none-skip, list command check, 3-hour limit, error mail priority, find-open-issue, lastGreen findLast, NO_GITHUB, install failure, clean -fd, mail only on fail, 30-spec cap, deleted spec, join all, .md quiet, importers 'all' fallback, .js->.ts import map.
- Survived 5: duplicate-spec check and listed.length check in checkUiList (near-equivalent: same() catches nearly all cases); Node major check of a list part and list-part shard counting (F-M2, real test gaps); "file !== target" in importers (equivalent: target is never a spec).

IMPORTANT FINDINGS

I-1 openspec/changes/2067-ui-gate-changed-specs/design.md:198 (test guide step 4)
Claim: step 4 does not give its result when it runs as written: the preamble puts the shell in $G (a scratch branch off origin/main) for steps 1-3, and step 4 runs the relative path nodejs/wishem/docs/flow-scripts/ui-sweep.mjs and "git push $T/origin.git HEAD:refs/heads/main" with no change of folder.
Evidence: "git cat-file -e origin/main:nodejs/wishem/docs/flow-scripts/ui-sweep.mjs" -> "exists on disk, but not in 'origin/main'", so in $G the start fails with MODULE_NOT_FOUND; HEAD in $G is the scratch commit of step 2 (origin/main + a test title), so the stand-in main would have no --ui-only and the run gives error exit code 2. The gate runner ran it from $W (guide-run.txt step 4 note). flow-review logged this as M-8 (Minor); the final-review rule grades a step that does not give its result as Important.
Correction text (design.md, step 4, replace the start of the step):
"4. Run `cd $W` first: before the merge, `$G` has no `ui-sweep.mjs`. The sweep runs the `check-change.mjs` of `origin/main`, so before the merge use a stand-in main: `T=$W/.superpowers/tg-repo`, `git init --bare $T/origin.git`, `git -C $W push $T/origin.git HEAD:refs/heads/main`, `git clone $T/origin.git $T/repo`. ..."
and add to step 6: "Then run `git -C $W worktree remove --force $G`, delete its scratch branch, and remove `$T`."
This is a text fix of the guide only (the gate runner rule allows it); no code changes.

MINOR FINDINGS (logged with minor-log.mjs, issue 2067, PR 2082)

F-M1 nodejs/wishem/docs/flow-scripts/check-change.mjs:356
A package outside the scope that the UI map selects also gets its unit test part, and verify needs it. Not in the spec.
Correction: in planParts add test/repeat parts only for names of `active`; in verifyReasons need only the ui kind for such a package.

F-M2 nodejs/wishem/docs/flow-scripts/check-change.test.mjs (UI list tests)
Mutants survive: the Node major check of a list part (checkUiList), and "shard = ... item.group !== undefined" (list parts not counted).
Correction: add a verify test with a list part of node v24 (expect "ran on Node"), and a run test where a list part prints no test (expect the part to fail).

F-M3 nodejs/wishem/docs/flow-scripts/ui-sweep.test.mjs:17
Each test makes a .superpowers/ui-sweep-test-* folder and never removes it (about 200 in the worktree of the change).
Correction: keep the folders in an array and remove them in after(), as ui-select.test.mjs does.

F-M4 nodejs/wishem/docs/flow-scripts/ui-sweep.mjs:372
start prints and locks the SHA of the local origin/main before any fetch; run fetches and sweeps the new SHA.
Correction: fetch in start before rev-parse, or print no SHA in the start line.

F-M5 nodejs/wishem/docs/flow-scripts/ui-sweep.mjs:287
A deleted but registered sweep worktree makes "git worktree add" fail on each run (error row each 2 h).
Correction: run "git worktree prune" in io.repo before "worktree add".

F-M6 nodejs/wishem/docs/flow-scripts/check-change.mjs:320
verify runs selectUi on the working tree (io.root), not on the tree of the receipt commit (spec: "exist at the commit"; import scan reads the working tree).
Correction: say that verify needs a worktree at the receipt commit, or read the files with git show <commit>:<path>.

F-M7 openspec/changes/2067-ui-gate-changed-specs/design.md:185, proposal.md:38
"one empty changeset" / "The changeset is empty", but the branch has five (one for each distinct change).
Correction: "The change has one empty changeset for each distinct change (no package)."

OUTSIDE THE SCOPE (not fixed)
- The brief names the change "2067-ui-select"; the folder is 2067-ui-gate-changed-specs.
- The issue "Done when" item "A periodic run happens every 2 hours" is true only after the concierge writes control/due/ui-sweep.md (Migration Plan). Tell the concierge after the merge.
- Many other flow-script tests leave temp folders in .superpowers (control-test-*, triage-test-*), not only ui-sweep.

WHAT THE FINISHER MUST DO
1. Fix I-1 (text of design.md step 4 and step 6 only), commit with ship.mjs. No new gate run of code is needed (docs only after the receipt commit).
2. Archive the change (openspec archive 2067-ui-gate-changed-specs: the two ADDED specs go to openspec/specs/wishem/flow/ui-gate and ui-sweep).
3. PR #2082 body: it does not hold "Closes #2067" now. Write it with the writing-pull-requests skill and the template, with "Closes #2067". PATCH it through REST (gh api --method PATCH repos/twin-digital/opus/pulls/2082). Mark it ready.
4. After the merge and the flow-main refresh: a request mail to the concierge to write control/due/ui-sweep.md (text in flow/concierge.md).
```
