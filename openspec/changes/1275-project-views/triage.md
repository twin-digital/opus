T1-I1 | I | symlink test does not pin real path in fs.allow | fixed | test requests the real path; fails when realpathSync is removed
T1-I2 | I | save helper limit under 3x the expected time | fixed | each attempt waits 6 s; sum 18 s under the 90 s timeout
T1-M1 | M | order test passes with no sort | fixed | readdirSync mock gives reverse order; fails without sort
T1-M2 | M | no test for a product sidecar change reload | fixed | new test; fails without the change handler
T1-M3 | M | afterEach close limit 15 s above the 10 s hook timeout | fixed | hook timeout set to 2 x CLOSE_MS
