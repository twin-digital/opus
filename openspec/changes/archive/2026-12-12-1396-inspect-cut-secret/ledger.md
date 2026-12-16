# Ledger of 1396-inspect-cut-secret

## Final review

```text
Final review of change 1396-inspect-cut-secret (issue #1396, PR 2104, branch 1396-apply, HEAD ae8225f3f)
Reviewer: final-review (opus). Date: 2026-12-12.

RESULT: 0 Critical, 0 Important, 2 Minor. The change can go to the finisher.

1. Gate and receipt
- review-gate.mjs: last line "GATE pass" (changesets, receipt, guide 4 steps 0 changed, git status).
- check-change.mjs verify --need build,typecheck,lint,test,ui: "RECEIPT valid: 67 parts, 15 packages, kinds build,lint,test,typecheck,ui, base 2d2d80d0, replayed 4", then "NARROWED by --need ..." (expected). No --packages or --base narrowing.

2. Diff against plan and specs
- D1: serveTasks sets inspect.defaultOptions.maxStringLength = Infinity after the process.send check (task-process-child.ts:34), doc comment added. Matches design and tasks 1.1-1.4.
- D2: secretValueProblem adds isWellFormed and U+0080-U+009F, U+2028, U+2029 (secret-store.ts:54-62). isUsableValue uses it; MIN_SECRET_LENGTH and UNUSABLE_CHARACTER removed (task-process.ts:160).
- D3: VALUE_RULE text kept (decision recorded; issue #1389 asked to update it, D3 gives the reason).
- D4: host-nodejs README and construct-manager README updated as planned.
- Task 3: constructor test added (task-process.secrets.test.ts:529).
- Delta specs: each MODIFIED requirement copies the text of origin/main (c1251b798) with each main scenario (checked by script: no main-only scenario in the 4 requirements).

3. Own probes and break checks
- Probe on Node 26.13.1 with maxStringLength=Infinity: whole value in util.format %s/%o/%O, console.dir, console.table, Map key, Set, array, Error property, Error message, Error cause, Symbol description, property name, class instance, URL, Proxy, String object, Headers, Request. Depth cut gives [Object] (no part of a value).
- A worker thread does not get inspect.defaultOptions (output is cut, prefix "fake-" shows). The task process runs with --permission and no --allow-worker (script-process.ts:176), so a task cannot start a worker. Not a finding.
- Break reasoning: without D1 the line is "...xxxfake-'... 8 more characters", which holds 'x'.repeat(20)+'fa' and no "[secret fake-image]", so both inspect-cut tests fail (and lineWith times out within WAIT_MS). Without D1 the product-build test line holds no KEY, so it fails. With held -> values[name], "constructor" gives the Object function, the task fails with "has no usable value", and the constructor test fails. Without the 4096 bound in isUsableValue, the 4097 test fails.
- Ran guide steps 1 and 4 again (verbose, one slot): 18 passed, each named test of the steps passes (inspect cut x2, constructor, 4097, U+2028 cases, not a string).
- Margin rule: construct-manager WAIT_MS 20 s per wait, TEST_MS 90 s, measured 0.1-1 s per test; product-build LINE_MS 10 s, TEST_MS 40 s; afterEach of each file kills each child (SIGKILL with a limit). No hold point needed (no signal or start event).

4. Test guide
- guide-run.txt: 4 steps pass, 0 changed, commit 1a28ceef8 (HEAD ae8225f3f only adds art-judge to changeset 05). Proof files show the vitest counts (2, 2, 51, 16 passed), which agree with the steps. I ran steps 1 and 4 again (see 3).

5. Architecture
- render.mjs --check: "render: each file is current".
- No new package, process, or relationship. construct-manager already depends on host-nodejs (package.json:48). The new import secretValueProblem runs in the parent of the task process (workbench process, command process), whose table rows already list host-nodejs.

6. Items
- READMEs: construct-manager and host-nodejs show the new rule and the inspect setting. No stale text of the earlier rule outside openspec/specs (the archive updates those).
- Open Bug issues: #2090 (quote, double quote, backtick escape) is named in design Non-Goals and Risks; not fixed. #1697/#1698 (node:sqlite) do not touch these files. #1389 and #1539 are closed and consolidated in #1396; this change does their work.
- Changesets: 01 (construct-manager D1), 02 (D1 dependents), 03 (host-nodejs rule), 04 (construct-manager reader rule), 05 (rule dependents). One change per file. See FR-M1.
- Receipt coverage: test parts of each of the 13 dependents of construct-manager and host-nodejs plus both changed packages; UI parts pixi-page (3 specs), product-build (all), workbench-app (9 task specs) as the UI selection of verify gives. bench, renderer-godot, three-renderers, wishem have test:ui and the selection names no spec of them.

FINDINGS

FR-M1 Minor. .changeset/1396-02-inspect-cut-dependents.md:2-13
Claim: the D1 dependents changeset does not list @thrashplay/wishem-art-judge, which depends on construct-manager through trial-game.
Evidence: art-judge/package.json:44 depends on wishem-trial-game; dependents graph of construct-manager has 13 packages; changeset 02 has 12 (changeset 05 has 13).
Correction: after the line  '@thrashplay/wishem-agent': patch  add the line  '@thrashplay/wishem-art-judge': patch
Logged: minor-log FR-M1.

FR-M2 Minor. openspec/changes/1396-inspect-cut-secret/design.md, section "Package Impact", sentence "The dependents are ..."
Claim: the design names 7 dependents; the real set (and the changesets) has 13.
Evidence: dependents graph (scratch script) gives also art-judge, docs-check, pixi-page, renderer-godot, trial-game, workbench.
Correction text: "The dependents are `@thrashplay/wishem`, `@thrashplay/wishem-agent`, `@thrashplay/wishem-art-judge`, `@thrashplay/wishem-bench`, `@thrashplay/wishem-command`, `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-pixi-page`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-renderer-godot`, `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem-trial-game`, `@thrashplay/wishem-workbench`, and `@thrashplay/wishem-workbench-app`. Task 3 changes only a test and has no changeset."
Logged: minor-log FR-M2.

