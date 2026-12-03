T1-M1 | M | packageManager test passes without --pm-on-fail=ignore | deferred | follow-up #1175; pnpm reads the field only from a root package.json, the INSTALL_ARGS test guards it
T1-M2 | M | README lost the word "and" before the empty folders | fixed | text-only fix, comma added
T2-I1 | I | outsideLinks skipped entries named .bin | fixed | commit 190ae2f2, re-reviewed
T2-I2 | I | slot-level link and .pnpm/node_modules link not seen | fixed | commit 190ae2f2, re-reviewed
T2-M1 | M | checkout test passes without the workspace check | deferred | follow-up #1175; unit tests cover it
T2-M2 | M | ensurePackageFolders throws on a dangling node_modules link | fixed | commit 190ae2f2
T2-M3 | M | no real-process test of execArgv of play | deferred | follow-up #1175
T2-I3 | I | link deeper than entry level inside a package folder gives the model | fixed | commit 0f3c5715, recursive walk
T2-M4 | M | two table rows of the container table malformed | fixed | commit 0f3c5715, text-only
T2-M5 | M | two mutants of outsideLinks survive the unit tests | deferred | follow-up #1175
T2-I4 | I | no walk below a side node_modules or .pnpm that is itself a link inside the project | fixed | commit d476fdd5, lead ruling (a link at a package folder counts as outside), re-reviewed
T2-M6 | M | no test shows one walk for each start at the call sites | deferred | follow-up #1175; the walk count is tested at scriptProcessOptions
Note: the code check relationship "Reads the types" moved from Task 2 to Task 3 (tasks.md 3.5), so the container diagram matches the code at the end of each task.
T3-C1 | C | specifier with .. after the package name reads the other side | escalated | Critical; lead ruling: rule refuses leaving subpaths and host checks the real path; fixed 64182123, re-reviewed
T3-I1 | I | no test for the order own dependency before other side | fixed | commit 64182123, lead ruling; re-reviewed
T3-I2 | I | no test for the registerPackage refusal of a folder without node_modules | fixed | commit 64182123, guard kept (lead ruling), test and Security line added; re-reviewed
T3-M1 | M | read-spy test of the other side fails at the length assertion first | fixed | commit 64182123, png types add no problem
Ruling (lead) T3: C1 fix = the rule refuses a subpath with a `..`, `.`, absolute or empty segment or a backslash, and the host refuses a resolution whose real path is outside the permitted package folder; a test for each. I1: test for the rule order. I2: keep the registerPackage guard, add a test and a line in design-record.md Security.
T3-M2 | M | a link in a package to a folder outside makes TypeScript read that folder's package.json before the refusal | deferred | follow-up #1175; no content shown, no .d.ts read
T4-M1 | M | allowBuilds key is relative to the project root, spec and design say only a path | deferred | follow-up #1175; the spec gives no form, the test uses the form pnpm writes
T4-M2 | M | install-failure example lacks the line between the error and the warning | fixed | text-only fix in designer-guide.md
T4-M3 | M | link warning section does not show the ERR_ACCESS_DENIED stop | deferred | follow-up #1175; the spec is silent
T4-M4 | M | PACKAGES_MS declared and unused in the guide test | fixed | constant removed, lint ok
T4-M5 | M | guide test fails under Node.js 24 and leaves a temp folder | deferred | follow-up #1175; the workbench needs Node.js 26, the other guide tests share this
Note T4: the spec form of the allowBuilds key works only as a path relative to the project root; step 8 of the guide test uses it.
F-I1 | I | pnpm hidden hoist lets a product package import a workbench package | fixed | `--config.hoist=false` in INSTALL_ARGS; spec, design D2, and designer guide updated; tests: list, no hoist folder, load fails with ERR_MODULE_NOT_FOUND
F-I2 | I | check host resolves a bare import of a package outside the project and outside the slot | fixed | withinSlot in host.ts; tests with a package above the root and a package of the other side
F-I3 | I | both sides read node_modules/.pnpm, so a script reads a package of the other side by path | fixed | documented limit (lead ruling): design-record Security, spec scenario, designer guide; follow-up issue #1199 (per-side package folders)
F-I4 | I | subpath refusal and host real-path check are in no spec requirement | fixed | requirement "A package specifier does not leave its package" and D7 updated
F-M1 | M | a link at node_modules of the root is not seen | fixed | outsideLinks lists it for both sides; ensurePackageFolders makes no folder through it; unit tests
F-M2 | M | no test fails without leadsToModel and isBuiltin guards | fixed | one unit test for each guard; break of each guard fails its test
F-M3 | M | step 8 text names INIT_CWD and a path below the root | fixed | text of design.md and spec use WISHEM_RAN_FILE and a path relative to the root
F-M4 | M | timeouts of steps 3, 6, 8, 9 are less than the sum of their waits | fixed | timeouts 230, 145, 145, 145 seconds; design numbers updated
F-M5 | M | PR body is a placeholder | fixed | the finisher wrote the PR body (lead ruling)
F-M6 | M | no comment on #1175 for the deferred Minor findings | fixed | the lead commented on #1175: https://github.com/twin-digital/opus/issues/1175#issuecomment-7378027418
