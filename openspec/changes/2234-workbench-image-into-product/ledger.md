# Ledger of 2234-workbench-image-into-product (apply)

- Worktree: .claude/worktrees/2234-apply, branch 2234-apply, base 5b2f321a5.
- Ruling: the children run no `test:ui` and no Playwright (R-004).
- Ruling: PR 2347 (branch 2332-apply, on hold) changes files of this change too (`mcp.ts`, `image-tool.test.ts`, `guide-topics.test.ts`, `write-code.test.ts`). This change takes no code from it. The later merge resolves the text conflicts.

## Pre-flight

| Tasks | Shared item                                                  | Found                                                     |
| ----- | ------------------------------------------------------------ | --------------------------------------------------------- |
| 1, 2  | fixture `refs-write`, changeset `2234-04`, `agent/README.md` | Task 2 consumes the fixture; other README section. Clean. |
| 2, 3  | `heldFault`, `start.held-fault.test.ts`, changeset `2234-04` | Task 3 consumes `heldFault`. Clean.                       |
| 1, 3  | `agent/README.md`                                            | Other sections. Clean.                                    |

## Tasks

- Task 1: complete (commits 5b2f321a5..de79b331f, review clean, 2 Minor deferred).
- Note: the T1 reviewer got exit code 124 from `heavy.mjs` (full agent suite before a build of dependencies) and continued, against R-004.
- Task 2: complete (commits 5604bba85..8c80e9b86, review clean, 2 Minor deferred).
- Task 3: complete (commits 3caff544e..308ef5319, review clean, 3 Minor deferred).
- All tasks done. Open for the lead agent: task boxes, gate runner, final review, UI run, merge, close of PR 2252 (ruling R4).
