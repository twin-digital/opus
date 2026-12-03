# Triage of 876-agent-subsystem

Ruling A1 (lead): the guard on `init` permits the status `pending` and `connected` for the `wishem` server only; other rules of R4 stay; real status is checked in step 7. Applies to Task 3.
Ruling A2 (lead): the check "no process left" treats a zombie as ended (`/proc/<pid>/stat`, state `Z`). Applies to the tests of Tasks 2 and 3.
Ruling A3 (lead): `includeLater` is a list of seqs. Same as the plan.
Ruling A4 (lead): no `claude -p` run; only the fake command and the scripted adapter (question #1197 is open).

T1-M1 | M | Twelve single-line doc comments in wish-list files | fixed | Text-only fix, made multi-line
T1-M2 | M | The list `used` has no cap | deferred | Spec silent; follow-up #1175
T1-M3 | M | A report can set any status on a held entry | deferred | Spec allows it; follow-up #1175
T2-I1 | I | The default 15-minute limit has no test | fixed | Test of the constant and the timer delay; break fails (7f73de4f)
T2-I2 | I | The undo refusal wishSeq at or before the start has no test | fixed | planUndo unit test; break fails
T2-I3 | I | The undo refusal with no live input has no test | fixed | planUndo unit test; break fails
T2-I4 | I | Non-event tests use fixed sleeps and a polling hold point | fixed | Waits on applied events and later known events
T2-I5 | I | The count n of later changes counts items, not inputs | fixed | The spec defines a later change as a live input; n counts seqs
T2-M1 | M | A rewind sends one UndoReport and one WishReport per entry | deferred | Spec text "one input" cannot hold with the types; follow-up #1175
T2-M2 | M | No local test time in the implementer report | fixed | Local times in the fixer report and re-review
T2-M3 | M | The scripted not-settled proof uses a probe call, no event | deferred | Break fails; no adapter event exists; follow-up #1175
T2-M4 | M | The if (closed) guards in the close path have no own break | deferred | isClosed() guards the same path; follow-up #1175
T3-I1 | I | The SIGTERM step of the stop has no test | fixed | Marker test; break fails (081ca5d9)
T3-I2 | I | The reaper test polls every 10 ms | fixed | Hold on the FIFO close, one check
T3-I3 | I | Seven single-line doc comments | fixed | Made multi-line
T3-M1 | M | Guard tests use a 500 ms delay in the fake | fixed | Hold fake, later events
T3-M2 | M | A non-object JSON line before init is skipped | fixed | The spec says it stops the run
T3-M3 | M | Spec, D9, design-record still list pending as an error | deferred | Ruling A1 supersedes; text for the lead; follow-up #1175
T3-M4 | M | Defaults and the environment variable scenario untested | fixed | Tests added
T3-M5 | M | No test needs untilGroupGone after close | deferred | No event exists; accepted survivor; follow-up #1175
T3-I4 | I | The guard tests assert no change while the fake makes no call | fixed | SIGTERM marker, stream-order lines; re-reviewed clean (ed5df51a)
T3-M6 | M | expectEnded counts state Z or PF_EXITING, beyond ruling A2 | deferred | Sound; lead to rule on A2; follow-up #1175
T4-I1 | I | The close order agent before tool server has no test | fixed | Event order test; break fails (f4f90956)
T4-I2 | I | The failed start after the agent attached has no test | fixed | Three tests; break fails
T4-I3 | I | Two tests list the workbench parts without agent | fixed | Lists updated; no other stale list found
T4-I4 | I | The guide test reads the record of the fake while it is rewritten | fixed | Atomic write by rename; 10 and 3 green runs
T4-M1 | M | The token is not checked in argv and env at workbench level | deferred | Agent tests cover it; follow-up #1175
T4-M2 | M | Lost start and includeLater mismatch only in undo tests | deferred | Guide steps do not name them; follow-up #1175
T4-M3 | M | Spec scenario says workbench: for a product script | deferred | Requirement says product:, the code is right; spec text for the lead; follow-up #1175
T4-M4 | M | The own-session limit of the guide is not in design Security | rejected | The claim is true and is in agent/README.md
T4-M5 | M | A throw in keepViewTypesCurrent leaves the agent open | deferred | Older structure, no realistic trigger; follow-up #1175
