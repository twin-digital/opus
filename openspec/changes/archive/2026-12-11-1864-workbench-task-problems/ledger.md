# Ledger

Apply of #1864. Worktree `.claude/worktrees/1864-apply`, branch `1864-apply`. Draft PR #1928.

## Tasks

- [x] Task 1: done. Review 0 findings. Report `.superpowers/T1-implementer.txt`. The full `workbench-app` test run ended with exit 124 in a slot (the parts for `src/tools`, `components`, `views`, `style-guide`, `Page`, `main`, `view-guard` pass); the `src/start*` tests are not run: the gate runs them.
- [x] Task 2: done except the UI steps. Review 2 Minor, both deferred (see triage.md).
  - 2.1 failing run on the code before Task 1 (product files of 027fc2eba reverted, fixed test): `1 failed` (expected row "The task of the workbench script Trim failed: ..." not found in the Problems table).
  - 2.2 five runs of `tasks.cycle.guide.spec.ts` on the PR code: `1 passed (4.1s)`, `1 passed (4.0s)`, `1 passed (4.0s)`, `1 passed (4.1s)`, `1 passed (4.2s)`.
  - 2.3: the images of the page component diagram were not looked at (no SVG converter); `render.mjs --check` and `docs-check` pass.

## Gate run 1

- Guide test, project `tasks`: the failing run with `workbenchTaskRows` broken on purpose (restored after): `1 failed` (row not found). 5 runs with no CI: `1 passed (4.2s)`, `(4.3s)`, `(4.3s)`, `(4.2s)`, `(4.3s)`; test time 3.5 s to 3.7 s, far below the limit of 420 s. 1 run with `CI=1`: `1 passed`.
- Not done: the light and dark images of the page component diagram (T2-M2), no SVG viewer.

## Images of box 2.3

- Images: `/workspace/.agent/wishem/reports/1864/images/components-page-light.png` and `/workspace/.agent/wishem/reports/1864/images/components-page-dark.png` (880 px, rasterize.mjs). Light: pass, dark: pass. The Problems "Draws with" lane still crosses three chips of other relations (Minor FR-M1, no fix of the diagram).
- The first images showed a fault in the Problems panel arrows: the chip "Reads [ports]" crossed the border of the Page boundary, and the lane of "Draws with" crossed the chip of the Settings panel. Fixed in `render.mjs`; `render.mjs` and `render.mjs --check` run again.
