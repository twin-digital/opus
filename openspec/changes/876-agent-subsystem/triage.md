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
