T2-M1 | M | smooth paragraph sits before accept paragraph, D2 says after | fixed | text-only move of the paragraph, tests pass
T3-I1 | I | subscribe during a running blend requests no frame | fixed | syncFrames added; 3 tests; re-review found 0
T3-M1 | M | no test for subscribe after read or close | fixed | 3 tests added in the fix
T4-I1 | I | concepts.md fails prettier check | fixed | prettier --write; re-review found 0
T4-M1 | M | assets test assertion always true | fixed | exact count assertion
T4-M2 | M | some spec scenarios lack Renderer-level tests | fixed | 8 tests added
T5-M1 | M | UI test lacks more motion samples than ticks | fixed | assertion added, type check passes
T5-M2 | M | one waiting frame start gives one sample for two frames | deferred | follow-up, the lead agent opens the issue; no effect on the limits
T5-M3 | M | README says frame time, omits tick-commit sampling | fixed | text-only change
T5-M4 | M | createFrameStarts and frameLine lack JSDoc and test | deferred | follow-up, the lead agent opens the issue
T7-I1 | I | step 2 reader reads tick text absent at start (NaN) | fixed | reader counts tick changes; re-review found no new I1
T7-I2 | I | step 7 poll true at once, ball not moved before Stop | fixed | poll waits for x different from the edit value
T7-M1 | M | step 6 hand-edit wait has no stated margin | fixed | expected time stated, limit 3x and 6x
T7-M2 | M | boxes 7.1 and 7.3 ticked without browser runs | deferred | follow-up, the gate runner does the failing run and the five runs
T7-I3 | I | edit value 150 can equal the paused x by chance | fixed | edit value chosen to differ from the paused x; re-review found 0 faults
T7-M3 | M | boxes 7.1 and 7.3 still ticked without browser runs | deferred | follow-up, same as T7-M2
T7-M4 | M | boxes 7.1 and 7.3 still ticked, repeat of M3 | deferred | follow-up, same as T7-M2
T8-I1 | I | step 9 cannot fail when a blend starts at a restart | fixed | claim removed, comment names the unit tests that cover it
T8-I2 | I | restart limit 15 s too near the expected time | fixed | limit 30 s, test timeout 300 s
T8-M1 | M | strict rise fails if the ball turns at 300 | fixed | FAR 15, assertion removed
T8-M2 | M | redundant count condition in expectSmooth | fixed | condition removed
T8-M3 | M | test title claims a no-blend check that is gone | fixed | title and comment renamed, text-only
T8-M4 | M | stale comment on step 8 | fixed | comment changed, text-only
T6-I1 | I | limit 3 fail hides a case with no motion sample, exit code 0 | fixed | reason kept on fail, exit code 1; 2 tests
T6-I2 | I | held line of #676 names limit 2 when limit 1 not valid | fixed | reason passed by item; test
T6-I3 | I | report text says median 95th percentile for the kept frame run | fixed | text-only change
T6-M1 | M | keptValue adds two MAX_VALUE, gives Infinity and NaN | fixed | finite NO_SAMPLE constant
T6-M2 | M | limit 3 compares unrounded p95 with 2 | fixed | test for 2.004 added
T6-M3 | M | no test of fail with no motion case | fixed | test added with I1
