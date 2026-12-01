T1-I1 | I | new style-guide check written after code, no failing run | fixed | fixer broke the specimens twice and showed the failing runs
T1-I2 | I | dark screenshot not looked at in full size | fixed | fixer looked at both changed images and named them
T1-M1 | M | README FieldRow line omits the asset select | fixed | line corrected
T1-M2 | M | no failing run for ProductPanel and EntityInspector tests | fixed | fixer broke the code, one test strengthened
T3-M1 | M | layout checks written after code, no break-on-purpose run | deferred | follow-up: the lead files the issue, the checks pass and assert the final layout
T4-I1 | I | container label differs from the spec scenarios | fixed | render.mjs layout changed, label exact, check passes
T4-I2 | I | route tests set no test timeout above the sum of waits | fixed | vi.setConfig with timeouts and header sums
T4-M1 | M | setImmediate delay used as a wait | fixed | replaced by a promise event, break run shown
T4-M2 | M | Vite card lacks the bytes paths, arrow crosses 3 lanes | deferred | follow-up: the lead files the issue, layout has no room, table row names the paths
T5-I1 | I | browser tests written after code, no break-on-purpose run | fixed | fixer broke the code 10 times, every browser test fails under a break
T5-M1 | M | single-line doc comments | fixed | 33 comments made multi-line
T5-M2 | M | no failing run for ProductTool.import tests | fixed | 11 breaks shown, two weak tests strengthened
T5-I2 | I | rewind test of ProductTool.import has no failing run | fixed | break of use-part.ts shows the failing run (M12), re-review 0
T5-M3 | M | header sum of import-files guide below worst case of step 5 | fixed | header now 120 s, limit 150 s
T5-M4 | M | unit break log lacked lines for M1 to M5, M7 to M10 | fixed | all breaks rerun and logged
T6-I1 | I | rewind assertions have no failing run | fixed | breaks K1 to K3 shown, one weak assertion dropped, re-review 0
T6-M1 | M | multi-line // file headers | fixed | headers are multi-line doc comments
T6-M2 | M | instant toHaveCount(0) on page 2 cannot catch a late line | fixed | check runs after the page 2 asset shows, break shown
T7-M1 | M | glossary entry Assets section out of alphabetical order | fixed | entry moved, one-file diff checked by the sublead, no re-review
