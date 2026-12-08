T1-M1 | M | in-flight request continues after the handler settles | deferred | follow-up: design choice for the lead, spec forbids only new calls
T1-M2 | M | thrown value code can send a request after settle | fixed | ddcb74a2e
T1-M3 | M | signal null throws synchronously | fixed | ddcb74a2e
T1-M4 | M | test cleanup with empty folder can kill user processes | fixed | ddcb74a2e
T1-M5 | M | one failed close skips the other closes | fixed | ddcb74a2e
T1-M6 | M | scenario names Node.js 24 types, test uses 26 | deferred | follow-up: spec text; a probe with the 24 types passes
T1-M7 | M | process test does not count requests | fixed | ddcb74a2e
T1-M8 | M | changeset omits some dependents | fixed | .changeset/1365-04-dependents.md of the gate runner
T1-M9 | M | microtask queued before return can send a request | deferred | follow-up: equal to an unawaited call; lead can reword the spec
T2-M1 | M | global fetch in a .js helper file passes the check | deferred | follow-up: design choice for the lead; the check reads no JS types
T2-M2 | M | a user member named fetch gets the global fetch text | deferred | follow-up: the code agrees with D3; a change of D3 is for the lead
T2-M3 | M | no test shows that the view check is unchanged | fixed | ca3dafe44
T3-M1 | M | guide names the Examples task, fixtures differ | fixed | 14f1fbaae
T3-M2 | M | log entry limit below 3 times expected | fixed | 14f1fbaae
T3-M3 | M | a start that passes its limit is not closed | fixed | 14f1fbaae
T3-M4 | M | a failed stop skips the service close | fixed | 14f1fbaae
T3-M5 | M | new sentence splits the call list of step 2 | fixed | 634079095, text only
