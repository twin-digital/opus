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
