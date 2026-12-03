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
T3-C1 | C | specifier with .. after the package name reads the other side | escalated | Critical; stop at once, lead decides the fix
T3-I1 | I | no test for the order own dependency before other side | escalated | held with the stop of T3-C1; fix with it
T3-I2 | I | no test for the registerPackage refusal of a folder without node_modules | escalated | held with the stop of T3-C1; fix with it
T3-M1 | M | read-spy test of the other side fails at the length assertion first | deferred | follow-up #1175
