T1-I1 | I | modelHashes owner index untested (ownerIndex 0 survives) | fixed | test with owner at index 1; re-review found no fault
T1-M1 | M | held set filter for bytes hashes untested | fixed | test added; re-review found no fault
T2-I1 | I | no test for waiting of set-field for candidates in namedBy | fixed | two tests added; re-review found no fault
T2-M1 | M | scenarios pass with image-list branch of namedBy off | fixed | waits test added; kept-list scenario equals generic order
T2-M2 | M | ledger row fails prettier | fixed | prettier run on the ledger
T2-M3 | M | host-images test has no event hold point or own limits | fixed | event wait and own 5 s limits; Node 24 and 26 pass
T2-M4 | M | hash type check runs on hand-copied Values type | deferred | follow-up: same pattern as the asset-list check
T3-I1 | I | no storage test for image-list of an asset (assetValues mutant survives) | fixed | test added; re-review found no fault
T3-M1 | M | no test for one warning for each item with the same hash | fixed | test added; re-review found no fault
T4-I1 | I | no test for image-list in addField and addComponentType schemas | fixed | schema tests added; re-review found no fault
T4-M1 | M | no test of an image-list value in addEntity, addAsset, addComponent | fixed | schema tests added; re-review found no fault
T4-M2 | M | body of the guide section on image-list has no test | deferred | follow-up: only the table row is tested
T5-I1 | I | colour rules of the item text not held by tests | fixed | exact class-token checks; re-review found no fault
T5-I2 | I | missing item blob warning names relative state.json | fixed | absolute path in model-bytes.ts; tests added
T5-M1 | M | tabIndex on the li of an item passes the test | fixed | test checks the li too
T5-M2 | M | no test rejects a raw colour in the new row | deferred | follow-up: held by review only
T5-M3 | M | narrow column rule has only a screenshot check | deferred | follow-up: screenshot holds it
T5-M4 | M | imageStates prop not in design Interfaces | fixed | one clause added to design.md
T5-M5 | M | IMAGE-LIST label wraps and marker alignment | deferred | follow-up: visual polish, not in the spec
T5-M6 | M | .prettierignore line outside the file list | rejected | follows the view.gen.ts precedent; generator output fails prettier
T5-M7 | M | modes test lets removal of withImageList pass | fixed | exact line checks; each break fails
T5-M8 | M | guide step 3 does not exercise the store rule that names notes | deferred | follow-up: the schema refuses first
T5-M9 | M | guide step 1 passes without item hashes | deferred | follow-up: step 6 holds it with H3
T5-M10 | M | guide text differs from the real results | fixed | design.md test guide updated
T5-M11 | M | other warnings still name relative state.json | deferred | follow-up: spec requires absolute path only for the product folder
T5-M12 | M | two sentences of the test guide are unclear | fixed | reworded in design.md
