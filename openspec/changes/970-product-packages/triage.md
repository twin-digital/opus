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
