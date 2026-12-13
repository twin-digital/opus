# Ledger of 2285-remove-try-code (apply)

- Worktree: .claude/worktrees/2285-apply, branch 2285-apply, base 4343814d8.
- Ruling: PR 2193 is open and not merged at the start, so Task 1 follows D2 and D3 (`codeImportersOf`). Step 1.0 checks again.
- Ruling: `mcp.ts` of `main` also registers `listProjectFiles` and `readProjectFile`; the tool list of the tool-server delta names them (step 1.0).
- Ruling: no `test:ui` or Playwright run by the sublead or its children (R-004).

## Pre-flight

| Tasks | Shared item                                     | Found                                                             |
| ----- | ----------------------------------------------- | ----------------------------------------------------------------- |
| 1, 2  | `removeView`, `removeScript`, `agent/README.md` | Task 2 consumes the tools of Task 1; other README section. Clean. |
| 1, 3  | tool names; `script-api`, `view-api` text       | Task 3 consumes the names. Clean.                                 |
| 2, 3  | none                                            | Clean.                                                            |
| 1     | own text                                        | Clean, except the tool list of the delta (ruling above).          |
| 2     | own text                                        | Clean.                                                            |
| 3     | own text                                        | Clean.                                                            |

## Tasks

- Task 1: done. Commit 72905b721. Review T1-review: 0 C, 0 I, 4 M (deferred, logged). `system-prompt.test.ts` "names each tool" stays red until Task 3.
- Ruling: Task 2.3 test: the fixture cannot use component type `CT` for `TryCompare` (`AppBar.view.json` of the workbench names `CT`). The test adds its own component type to the workbench with an input that is not of the wish (the `page` input), before the wish. Why: the wish then has a product change only, as the spec says. Cost if wrong: test setup only.
- Task 2: done. Commit 578e54587. Review T2-review: 0 C, 0 I, 2 M (deferred, logged). Also changed `test-support.ts` and `stored-wish.ts` (`StoreWishContext` needs `session`).
- Task 3: done. Commit 5e374ccbf. Review T3-review: no finding. The full agent package passed (90 files, 2372 tests, implementer run).
- All tasks are done. Open for the lead: gate, final review, UI run (not run: UI run), "Workflow follow-up" of tasks.md, archive.
