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
