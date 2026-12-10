T1-I1 | I | the abort of a looping child ran on a fixed 200 ms timer | fixed | abort on the pid line of the child
T1-M1 | M | the fork import sat out of group | fixed | moved into the node: group
T1-I2 | I | the pid was recorded after assertions that can fail | fixed | pid recorded in onLine before the abort
T2-I1 | I | no failing run before code for the watch test | escalated | history cannot be redone; three break checks in the implementer report show the tests fail
T2-I2 | I | relativeText kept the folder before a colon | fixed | ABSOLUTE_PATH stops before a colon; re-review 0 findings
T2-M1 | M | unreadable-folder test used toContain | fixed | asserts the whole text
T2-M2 | M | real-check test left the watch open on early failure | fixed | open set right after the start
T2-M3 | M | a rejecting check left first unresolved | fixed | run() catches and gives a load failure
T2-M4 | M | onWatchError is not in the design interfaces | deferred | follow-up: list it in D1 Interfaces
