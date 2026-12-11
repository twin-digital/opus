T2-I1 | I | AC 8 reads scroll before the click scrolls the page | fixed | fix 2e24778f8, re-review ok
T2-I2 | I | AC 8 test needs a page scroll that may not exist | fixed | fix 2e24778f8 and 45b90796b, re-review ok
T2-I3 | I | AC 8 test no longer guards the page half | fixed | fix 45b90796b, re-review2 ok
T2-M1 | M | doc comment says follow time not measured yet | fixed | comment text changed in 2e24778f8
T2-M2 | M | Tab test presses twice, scenario says next Tab | deferred | follow-up, logged in minor-log; product A has two buttons
T2-M3 | M | Run test starts Run with Ctrl+P, not a press | deferred | follow-up, logged in minor-log; a click moves the focus
T2-M4 | M | README says each test restores RunnerA.tsx | fixed | README text changed in 2e24778f8
T2-M5 | M | product B test repeats the restore check | deferred | follow-up, logged in minor-log; harmless
T2-M6 | M | measured follow time missing in doc comment | deferred | follow-up, logged in minor-log; needs the UI run of the gate
