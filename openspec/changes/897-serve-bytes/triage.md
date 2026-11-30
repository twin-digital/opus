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