OUTSIDE SCOPE (report only, not corrected)
- product-build/tests/motion.page.ui.test.ts:133 (expect(before.length).toBeGreaterThan(1)), the known flake. Suspected cause: the restart read (line 125) starts through page.evaluate and requestAnimationFrame, and the test calls stop(first.proc) at once, with no hold point that the read runs. Under load the first frame of the read can come after the stop, so `seen` holds only the frozen value and '0', and before.length is 1. A fix: wait until the read has recorded its first value (or until the ball has a new value after the read starts) before stop. Not related to this change.
- The brief names ledger.md; no ledger.md exists for 1396 under /workspace/.agent/wishem/reports/1396 or the worktree. triage.md has 2 deferred Minors (T1-M1, T2-M1); both are acceptable.
- workbench-app route PUT /@wishem/secrets uses secretValueProblem, so it now refuses U+0080-U+009F, U+2028, U+2029, lone surrogate. No route test covers a new class; host-nodejs tests cover the function. tests/secrets.guide.spec.ts is not in the UI selection. Low risk (same text, same function).

WHAT THE FINISHER MUST DO
1. Apply FR-M1 (and FR-M2, optional, plan text) or leave them as logged Minors.
2. Merge origin/main into 1396-apply: main has c1251b798 (#2113, ui-select.mjs UI map), not in the branch. After the merge, run check-change verify again (new commit) and the gate.
3. Archive the change (sync the two delta specs into openspec/specs/wishem/update/task-secrets and wishem/host-nodejs/secret-store).
4. Write the PR body of 2104 with "Closes #1396"; name #1389 and #1539 (consolidated, closed) and #2090 (open, not fixed by this change). Mark the PR ready.
```

## Follow-ups

- The two Minor findings (FR-M1, FR-M2) stay in the Minor log. No issue and no fix in this change.
- Outside scope, not corrected:
  - `product-build/tests/motion.page.ui.test.ts:133` flake.
  - A route test for the new character classes of `PUT /@wishem/secrets`.
- #2090 (quote, double quote, backtick escape) is open and not fixed here.
