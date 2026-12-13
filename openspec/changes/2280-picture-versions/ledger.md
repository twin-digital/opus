# Ledger of 2280-picture-versions (apply)

- Worktree: .claude/worktrees/2280-apply, branch 2280-apply, base f5baf346a.
- Ruling: the sublead does all five tasks, as the brief says, and not only four. If wrong: the lead starts no new sublead, and nothing is lost.
- Ruling: no `test:ui` or Playwright run (R-004; the brief gives no UI test run). Each UI step is "not run: no UI test run in the brief". If wrong: the lead runs the specs later.

## Pre-flight

| Tasks | Shared item                                   | Found                                                |
| ----- | --------------------------------------------- | ---------------------------------------------------- |
| 1, 2  | `StoredBytes.versions`, `ByteWriter.versions` | Task 2 consumes what Task 1 produces. Clean.         |
| 1, 3  | `StoredBytes.versions`                        | Task 3 consumes what Task 1 produces. Clean.         |
| 3, 4  | the route, README of `workbench-app`          | Task 4 consumes the route; other README text. Clean. |
| 1-5   | changesets                                    | One file for each task. Clean.                       |
| 1-5   | own text                                      | Clean. Steps 4.4 and 4.5 need CI or a UI test run.   |

## Tasks

- Task 1: done. Commits 5ff5acbe0, fix 0d430260e. Review T1-review (1 I fixed, 5 M), re-review clean. `PictureHistory` also has `close()`; the writer attaches the port `<storeId>-picture-history`. Open (T1-M1): an earlier sound on an `audio/*` field is refused after a restart.
- Draft PR 2329.
- Task 2: done. Commit 2a30edccd. Review T2-review (6 M, no fix). The committed test uses a stand-in for `versions` (no dependency of `agent` on `host-nodejs`, not "a real byte storage" of step 2.1).
- Task 3: done. Commit 0d4e4c6d4. Review T3-review (2 M, no fix). Before the archive: the spec sentence "missing or unknown argument" is wider than the code (T3-M1). `workbench-app` test ran in 12 parts with coverage off.
