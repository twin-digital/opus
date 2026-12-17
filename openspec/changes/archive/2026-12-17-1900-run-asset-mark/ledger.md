# Ledger of 1900-run-asset-mark

Worktree: /workspace/opus/.claude/worktrees/1900-apply (branch 1900-apply).

- Task 1: done (942e4f6f5), reviewed clean (T1-M1 deferred). Axe test 1.3: not run: UI run.
- Task 2: blocked. The run mode of #1657 is not in main (branch 1657-apply is not merged). Resume when #1657 merges: merge origin/main, then run Task 2.
- Task 2: done, reviewed (T2-I1 fixed text-only, T2-M1 deferred). Box 2.3 open: axe test not run: UI run.
- Task 3: done in code (fix 2ec08dbb6). One failing and two passing UI runs of run-assets.guide.spec.ts; the 5 required runs (3 plain, 2 under load) and axe of 1.3 and 2.3 are not run: UI run. T3-I2 escalated to the lead.
- Merge of origin/main (205 commits behind): conflicts in the asset list, items, specimens, and the guide resolved; run-only items keep no menu, no rename, no remove, no double click. CI fault 1: ui-sweep.yaml lacked the project run-assets (fixed, part workbench-a). CI fault 2: four style-guide baselines (components-assets, components-product, light and dark) from CI run 49929869296. All tasks are done in code. Open for the lead: axe of 1.3 and 2.3, the 5 UI runs of 3.1 (UI run).
