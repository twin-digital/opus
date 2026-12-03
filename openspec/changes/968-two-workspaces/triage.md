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
T2-I4 | I | no walk below a side node_modules or .pnpm that is itself a link inside the project | escalated | open after two fix rounds; stop
