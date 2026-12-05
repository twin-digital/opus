T1-M1 | M | core README names no asset-list in the requires text of asset | deferred | follow-up #1244
T1-M2 | M | core README parenthesis "no entity (asset) has" is not ASD-STE100 | deferred | follow-up #1244
T1-M3 | M | no test that enabled leaves the requires rule of an asset-list item | deferred | follow-up #1244
T2-I1 | I | no failing test for the wait of an asset-list value in productChanges | fixed | test added (ruling A3); re-review T2: 0 findings
T2-I2 | I | construct-manager scenario says clear-field for a removed owner, code gives none | fixed | scenario text changed (ruling A2); re-review T2: 0 findings
T2-M1 | M | the ts-expect-error check of frames runs on a stub Values | deferred | follow-up #1244
T3-I1 | I | model-contract.md says eight field types, the table has nine | fixed | text and count test added; re-review 0 findings
T3-I2 | I | query test with a one-item list cannot tell one use per list from one per item | fixed | list of two assets in the test; re-review 0 findings
T3-M1 | M | requires sentence of model-contract.md has no pinning test | fixed | test added
T3-M2 | M | requires description in schemas.ts has no pinning test | fixed | test added
T4-I1 | I | focus after Remove tested for the first item only | fixed | tests for middle and last item; re-review 0 findings
T4-I2 | I | no ProductPanel test tells the model of the panel from the other model | fixed | two-model test; re-review 0 findings
T4-M1 | M | list with a repeated ID has a duplicate React key | fixed | key holds the index; test added
T4-M2 | M | e2e test guesses the model folder by the newest creation time | deferred | follow-up #1246
T4-M3 | M | step 11 check of the third item can pass early | fixed | check moved after the hold point
T4-I3 | I | test timeout 468 s far from the sum of the wait limits | fixed | WAIT 4 s, timeout 216 s; re-review 2 passes
T4-M4 | M | several waits of the e2e spec had no own limit | fixed | within helper and timeout options
T4-M5 | M | a timed-out connect leaves its WebSocket open | deferred | follow-up #1246
T4-M6 | M | evaluate calls in expect.poll have no own timeout, the poll bounds them | deferred | follow-up #1246
T5-I1 | I | step 3 used a made-up asset ID, not a real product asset | fixed | real product asset in the test; re-review found it closed
T5-M1 | M | the state.json check of step 3 compared at once | fixed | compared after the accepted removal of step 4
T5-M2 | M | the limit comment of step 7 summed 80 s, real sum 85 s | fixed | comments and timeout corrected
T5-M3 | M | a check of the log length that always holds | fixed | check removed
T5-M4 | M | step 5 limit comment summed 120 s, real sum 125 s | fixed | comment corrected
T5-M5 | M | step 3 and 4 limit comment listed a wait that does not exist | fixed | comment corrected
