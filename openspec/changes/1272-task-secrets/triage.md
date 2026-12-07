# Triage of #1272

T1-I1 | I | no test of secrets of run in serveTasks | fixed | 4f1cf26f adds a raw run test; re-review broke it
T1-M1 | M | mark test misses an alias of script.secrets | fixed | 4f1cf26f adds a not.toBe test
T1-M2 | M | the no-executor-call check could not fail | fixed | 4f1cf26f adds a counting executor stub
T2-I1 | I | 500 character cut before the mask leaks part of value | fixed | 2a95b01c ruling R1; f73ea9fc for a build (T2-I5)
T2-I2 | I | no test of the fail-closed paths of the guard | fixed | 185ec237; re-review broke each path
T2-I3 | I | no test of a value in two chunks | fixed | 185ec237 adds event-held chunk tests
T2-M1 | M | lone surrogate value makes execute reject for good | fixed | 185ec237; see T2-M9
T2-M2 | M | U+2028 or U+2029 value prints unmasked | fixed | 2a95b01c ruling R2 refuses the value; store rule #1389
T2-M3 | M | row U tests only outcome null | fixed | 185ec237 adds hostile messages
T2-M4 | M | forged bytes-put with no fields stores undefined | fixed | 185ec237 refuses a non-string field
T2-M5 | M | no test of reader step boundaries | fixed | 185ec237 adds the tests
T2-M6 | M | no test of close, stop race, extra names | fixed | 185ec237 adds the tests
T2-M7 | M | deep result test accepts any outcome | fixed | 185ec237 states the exact outcome
T2-M8 | M | test timeout not above its waits | fixed | 185ec237 raises the timeouts
T2-M9 | M | lone surrogate value shows unmasked in lines | fixed | 2a95b01c ruling R2 refuses the value
T2-I4 | I | each product build fails on the module secret-guard | fixed | f73ea9fc; re-review 3 broke it
T2-I5 | I | task process of a build cuts before the mask | fixed | f73ea9fc; re-review 3 broke it
T2-M10 | M | inspect cut of 10000 characters can show part of value | deferred | follow-up #1396
T2-I6 | I | run.mjs holds update run-task, a product-build test fails | fixed | 0dfa26b6 per ruling; re-review 4 broke each check
T3-I1 | I | no test of an early store read by wishem start | fixed | 36f22960; re-review broke it
T3-M1 | M | README misses readSecrets of host and launcher | fixed | 36f22960 names the option
T3-M2 | M | no test fails when the reader gives all values | fixed | 36f22960 adds other names to the fixtures
T3-M3 | M | diagram label lies across the process boundary | fixed | 36f22960; re-review looked at both themes
T4-M1 | M | no test of an early kept read by run.mjs | fixed | 610d0168; re-review broke it
T4-M2 | M | garbled sentence about the secret store | fixed | 610d0168 corrects the sentences
T4-M3 | M | secrets arrow runs along a label border | fixed | 610d0168; re-review looked at both themes
T4-M4 | M | README misses secret-guard in allowed modules | fixed | 610d0168 adds it
T4-M5 | M | no test of a value kept for a later task | fixed | 485b1842; re-review 2 broke each place
T5-I1 | I | guide step 11 cannot build the fixture copy | escalated | fault of fixture and guide text; lead decides
T5-M1 | M | designer guide asks for a step with no way | fixed | a64b27f6; re-review checked the claims
T5-M2 | M | boxes done with no Node.js 24 run | fixed | a64b27f6 marks each box as not run
T5-M3 | M | guide test misses the wishem line prefix | fixed | a64b27f6; re-review broke the prefix
