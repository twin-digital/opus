T1-M1 | M | the write-failure test checks only exit code 0 | deferred | follow-up in minor log
T1-M2 | M | no test for the commands.jsonl lines of open and close | deferred | follow-up in minor log
T2-I1 | I | measures tests written after code, 79% branch coverage, paths untested | fixed | tests for each path in measures.test.ts
T2-M1 | M | judge tokens measure also sums operator lines | deferred | follow-up in minor log
T2-M2 | M | ensureOperatorToken keeps a non-hex token file | deferred | follow-up in minor log
T2-M3 | M | empty assertion in the skipped-line test, 3 of 7 sources | fixed | each of 7 sources checked
T2-M4 | M | formatMeasures padding gap | deferred | follow-up in minor log
T3-I1 | I | entity diagram not viewed in light and dark, no rasterizer | fixed | viewed in light and dark by the ruling agent (canvas render)
T3-M1 | M | failed last submit with passing evaluation gives pass, no test | fixed | test in evaluate.test.ts
T3-M2 | M | NotQuiet path of evaluate has no test | fixed | test in evaluate.test.ts
T3-M3 | M | no own failing run shown for sheet.test.ts | deferred | follow-up in minor log
T3-M4 | M | crow's foot crosses the title divider of Submit in the entity diagram | deferred | cosmetic; follow-up in minor log
T4-I1 | I | five-run result of calibrate tests only summarized in the report | fixed | 10 result lines in T4-implementer.txt
T4-M1 | M | run with no submit has empty judge version, scores not compared with no hint | deferred | follow-up in minor log
F-I1 | I | container diagram and table lack the reads of measures and calibrate | fixed | arrow and rows in render.mjs and README.md; viewed in light and dark
F-I2 | I | architecture text names only init, start, submit, status and the old run files | fixed | README.md lines 67, 150, 151
F-M1 | M | passing submits.jsonl row with no result.json gives fail | deferred | damaged run folder; follow-up in minor log
F-M2 | M | designer actions per passing slot stays when scores are not compared | deferred | spec question for a later change; follow-up in minor log
F-M3 | M | empty record prints an empty cell | fixed | tests in measures.test.ts and compare.test.ts
F-M4 | M | two changesets hold two changes each | fixed | four changesets
F-M5 | M | CLAUDE.md lacks compare, calibrate, commands.jsonl | fixed | two lines in nodejs/wishem/CLAUDE.md
