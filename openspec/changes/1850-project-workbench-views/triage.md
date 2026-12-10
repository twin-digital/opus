T1-M1 | M | double and in architecture README cell | fixed | sentence split by the sublead (text-only)
T2-I1 | I | step 12 waits sum above its timeout | fixed | fixer 1 and fixer 2 cut the limits
T2-I2 | I | new wait limits not measured, no guide run | escalated | needs the UI run; the gate runner runs the guide 5 times and checks the limits
T2-M1 | M | step 5 does not check the end of the wish process | deferred | follow-up: gate runner may add the check
T2-M2 | M | ledger line and header comment of the guide test | deferred | follow-up: out of scope (R-006), comment only
T2-I3 | I | step 12 sum was 140 s, not 130 s | fixed | VIEW_MS 6 s, sum 106 s
T2-I4 | I | connect() in step 12 had no limit | fixed | LINK_MS 5 s added
T2-M3 | M | stop limit of 6 s is not measured | deferred | follow-up: the gate runner measures the stop in the guide runs
