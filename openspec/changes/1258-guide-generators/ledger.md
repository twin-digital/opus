# Ledger of 1258-guide-generators

Ruling: R1 The topic list of `call-tools.guide.test.ts` and of each other test that lists the topic names changes in Task 1.1, not in Task 2.1. The Task 1.3 command keeps `--filter ...@thrashplay/wishem-agent`.
Ruling: task1-R1 T1-I1 is a plan fault in design D4, fixed by the ruling: D4 and the `tsx` block use a stable `bytesUrl` from `useCallback` with the dependency `[wishem.bytesUrl]`, and D4 lists the import `useCallback` of `react`.
Ruling: task1-R2 Fix T1-I2, T1-M1, T1-M2, T1-M3, T1-M4, and T1-M6 in the same round. For T1-M5, add one line of clarification to the guide only; the glossary entries Generator and Prop map do not change.
Ruling: 974-R3 (finding I4 of the plan review of #974) Test guide step 5 adds a line `the script Generator set ... of <component of P> in the product` with no label text (#1588). Step 7 expects no new line `added the asset ... in the product`. The automated test checks these lines only by prefix.

## State

- Merged `origin/main` at the start (70b6bd242). `main` then got edba8f685 (#1608, flow documents only), not merged. PR #1581 is open.
- Task 1: implemented, 538fd9895. Build, type check, lint, and tests of `agent` and its dependents pass. The 1.3 command fails as one run on a clean worktree (`@thrashplay/wishem#typecheck` needs its own `dist`): build first. Node.js 24: not run: not installed.
- Task 1: review, 0 Critical, 2 Important, 6 Minor (`.superpowers/T1-review.txt`, dispositions in `triage.md`). No fix round yet.
- STOP: T1-I1 is a plan fault. D4 prescribes `bytesUrl={(hash) => wishem.bytesUrl(hash) ?? ''}`, and `Thumbnail` then mounts a new hidden `img` at each redraw (seen in jsdom, not in a browser).
- Proposed ruling: D4 and the `tsx` block use `const bytesUrl = useCallback((value: string) => wishem.bytesUrl(value) ?? '', [wishem.bytesUrl])`.
- Next: ruling, then one fixer for T1-I1, T1-I2, and the Minor findings, then the re-review. Tasks 2 and 3 are open.
