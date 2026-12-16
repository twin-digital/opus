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
T4-I1 | I | five-run result of calibrate tests only summarized in the report | escalated | sublead ran 3 more runs, each 20 of 20; lead rules on whether this closes it
T4-M1 | M | run with no submit has empty judge version, scores not compared with no hint | deferred | follow-up in minor log
