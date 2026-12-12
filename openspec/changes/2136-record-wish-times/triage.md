T1-I1 | I | no five-run result lines for attach.test.ts | fixed | five runs passed, in the fix commit
T1-M1 | M | attach test did not check running reports hold no turn or usage | fixed | test now checks the running entry
T1-M2 | M | first red run was a missing dist, not an assertion | deferred | follow-up: logged by the reviewer with minor-log.mjs
T2-I1 | I | no test for a throwing call giving an ok false row | fixed | test added, break check shown
T2-M1 | M | queue-wait scenario not tested at tool level | deferred | follow-up: logged by the reviewer
T2-M2 | M | no view tool timed in tests | deferred | follow-up: logged by the reviewer
T3-M1 | M | turn atMs kept as a fraction, D3 says whole ms | deferred | follow-up: logged by the reviewer
T4-M1 | M | hand edit test has no hold at the code storage write | deferred | follow-up: logged by the reviewer
T5-I1 | I | note said later writes under 60 ms, first writeView took 366 to 412 ms | fixed | note corrected from the result file
T5-I2 | I | note claimed tools and checks explain the 446 s | fixed | claim is now a lower bound of a fixture run
T5-I3 | I | signal path of bench-wish.ts not tested | fixed | test with a hold point; break check shown
T5-M1 | M | no failing run before code for bench-wish test | deferred | follow-up: logged by the reviewer
T5-M2 | M | note names a commit with no bench case | deferred | follow-up: logged by the reviewer
T5-M3 | M | EXIT_MS shorter than the sum of the waits | deferred | follow-up: logged by the reviewer
T5-M4 | M | design D6 write order had 15 and 7 writes | fixed | last token changed to V2
T5-M5 | M | fix report shows no failing line of new test | deferred | follow-up: logged by the reviewer
T5-M6 | M | test title claims more than it guards | deferred | follow-up: logged by the reviewer
T5-M7 | M | test-only hold variable not in option docs | deferred | follow-up: logged by the reviewer
