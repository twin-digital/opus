# Ledger of 1258-guide-generators

Ruling: R1 The topic list of `call-tools.guide.test.ts` and of each other test that lists the topic names changes in Task 1.1, not in Task 2.1. The Task 1.3 command keeps `--filter ...@thrashplay/wishem-agent`.

## State

- Merged `origin/main` at the start (70b6bd242). `main` then got edba8f685 (#1608, flow documents only), not merged. PR #1581 is open.
- Task 1: implemented, 538fd9895. Build, type check, lint, and tests of `agent` and its dependents pass. The 1.3 command fails as one run on a clean worktree (`@thrashplay/wishem#typecheck` needs its own `dist`): build first. Node.js 24: not run: not installed.
- Task 1: review, 0 Critical, 2 Important, 6 Minor (`.superpowers/T1-review.txt`, dispositions in `triage.md`). No fix round yet.
- STOP: T1-I1 is a plan fault. D4 prescribes `bytesUrl={(hash) => wishem.bytesUrl(hash) ?? ''}`, and `Thumbnail` then mounts a new hidden `img` at each redraw (seen in jsdom, not in a browser).
- Proposed ruling: D4 and the `tsx` block use `const bytesUrl = useCallback((value: string) => wishem.bytesUrl(value) ?? '', [wishem.bytesUrl])`.
- Next: ruling, then one fixer for T1-I1, T1-I2, and the Minor findings, then the re-review. Tasks 2 and 3 are open.
