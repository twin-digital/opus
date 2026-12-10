# Ledger

Apply of #1906. Worktree `.claude/worktrees/1906-apply`, branch `1906-apply`.

## Decisions of the sublead

- The one UI test run is held by another agent. Each browser test and each `test:ui` step is "not run: UI run". A gate runner runs them later.

## Tasks

- [x] Task 1: the Menu component and its specimens (1.5 not run: UI run)
- [x] Task 2: the browser tests of the menu and the README (2.1, 2.3 not run: UI run)

Task 1: implementer, review (T1-I1, M1-M3), fixer, re-review (0 findings). Not run: UI run: step 1.5 (baselines components-menu-light and components-menu-dark, axe, the D3 focus test).

Task 2: implementer, review (T2-I1..I3, M1..M3), fixer, re-review (T2-M4). Not run: UI run: 2.1 probe, the failing run of 2.2, all browser tests, 2.3 (5 runs). The gate runner must run them. Open: T2-I3 escalated.
