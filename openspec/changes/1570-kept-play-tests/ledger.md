# Ledger of 1570-kept-play-tests

Sublead run 1 (tasks 1 to 9). Worktree: `.claude/worktrees/1570-plan`. Base commit: 07b0c5976.
UI run steps: none planned in tasks 1 to 9 (no `test:ui`). Each UI run step that appears is marked "UI run needed".

## Tasks

- [x] T1 done (review 0C 0I 3M, minors deferred; UI run: none)
- [x] T2 done (review 0C 0I 2M, minors deferred; form is in subpath export ./kept-play-test, tasks 4, 6, 7 import it from there; UI run: none)
- [x] T3 done (review 2I 4M; both I fixed by evidence only, no code change, so no re-review; M1 M2 M4 M5 deferred). UI run needed: look at docs/architecture containers-light.svg and containers-dark.svg (new arrow). T3 note: TargetFolders.tests and folders.product.tests in start.ts belong to Task 6.
- [x] T4 done (review 1I 5M; I1 fixed by evidence only, no re-review; minors deferred; UI run needed: look at containers-light.svg arrow of wishem test, lane x 530). Open for the lead: M1 exit 130, M2 WISHEM_TEST_PROCESS_LINES, M3 FAIL lines per failure (spec text versus code). Task 5 note: workbench-archive usage.ts lacks the wishem test line.
      Sublead run 1 ends after 4 tasks. Next: T5.
- [x] T5 done (review 1I 2M; I1 fixed by evidence only, no re-review; minors deferred; UI run: none). Note: D8 in design.md read as "implement D8", not edited. Sublead run 2 (tasks 5 to 9).
- [x] T6 done (review 0C 0I 2M, minors deferred; UI run: none). Known: system-prompt.test.ts fails for the four new tools until T7.2 edits prompt/system.md. start.ts already had folders.product.tests.
- [x] T7 done (review 0C 0I 1M, minor deferred; UI run: none). The T6 system-prompt test failure is cleared.
- [x] T8 done (review 3I 2M; I2 fixed by code in 244bfd020, re-review 0 findings; I1 already in turbo.json; I3 not reproduced, cause unknown; minors deferred). UI run needed: look at packages-*.svg of docs/architecture (render.mjs --check passes). Command dist must be built before the e2e test (turbo ^build does it).
- [x] T9 done (review 0C 0I 3M, minors deferred; UI run: none). Sublead run 2 ends: tasks 5 to 9 done. Next: break-test, gate, final review (lead).
