T1-I1 | I | grey PNG of depth 1, 2, 4 bits misread | fixed | readPng unpacks and scales samples; test added, re-review clean
T1-M1 | M | readPng ignores tRNS colour keys on grey and RGB | deferred | follow-up in the minor log (R-042)
T1-M2 | M | no test for grey PNG under 8 bits | deferred | follow-up in the minor log (R-042); the T1 fix test covers it
T2-I1 | I | missing slot failed palette and grid floors too | fixed | only size floor fails; test fixed, re-review clean
T2-M1 | M | blend tests miss the 1.05 and 0.02 bounds | deferred | follow-up in the minor log (R-042)
T2-M2 | M | failing run is a missing module, not assertions | deferred | follow-up in the minor log (R-042)
T3-I1 | I | missing sprite earned full palette and grid weight in h | fixed | scores 0 for each h part; test added, re-review clean
T3-M1 | M | silhouette Math.max spread can throw RangeError on huge input | deferred | follow-up in the minor log (R-042)
T4-M1 | M | unwritable --out ends in a stack trace, not one line | deferred | follow-up in the minor log (R-042)
T4-M2 | M | input.sha256 keyed by basename can lose a hash | deferred | follow-up in the minor log (R-042)
T5-I1 | I | timeout test flaky under load, 100 ms limit | fixed | limit 1500 ms, stop 300 ms; re-review clean
T5-M1 | M | scoring runs before the no-pairwise check | deferred | follow-up in the minor log (R-042); Task 6 replaces it
T5-M2 | M | cleanup assertion reads the wrong folder | deferred | follow-up in the minor log (R-042)
T5-M3 | M | fake needs dist, no guard in runner test | deferred | follow-up in the minor log (R-042)
T5-M4 | M | prompt carries more brief fields than the spec | deferred | follow-up in the minor log (R-042)
T6-I1 | I | pairwise rating test limit under 3x run time | fixed | own limits 60 s and 48 s; re-review clean
T6-M1 | M | five run results given with no duration or log | deferred | follow-up in the minor log (R-042)
T6-M2 | M | pairwise makes 10 or more serial model calls, no note | deferred | follow-up in the minor log (R-042)
T7-I1 | I | fake q does not fall strictly over levels 0 to 4 | escalated | plan fault in D13 and the Task 6 ladder; test asserts only 0>1, 1>3, 2>3; lead decides
T7-I2 | I | random pick on equal q has no test | fixed | two tests added; re-review clean; D13 and Examples wording goes to the lead
T7-M1 | M | step 8 says samples 2 and 25 s | deferred | follow-up in the minor log (R-042)
T7-M2 | M | Examples compare line decimals differ from spec | deferred | follow-up in the minor log (R-042)
T7-M3 | M | null total counts 0 and repeats 1 gives minDiff 0 | deferred | follow-up in the minor log (R-042)
T7-M4 | M | no failing run for the fake test | deferred | follow-up in the minor log (R-042)
T7-M5 | M | health summary line outside D14, duplicate helper | deferred | follow-up in the minor log (R-042)
