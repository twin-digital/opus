# Ledger of #878

Branch 878-component-type-panel. First sublead (tasks 1 to 4). Resume point: the last line with "complete".

- start: head 7eb2b458, origin/main has no new commit, pnpm install done, devtools builds done.
- Task 1: complete (commits 7eb2b45..55f7c0a + README fix, review T1-M1 only). Note: product-build tests need construct-manager dist (build it first in a fresh worktree); not a change fault.
- Task 2: complete (commits d12d067..83a7fd9; review I1 fixed, re-review clean; M1 deferred, D3 text order, code follows spec). test:ui ran per project (write-tools, wish-box, code, reload, reload-faults, scripts, workbench-scripts), not whole.
- Task 3: complete (commits d330a17..1241d37; review M1 only, deferred). Node 26 and 24 passed.
- Task 4: complete (commits 2e7cabd..32a5531; review M1 only, deferred). Next: Task 5. Fresh worktree: build construct-manager dist before product-build tests. test:ui run by project, not whole (over 150 s).
- apply2 start: head a07d37f7 + D3 text fix 02082b8a (T2-M1 done), pnpm install, devtools and wishem builds done.
- Task 5: complete (commit db5e1a0a; review M1, M2 only, deferred). Concern: container query for the row layout. Node 26 only (no real processes).
- Task 6: complete (commit 4ac6a6bd; review M1-M4 only, deferred). product-{light,dark}.png baselines updated (legend button), reviewer agrees. Node 26 only.
- Task 7: complete (commit 247175bc; review M1-M5 only, deferred). Style-guide full run shows a browser-closed flake after components-dark (page 30267 px tall vs 23511 px on the base); passes alone; follow-up for the lead. Node 26 only (plan).
