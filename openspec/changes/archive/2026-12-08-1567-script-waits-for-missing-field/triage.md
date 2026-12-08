T1-I1 | I | rewind test of `waiting` cannot fail | fixed | b71cc3abd, re-review passed
T1-M1 | M | no test of `onWait` for a wait of `update/start` | fixed | test added in b71cc3abd
T1-M2 | M | no test of a call for a restored wait | fixed | test added in b71cc3abd
T1-M3 | M | docs omit that the method misses `update/start` waits | fixed | README and doc comment in b71cc3abd
T2-M1 | M | `script-api.md` omits the wait exception for events | fixed | text-only fix f806d5e51
T3-I1 | I | `start.code-faults` guide test step 7 fails | fixed | e426398b5, re-review passed
T3-M1 | M | a no-wait test was never seen to fail | fixed | failing run shown for e426398b5
T3-M2 | M | changed browser tests lack five-run evidence | fixed | five runs in the fix report
T3-M3 | M | README omits the prop `waiting` | fixed | e426398b5
T3-M4 | M | entity list specimen lacks the 390-pixel width | fixed | e426398b5
