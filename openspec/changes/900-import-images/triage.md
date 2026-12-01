T1-I1 | I | new style-guide check written after code, no failing run | fixed | fixer broke the specimens twice and showed the failing runs
T1-I2 | I | dark screenshot not looked at in full size | fixed | fixer looked at both changed images and named them
T1-M1 | M | README FieldRow line omits the asset select | fixed | line corrected
T1-M2 | M | no failing run for ProductPanel and EntityInspector tests | fixed | fixer broke the code, one test strengthened
T3-M1 | M | layout checks written after code, no break-on-purpose run | fixed | breaks of order, width, and zero text each fail the style-guide and product tests; no gap check exists
T4-I1 | I | container label differs from the spec scenarios | fixed | render.mjs layout changed, label exact, check passes
T4-I2 | I | route tests set no test timeout above the sum of waits | fixed | vi.setConfig with timeouts and header sums
T4-M1 | M | setImmediate delay used as a wait | fixed | replaced by a promise event, break run shown
T4-M2 | M | Vite card lacks the bytes paths, arrow crosses 3 lanes | deferred | follow-up issue #1064, layout has no room, table row names the paths
T5-I1 | I | browser tests written after code, no break-on-purpose run | fixed | fixer broke the code 10 times, every browser test fails under a break
T5-M1 | M | single-line doc comments | fixed | 33 comments made multi-line
T5-M2 | M | no failing run for ProductTool.import tests | fixed | 11 breaks shown, two weak tests strengthened
T5-I2 | I | rewind test of ProductTool.import has no failing run | fixed | break of use-part.ts shows the failing run (M12), re-review 0
T5-M3 | M | header sum of import-files guide below worst case of step 5 | fixed | each test has its own limit above its sum of waits (step 5: 23 waits, 230 s, limit 270 s); tables in the headers
T5-M4 | M | unit break log lacked lines for M1 to M5, M7 to M10 | fixed | all breaks rerun and logged
T6-I1 | I | rewind assertions have no failing run | fixed | breaks K1 to K3 shown, one weak assertion dropped, re-review 0
T6-M1 | M | multi-line // file headers | fixed | headers are multi-line doc comments
T6-M2 | M | instant toHaveCount(0) on page 2 cannot catch a late line | fixed | check runs after the page 2 asset shows, break shown
T7-M1 | M | glossary entry Assets section out of alphabetical order | fixed | entry moved, one-file diff checked by the sublead, no re-review
F-I1 | I | guide step 8 says no reload | fixed | design.md says the page reloads by itself; no spec requirement says no reload for step 8
F-I2 | I | no test fails when a default limit changes | fixed | import-bytes.defaults.test.ts and the 60 s test in upload.test.ts fail under the four breaks
F-M1 | M | overlay stays after a handled drop | fixed | capture listener of drop hides the overlay, tests for preventDefault and stopPropagation
F-M2 | M | three behaviors with no failing test | fixed | tests for no product, skipped +=, and the log line of start.ts
F-M2b | M | release of the body (`chunks = []`, `request.pause()`) has no test | accepted survivor | the result is the same, only the memory differs
F-M3 | M | README incomplete | fixed | project import, four components, ProductPanel props
F-M4 | M | one-file check of step 5 reads at once | fixed | own bytes, expect.poll after each round
F-M5 | M | image-size accepts a wrong first byte | deferred | follow-up issue #1062
F-M6 | M | cut of test:ui leaves e2e-server | deferred | follow-up issue #1063
A-I1 | I | T3-M1 deferred against the rule | fixed | see T3-M1
A-I2 | I | test limits below sums of waits | fixed | per-test limits in import-files, assets, bytes.guide; import.guide test 1 is split at the rewind (steps 3 to 3d, steps 4 and 4a), and one deadline bounds each group of waits that follow one event; the file limit of assets.spec.ts (120 s) covers the hook beforeEach, and the hooks afterAll of assets.spec.ts and bytes.guide.spec.ts set 60 s (R-I1, R-M1); no test limit passes 340 s
A-I3 | I | design.md step 8 text is false | fixed | see F-I1
A-I4 | I | asset list tests have no failing run | fixed | breaks of uses text, header count, and wrap each fail
A-I5 | I | two limits tests have no failing run | fixed | breaks of the Content-Length check and of the chunk check each fail
A-I6 | I | changed components images not looked at | fixed | style-guide project passes (178 tests); the narrow images were first not looked at; the re-review looked at them, in light and in dark
A-M1 | M | setImmediate in import-http.ts | fixed | the close wait uses the close event and microtasks; no break shows a failure (race)
A-M2 | M | follow-up issues have no number | fixed | #1062, #1063, #1064 in this file
A-M3 | M | single-line doc comments and // headers | fixed | comments that this change added are multi-line
A-M4 | M | no re-review of ee98ef02 | no code | the scoped re-review reads it
A-M5 | M | three document statements | fixed | glossary, concepts, designer-guide corrected
A-M6 | M | loading specimen is a div | fixed | real Thumbnail with initial held; break of the loading class fails the style-guide test
A-M7 | M | older start tests not run on Node.js 26 | fixed | the older start tests (132), the import tests (52), and the browser projects product, run, import, and bytes pass on Node.js 26; the first run of the browser projects had 1 failure of 58 (the server filter), and the run after the fix passed
R-I1 | I | hook beforeEach of assets.spec.ts has the default limit of 30 s | fixed | file limit of 120 s; a hook of 32 s passes with it and fails without it
R-M1 | M | hooks afterAll of assets.spec.ts and bytes.guide.spec.ts have the project limit | fixed | test.setTimeout(60_000) in each hook; a hook of 32 s passes with it and fails without it
R-M2 | M | import.guide test 2 has no wait for the asset file before the rewind | fixed | poll of the file after the import; the removal check fails when the removal is off
R-M3 | M | no test of the rewind after a hand edit of the imported asset | fixed | test 2 edits the imported asset (H1) before the rewind; limit 340 s
R-M4 | M | style-guide check of the loading specimen passes with no img | fixed | toHaveCount(1) before toBeHidden; the specimen as a div fails at that line
R-M5 | M | import-http ended waits for two microtask hops that no test needs | fixed | ended removed, tests use closed
R-M6 | M | doc of use-file-drop names two flags | fixed | Each drop hides the overlay, also when a view handles it
R-M7 | M | header counts of the guide tests | fixed | import.guide 28 and 24 waits, import-files step 5 23, start.import.guide 1 fetch
R-M8 | M | designer-guide and glossary Asset disagree with concepts | fixed | exception for equal bytes; the glossary says where an asset comes from
R-M9 | M | triage text of A-I2, A-I6, A-M7 not true | fixed | the three lines corrected
S-1 | M | start.ts passes limits maxBytes 100 and no test reads the limits of the real start | accepted survivor | no finding; the limits are the options of the plugin that the unit tests read
S-2 | M | start.ts source with no product check | accepted survivor | equivalent: the route gives the same answer
