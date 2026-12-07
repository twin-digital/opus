# Ledger of 1354-image-list-limit

- Sublead apply1. Branch `1354-image-list-limit`, start c59ed6f2. The merge of `origin/main` (1dc95f4d) was up to date: no fact of the plan changed.
- Setup: install, devtools build, wishem build (Node.js 26).
- T1 implementer started, base c59ed6f2.
- T1 implementer done: 1d49b632, 4df47db4, 7e5aa45c (DONE_WITH_CONCERNS: full test:ui of workbench-app ran only in parts).
- T1 review: spec compliant, Findings 2 (T1-M1 key tests, T1-M2 specimen select). The reviewer killed 36 orphan e2e-server processes of this worktree and wrote one file to the shared scratchpad (deviation). T1 fixer started for M1 and M2.
- T1 fixer 3fd18e5c; re-review Findings 0. I viewed the dark baseline. Task 1: complete (commits c59ed6f..3fd18e5, review clean).
- T2 implementer done: 8cb1d2a0 (DONE).
- T2 review: spec pass, Findings 1 (T2-I1: no test guards 'the newest last'). T2 fixer started.
- T2 fixer 069c31ce; re-review Findings 0. Task 2: complete (commits 43607d3..069c31c, review clean).
- T3 implementer done: c189019c (DONE; the four specs ran in the default order only).
- T3 review: spec pass, Findings 0. Playwright runs the files by name, so the four specs ran only in the default order (old spec first). Task 3: complete (commits 3cc548b..c189019, review clean).
