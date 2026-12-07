# Triage of #1271

T1-I1 | I | no test fails when byte removals precede asset removals | fixed | 51097306 adds the order test
T1-I2 | I | no test fails when the watch reads on bytes | fixed | 51097306 adds the watch test
T1-I3 | I | no test of a failed byte write before state.json | fixed | 51097306 adds the tests
T1-I4 | I | no test of a failed byte removal | fixed | 51097306 adds the test
T1-I5 | I | README says a hand edit is repaired in session | fixed | 51097306 corrects the README
T1-M1 | M | two tests wait a fixed 400 ms | fixed | 51097306 uses events
T1-M2 | M | two tests cannot fail for their rule | fixed | 51097306 changes the tests
T1-M3 | M | a poll and git commands with no limit | fixed | 51097306 uses events and limits
T1-M4 | M | no test of the listed name as write target | fixed | 51097306 adds the test
T1-M5 | M | no test that step 3a reads needed hashes only | fixed | 51097306 changes the test
T1-M6 | M | README write order and 3a text are wrong | fixed | 51097306 corrects the README
T2-M1 | M | no test of a wrong byte file with a hidden store | fixed | 90e7d958 adds the test
T2-M2 | M | no test of the order of the three byte sources | rejected | each source is hash checked, so the build output is the same
T2-M3 | M | build README is wrong for item images | fixed | 90e7d958 corrects the README
T3-M1 | M | three-renderers README omits the byte files | fixed | 05b54ec7, text only
T3-M2 | M | glossary storage subsystem entry omits the byte files | fixed | 05b54ec7, text only
T3-M3 | M | designer guide says bytes/ holds only images | fixed | 05b54ec7, text only
