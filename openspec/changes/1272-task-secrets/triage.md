# Triage of #1272

T1-I1 | I | no test of secrets of run in serveTasks | fixed | 4f1cf26f adds a raw run test; re-review broke it
T1-M1 | M | mark test misses an alias of script.secrets | fixed | 4f1cf26f adds a not.toBe test
T1-M2 | M | the no-executor-call check could not fail | fixed | 4f1cf26f adds a counting executor stub
T2-I1 | I | 500 character cut before the mask leaks part of value | escalated | design choice: mask in child or in parent
T2-I2 | I | no test of the fail-closed paths of the guard | fixed | 185ec237; re-review broke each path
T2-I3 | I | no test of a value in two chunks | fixed | 185ec237 adds event-held chunk tests
T2-M1 | M | lone surrogate value makes execute reject for good | fixed | 185ec237; see T2-M9
T2-M2 | M | U+2028 or U+2029 value prints unmasked | escalated | design choice: store rule or reader step
T2-M3 | M | row U tests only outcome null | fixed | 185ec237 adds hostile messages
T2-M4 | M | forged bytes-put with no fields stores undefined | fixed | 185ec237 refuses a non-string field
T2-M5 | M | no test of reader step boundaries | fixed | 185ec237 adds the tests
T2-M6 | M | no test of close, stop race, extra names | fixed | 185ec237 adds the tests
T2-M7 | M | deep result test accepts any outcome | fixed | 185ec237 states the exact outcome
T2-M8 | M | test timeout not above its waits | fixed | 185ec237 raises the timeouts
T2-M9 | M | lone surrogate value shows unmasked in lines | escalated | design choice: add form or refuse the value
