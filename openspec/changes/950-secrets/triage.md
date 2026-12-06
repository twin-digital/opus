T1-M1 | M | types.test.ts changed but not in the file list of Task 1 | rejected | plan gap only; the implementer report names the file and the test is needed
T2-I1 | I | guard of a test start throws a text that differs from the spec | fixed | text and full-text test changed; re-reviewed in run 3
T2-I2 | I | entity card Secret lacks field value required by spec | fixed | ruling D1: spec and README changed, the card keeps the key only; re-reviewed
T2-I3 | I | chip overlaps the top-row cards in the workbench process SVG | fixed | lane at y 42; both themes looked at
T2-M1 | M | modes skipIf has no reason text | fixed | comment with the reason added
T2-M2 | M | e2e-server.ts sets no secrets file | deferred | follow-up in Task 3 (3.3 e2e modes)
T2-M3 | M | alt text and desc name the field value | fixed | alt text and desc name the primary key only
T3-C1 | C | stray regenerated AppBar.view.gen.ts breaks tsc, eslint, view-types test | escalated | lead ruling D6 applied: file restored (35b8a5ca); re-reviewed (run 5), tsc, eslint and test pass
T3-I1 | I | docs quote an error that no code of this change emits | fixed | ruling D7: quote removed from concepts.md and designer-guide.md; rest is T3-I3
T3-M1 | M | Escape closes the replace form only from the password field | fixed | ruling D8: handler on the form; test fails with the code broken
T3-M2 | M | status region empty:hidden may not be announced | fixed | ruling D8: region stays in the page (sr-only when empty); test added
T3-M3 | M | glossary order puts Secret before Script | fixed | ruling D8: order corrected
T3-M4 | M | narrow test of type panel has no missing-key form | fixed | ruling D8: narrow test added to secrets.guide.spec.ts
T3-M5 | M | Settings lane 4 px from the boundary line in the diagram | fixed | ruling D8: lane moved, boundary widened; SVGs looked at in both themes
T3-M6 | M | specimen path differs from the path of the designer guide | fixed | ruling D8: specimens use the default path of the code
T3-M7 | M | no Tab-order test of the Settings panel | fixed | ruling D8: test added; fails with the order broken
T3-I2 | I | narrow type-panel style-guide test counts 4 dt rows | fixed | rows found by text; re-reviewed in run 5
T3-I3 | I | docs say a product build reads the secret store | fixed | sentences removed; task 3.5 text changed; re-reviewed
T3-M8 | M | narrow Settings test passes with a 500 px form | fixed | test asserts the form stays in the panel; re-reviewed
T3-I4 | I | concepts.md says the store is read at start; code reads on request | fixed | text-only: sentence removed; needs no re-review
