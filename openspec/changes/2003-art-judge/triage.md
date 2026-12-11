T1-I1 | I | grey PNG of depth 1, 2, 4 bits misread | fixed | readPng unpacks and scales samples; test added, re-review clean
T1-M1 | M | readPng ignores tRNS colour keys on grey and RGB | deferred | follow-up in the minor log (R-042)
T1-M2 | M | no test for grey PNG under 8 bits | deferred | follow-up in the minor log (R-042); the T1 fix test covers it
