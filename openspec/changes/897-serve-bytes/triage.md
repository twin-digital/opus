T1-M1 | M | no test catches removal of the destroyed-response guards | deferred | follow-up not needed (audit by the lead)
T1-M2 | M | respond runs inside the try of the source loop | deferred | follow-up: the final fix wave of #897 fixes it
T1-M3 | M | import walk misses a dynamic import of image-size | deferred | follow-up not needed (audit by the lead)
T2-M1 | M | RemotePort export is out of alphabetical order in index.ts | deferred | follow-up not needed (audit by the lead)
T3-M1 | M | Godot uri_encode and encodeURIComponent differ for !'()* | deferred | follow-up not needed (audit by the lead)
T3-M2 | M | Godot run ends with ObjectDB leak warnings, origin unchecked | deferred | follow-up not needed: the base run has the same leaks (26 ObjectDB, 3 resources)
T4-I1 | I | spec label edited and architecture label shortened against design | fixed | spec restored, full label in the component diagram; T4-I5 fixes the cut
T4-I2 | I | limit test misses a smaller queue | fixed | test checks only request 261 errors; re-review clean
T4-I3 | I | readBytes that throws is untested | fixed | test added; re-review clean
T4-I4 | I | readBytes with no bytes untested with a real child | fixed | test added; re-review clean
T4-M1 | M | README names a field that does not exist | fixed | README corrected
T4-M2 | M | permission test reads /proc cmdline, Linux only | deferred | follow-up: the final fix wave of #897 fixes it
T4-M3 | M | assertion that cannot fail | fixed | replaced by exact answer checks
T4-M4 | M | report lacks 4.2 break evidence and full runs | deferred | follow-up not needed (audit by the lead)
T4-I5 | I | label boxes cut at the edge in four SVG files | fixed | labels wrapped, render.mjs fails within 4 units of an edge; lead viewed both diagrams
T4-I6 | I | bytes that cannot be encoded cause an unhandled rejection | fixed | error answer, test red first
T4-M5 | M | the middle catch of the read chain is redundant | deferred | follow-up: the final fix wave of #897 removes it
T4-M6 | M | fallback of answer for a message that cannot be serialized is untested | deferred | follow-up not needed: a test needs about 400 MB
T5-I1 | I | render.mjs fails prettier check after the new rel | fixed | Prettier run; re-review clean
T5-M1 | M | SVG style test loads an img so the CSP never applies | fixed | test opens the SVG as a page; CSP break fails it
T5-M2 | M | 9b nextWrite resolves on a write of any store | fixed | filter on store product
T5-M3 | M | guide test clients leak when a wait times out | fixed | cleanup on a timed-out wait
T5-M4 | M | Vite row lost product views and passes the links | fixed | full row text restored, box taller, both themes viewed
T5-M5 | M | workbench-app README names the change in permanent docs | fixed | text removed
T5-M6 | M | removing only sandbox from the CSP leaves all tests green | deferred | follow-up (lead decides): default-src none already blocks the script
T6-I1 | I | test timeout of 5000 ms is below the fetch limits of 10000 ms | fixed | testTimeout 60000 set; re-review clean
T6-M1 | M | wider label sits 2 units from its neighbour in the container diagram | fixed | label wrapped to three lines, gap about 9 units, both themes viewed
T6-M2 | M | vite.config.d proxy key change is outside the file list and unpinned by a test | deferred | follow-up (lead decides): the change is correct and needed, 13 tests failed before it
T6-M3 | M | no test shows an asset file wins over bytesFolder | rejected | both files hold the same bytes, so the order cannot show in a result
T7-I1 | I | card rows do not name the bytes | fixed | rows and README name the bytes; both themes viewed; re-review clean
T7-I2 | I | restart test timeout below the sum of its waits | fixed | timeout raised to 90 s
T7-M1 | M | hash check in writeByteFiles has no test | fixed | redundant check removed, tests pass
T7-M2 | M | read error of a byte file gives a raw error | fixed | BuildError line, test red first
T7-M3 | M | afterEach hook timeout below the stop waits | fixed | hook timeout 60 s
T7-M6 | M | design.md still describes the removed readVerified loop | fixed | design.md corrected in step 8.5 of Task 8
T8-M1 | M | guide tests set a timeout above the 150 s ceiling | fixed | timeouts 100 s and 115 s, request limit 1500 ms
T8-M2 | M | pid of the play test can be NaN and the check passes | fixed | finite pid asserted, break shown
T8-M3 | M | guide step 8 after step 6 has no automated test | deferred | follow-up (lead decides): the hand run covers the full sequence, the test file states its variant
