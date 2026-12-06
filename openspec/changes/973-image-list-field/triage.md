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
