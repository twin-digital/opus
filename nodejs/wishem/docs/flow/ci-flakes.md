# Known flakes of shared tests

`ci-watch.mjs` reads this file. It lists the tests that fail in CI with no change of the code. A failed job whose failed tests are all in this list gets one rerun of its failed jobs. A failed test that is not in the list is a real failure.

Each list item holds the spec file and the line of the test in backticks: `<file name>:<line>`. The line is the line of the start of the test (the line that Playwright prints in `[project] › <path>:<line>:<column> ›`). Write one item for each test. Name the Bug issue that tracks the cause. Remove an item when its Bug issue is closed.

- `structure.guide.spec.ts:143` (package `workbench-app`, job `ui-tests`): the focus of "Add component" is `inactive` after `Tab` at line 178. Bug #2174.
- `motion.page.ui.test.ts:104` (package `product-build`, job `ui-tests`): the cause is not known. Bug #2175.
- `motion.page.ui.test.ts:133` (package `product-build`, job `ui-tests`): flakes with the test at line 104. Bug #2175.
