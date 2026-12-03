T1-M1 | M | imports option and scoped names of layout helper untested | deferred | follow-up: tasks 2 to 4 use the helper
T1-M2 | M | no failing run shown for packages-reason tests of 1.2 | deferred | follow-up: no code effect
T1-M3 | M | no test for a link into a slot with no package.json | deferred | follow-up: Task 2 covers link stops
T2-I1 | I | no test for realpath of id or importer in guard | fixed | tests added in f33cd085
T2-I2 | I | widened views exemption in findProjectModule uncaught | fixed | tests added in f33cd085
T2-I3 | I | no buildProduct test of findProjectModule on run and construct bundles | fixed | tests added in f33cd085
T2-I4 | I | link stop with no side uncaught | fixed | test added in f33cd085
T2-I5 | I | weaker isStorePackageFolder uncaught | fixed | tests added in f33cd085
T2-M1 | M | tests written after code, no failing run | fixed | break runs in the fix reports
T2-I6 | I | productSources uses non-real folder under a linked root | fixed | test added in d5b2f8fc
T2-I7 | I | linkedFolders scans non-scope directories uncaught | fixed | test added in d5b2f8fc
T2-M2 | M | linkedFolders scans scope folders at any depth uncaught | fixed | test added in d5b2f8fc
T2-M3 | M | no test for a link that targets the store itself | fixed | test added in d5b2f8fc
T2-I8 | I | no test for cycle guard folders.has in sidePackageFolders | fixed | test added in step A (T2A)
T2-I9 | I | no test for realPnpm fallback with dangling link under linked root | fixed | test added in step A (T2A)
T2-M4 | M | outsideLinks doc, code and spec disagree on a link to .pnpm itself | fixed | doc and spec aligned in step A (T2A)
T2-M5 | M | name sort of outsideLinks uncaught | deferred | follow-up: low value
T2-M6 | M | realPnpm test could pass if linkTarget gave undefined | deferred | follow-up: low value
T2-M7 | M | realPnpm branch with resolve(root) untested | deferred | follow-up: low value
T2-M8 | M | cycle test limit of 4 reads ties to read count | deferred | follow-up: low value
T2-M9 | M | local link helper shadows imported link in packages.test.ts | deferred | follow-up: predates the diff
T3-I1 | I | pipe drain of checkLoad untested | fixed | test with 1 MiB on each stream
T3-I2 | I | reaper of checkLoad untested | fixed | reaper test added
T3-I3 | I | exit after the send callback untested | fixed | test with 1 MiB error text
T3-I4 | I | load-check label lane touches a foreign lane | fixed | own lane and clearance in render.mjs
T3-M1 | M | single-line doc comments and header comment | fixed | made multi-line, header removed
T3-M2 | M | the kill does not reach a process group | rejected | design D6 gives no group kill
T3-M3 | M | void send of the loaded message stays green | deferred | follow-up: no real input shows it
T3-M4 | M | no test that the reaper kills after the parent dies | deferred | follow-up: kill logic is in construct-manager
T4-I1 | I | hostile-stack test cannot fail on a layout with no package | fixed | layout with a package; break shown in 3a7853d8
T4-M1 | M | Wishem-frame it.each tests run on an empty side | fixed | removed; layout tests cover it
T4-M2 | M | single-line doc comments, semicolon sentence | fixed | multi-line, two sentences
T5-M1 | M | step 3 timeout 120 s below the sum of its waits | fixed | RUN_NODE_MS sums the waits of one Node.js version (final round, H6)
T5-M2 | M | step 3 count rule accepts a step of 4 | deferred | follow-up: clock step is 50 ms
T5-M3 | M | step 2 absence check of png-fixture-code cannot fail | deferred | follow-up: no product script imports png
F-I1 | I | no test fails when the resolve guard allows a module of Wishem | fixed | tests for script and package importers; break B1w shown; class sweep of 57 breaks (final round, H1)
F-M1 | M | isStorePackageFolder keeps a store outside the project behind a link | fixed | doc comment of isStorePackageFolder and sidePackageFolders names the precondition (H2); lead notes it in #1199
F-M2 | M | wishemRoot of the page check is wider than Wishem | deferred | Bug in [WSH] R1 Tech Debt (H3); the finisher makes the issue
F-M3 | M | refused-import lines print name, version, and specifier as they are | fixed | printable() exported and used at each line, (no version) fallback, tests (H4)
F-M4 | M | scenario of the loop alive is under the wrong requirement | fixed | moved under "The construct process checks the load of the scripts" (H5)
