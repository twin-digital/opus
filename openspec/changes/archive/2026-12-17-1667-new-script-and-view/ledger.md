# Ledger

## Apply

- Start: branch 1667-plan2 at 9306a0e49, merged with origin/main (up to date). Read packs: `.superpowers/T<n>-read.txt`.
- Task 1: done (ad6e4f0f4). Review `.superpowers/T1-review.txt`: 0 findings. Text fix: spec code-write says source `code-new`; `viewTemplate(label, name, props)` in Interfaces.
- Task 1 follow-up: start.test.ts of workbench-app lists the port `code-new` (check-change found it).
- Task 2: done (87f3fe91f). Review `.superpowers/T2-review.txt`: 1 Minor (deferred).
- Task 3: done (1f8dd7cd9). Review `.superpowers/T3-review.txt`: 2 Minor (deferred). Baselines of the style guide pending CI (ci-baselines.mjs).
- Task 4: done (b2193683c). Review `.superpowers/T4-review.txt`: 1 Minor (deferred). Next: Task 5 (new sublead). Open: style-guide baselines from CI; the PR retitle waits for Task 5.
- Task 5: built (2e0e955ef). Review `.superpowers/T5-review.txt`: 2 Important (open, escalated: the fixer needs a ruling report), 1 Minor (deferred). Next: ruling, then fixer for T5-I1/T5-I2 (focus after the reload of New view; ComponentTypeTool.tsx call() clears pending before the reload; focus checks in new-code.guide.spec.ts steps 4, 5, 7). The PR retitle waits.
