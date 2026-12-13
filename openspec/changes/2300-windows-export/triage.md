T1-I1 | I | read error on a release entry is uncaught | fixed | d71500a08, re-reviewed
T1-M1 | M | removal of a damaged cache file is untested | deferred | follow-up, in the minor log
T1-M2 | M | failed zip write leaves release file open | deferred | follow-up, in the minor log
T1-M3 | M | peak memory is about 1.3 GB | deferred | follow-up, in the minor log
T1-M4 | M | secret test uses no declared secret | deferred | follow-up, in the minor log
T1-M5 | M | old zip inside build goes into new zip | deferred | follow-up, in the minor log
T1-M6 | M | alt text of package view is stale | deferred | follow-up, in the minor log
T1-M7 | M | failed close of release file is uncaught | deferred | follow-up, in the minor log
T2-M1 | M | no test for end read at exit | deferred | follow-up, in the minor log
T2-M2 | M | no test for log flush at quit | deferred | follow-up, in the minor log
T2-M3 | M | logs folder fault leaves invisible process | deferred | follow-up, in the minor log
T2-M4 | M | game.log stream error has no handler | deferred | follow-up, in the minor log
T2-M5 | M | two waits in launch test lack a limit | deferred | follow-up, in the minor log
T2-M6 | M | design D4 does not match launch.mjs stop | deferred | follow-up, in the minor log
T3-I1 | I | installed launcher does not forward export | fixed | cfe0bdaf3, re-reviewed
T3-I2 | I | docs-check fails after the new container | fixed | cfe0bdaf3, re-reviewed
T3-M1 | M | CLAUDE.md command line omits export | fixed | cfe0bdaf3, re-reviewed
T3-M2 | M | interrupted download leaves partial in cache | deferred | follow-up, in the minor log
T3-M3 | M | old zip inside build goes into new zip | deferred | follow-up, in the minor log
T3-M4 | M | architecture README omits launcher export | fixed | bac2b0dd9, with T4-I3
T4-I1 | I | containers view is false for an export | fixed | 05da5766f, re-reviewed
T4-I2 | I | spec line of unloadable script is wrong | escalated | a spec change, needs a ruling before the archive
T4-I3 | I | command process row omits export | fixed | bac2b0dd9, text-only fix
T4-M1 | M | test timeout lacks the margin | deferred | follow-up, in the minor log
T4-M2 | M | held stub can hang the afterEach | deferred | follow-up, in the minor log
T4-M3 | M | no test that close waits for export | deferred | follow-up, in the minor log
T4-M4 | M | export can start during a stop | deferred | follow-up, in the minor log
T4-M5 | M | no Reads arrow to product build | deferred | follow-up, in the minor log
T4-M6 | M | component view omits export runner | deferred | follow-up, in the minor log
T5-C1 | C | project-export is in no CI UI part | escalated | ci.yaml needs owner permission, stop for the lead
T5-I1 | I | UI_MAP has no project-export entry | escalated | depends on the T5-C1 ruling, in flow-scripts
T5-I2 | I | design step 3.3 broken.ts cannot fail | escalated | a design change, needs a ruling
T5-M1 | M | yauzl pinned a third time | deferred | follow-up, in the minor log
T5-M2 | M | some guide spec waits lack a limit | deferred | follow-up, in the minor log
