# Ledger of 971

Base: 5ea76121 merged with origin/main 27650ebd (merge clean, no requirement changed).

| Task | State                                              | Notes                                                                                                                                                                                                              |
| ---- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | done, reviewed (2 Minor deferred)                  | agent tests 1194 pass on Node.js 26                                                                                                                                                                                |
| 2    | done, reviewed, fix round 1 re-reviewed            | pnpm/workbench tests pass on Node.js 24 and 26; mixed fixture is two folders mixed/old and mixed/young; view required on both ProjectPackages types (stub in e2e-server.ts)                                        |
| 3    | done, reviewed, fix round 1 re-reviewed            | agent tests pass on Node.js 26, check-process tests on 24; removePackage has no pending or join (T3-M1)                                                                                                            |
| 4    | done, reviewed, fix round 1 re-reviewed            | agent tests pass on Node.js 26; real-process tests on 24; main.test.tsx of workbench-app is a load flake                                                                                                           |
| 5    | done, reviewed, fix round 1 (test only, diff read) | workbench-app test, typecheck, lint pass on Node.js 26; style-guide screenshots updated and seen                                                                                                                   |
| 6    | done, reviewed (3 Minor)                           | agent tests pass on Node.js 26; pixellab not added; #967 blueprint items not set (T6-M2)                                                                                                                           |
| 7    | done, reviewed, fix round 1 re-reviewed            | guide test passes on Node.js 26 (15 pass, 1 skip); on Node.js 24 the steps skip because bin/wishem.js needs 26 (one viewPackage test runs on 24); spec, modes test, typecheck, lint pass; port 4204 by lead ruling |

Lead ruling for Task 7: the e2e port of the mode `--agent-packages` is 4204 (not 4203). The ports 4194 to 4198 are in use on `main` (`--bytes`, `--import`, `--agent-ring`, `--write-tools`, `--wish-box`), and 4204 is free in the repository and on each remote branch. `ports.md` gets the rows 4194 to 4198 and the row 4204.
