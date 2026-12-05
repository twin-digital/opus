T1-M1 | M | refusal texts invented, spec names none | deferred | follow-up (lead to file an issue to name them in the spec)
T1-M2 | M | no test pins payload.wish check and agent/ skip in changedTargets | deferred | follow-up (lead to file an issue)
T2-I1 | I | abort during a run had no test | fixed | test aborts after the hold event; fails without the listener
T2-I2 | I | no test guards no-shell spawn | fixed | metachar name test; fails with shell: true
T2-I3 | I | hang and abort tests lacked hold points | fixed | socket event waits, 5 s limit
T2-M1 | M | version with no time entry counts as old | deferred | follow-up (lead to file an issue; design D2 is silent)
T2-M2 | M | dark component diagram not seen as image | deferred | follow-up (lead to look at the two new arrows)
T2-M3 | M | afterEach kills only the grandchild pid | deferred | follow-up (lead to file an issue)
T3-I1 | I | join condition range/side untested | fixed | it.each test; fails without range or side
T3-I2 | I | session close during addPackage install untested | fixed | test; fails without the closed branch
T3-I3 | I | single-line doc comments | fixed | 63 comments made multi-line
T3-I4 | I | prettier fails on architecture README table | fixed | prettier --write, format only
T3-M1 | M | removePackage waits 360 s with no pending result | deferred | follow-up (lead: spec says it waits as addPackage does)
T3-M2 | M | isStillOpen branch is dead logic | deferred | follow-up (lead to file an issue)
T3-M3 | M | comment points to design step numbers | fixed | comment reworded
T3-M4 | M | two parallel joins may both send packages/add | deferred | follow-up (lead to file an issue)
T3-M5 | M | types file read in full before the cut | deferred | follow-up (lead to file an issue)
