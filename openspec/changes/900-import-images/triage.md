T1-I1 | I | new style-guide check written after code, no failing run | fixed | fixer broke the specimens twice and showed the failing runs
T1-I2 | I | dark screenshot not looked at in full size | fixed | fixer looked at both changed images and named them
T1-M1 | M | README FieldRow line omits the asset select | fixed | line corrected
T1-M2 | M | no failing run for ProductPanel and EntityInspector tests | fixed | fixer broke the code, one test strengthened
T3-M1 | M | layout checks written after code, no break-on-purpose run | deferred | follow-up: the lead files the issue, the checks pass and assert the final layout
T4-I1 | I | container label differs from the spec scenarios | fixed | render.mjs layout changed, label exact, check passes
T4-I2 | I | route tests set no test timeout above the sum of waits | fixed | vi.setConfig with timeouts and header sums
T4-M1 | M | setImmediate delay used as a wait | fixed | replaced by a promise event, break run shown
T4-M2 | M | Vite card lacks the bytes paths, arrow crosses 3 lanes | deferred | follow-up: the lead files the issue, layout has no room, table row names the paths
