T1-I1 | I | symlink test does not pin real path in fs.allow | fixed | test requests the real path; fails when realpathSync is removed
T1-I2 | I | save helper limit under 3x the expected time | fixed | each attempt waits 6 s; sum 18 s under the 90 s timeout
T1-M1 | M | order test passes with no sort | fixed | readdirSync mock gives reverse order; fails without sort
T1-M2 | M | no test for a product sidecar change reload | fixed | new test; fails without the change handler
T1-M3 | M | afterEach close limit 15 s above the 10 s hook timeout | fixed | hook timeout set to 2 x CLOSE_MS
T2-M1 | M | workbench-app lists unused base-ui and fontsource packages | fixed | removed from package.json; ui holds them
T2-M2 | M | main.test.tsx failed 2 tests once in a full run | fixed | cause was the cold import of the first test; beforeAll loads main.js once
T3-I1 | I | test timeout under the sum of the limits of its waits | fixed | timeouts 90/90/120/90/150 s; re-reviewed
T3-M1 | M | afterEach skips cleanup when the close fails | fixed | nested try/finally; re-reviewed
T3-M2 | M | comment above CHILD has two lines | fixed | one line
T3-M3 | M | D9 reload only for view files and sidecars | fixed | any add or unlink in the project folder reloads; test added
T3-M4 | M | afterEach hook timeout equals the sum of its worst-case limits | rejected | reached only when each limit is hit; no wait runs at its limit in a pass
T4-I1 | I | boundary resets at each draw for a view with a reference field | fixed | props compared by content; tests added; re-reviewed
T4-M1 | M | long-message style guide test does not check the count | fixed | test checks 301 characters and the ellipsis
T4-M2 | M | no test counts console lines after a field change | fixed | test added; fails without the dedupe
T4-M3 | M | no test for a change inside a referenced entity element props | rejected | untested branch of the content compare; reported to the lead

Rulings of the lead (apply 3, 2026-12-06):

- P1: no scanned file holds the class of the D9 check; the test writes its own view at run time with the class built from parts, and a negative check covers a workbench with no project views; design and tasks changed in the plan commit.
- P2: accepted deviations: third parameter `projectViews` of `viewPackagesPlugin`, the child `node` process of the CSS tests, `beforeReload`, `src/hot.ts`, `isGuardedError`, the `ui` dev dependency of `docs-check`, the moves by `mv`.
- P3: Task 5 adds the two missing tests of Task 3 (importer in `src/views/`; `ui` with no `dist`).
- P4: T3-M4 and T4-M3 rejections accepted; the 1.5 s wait of the `start.project-views` tests accepted.
- P5: changesets come in the finish.
- P6: `start.scripts.child.test.ts` is flaky (SIGTERM, one temp entry); report it if it fails again in Task 5.
  T5-I1 | I | lint of workbench-app fails with 3 errors in new test files | fixed | code fixed; lint and typecheck clean; re-reviewed
  T5-M1 | M | axe limit in the header has no bound in code | fixed | analyzeWithin races a 15 s timer; re-reviewed
  T5-M2 | M | the spec needs the workbench server with no clear message | fixed | pageCss fails with a message that names the servers
  T5-M4 | M | the header sum of waits is 153 s but the terms add to 145 s | fixed | header says 145 s
