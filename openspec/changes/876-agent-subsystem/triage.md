# Triage of 876-agent-subsystem

Ruling A1 (lead): the guard on `init` permits the status `pending` and `connected` for the `wishem` server only; other rules of R4 stay; real status is checked in step 7. Applies to Task 3.
Ruling A2 (lead): the check "no process left" treats a zombie as ended (`/proc/<pid>/stat`, state `Z`). Applies to the tests of Tasks 2 and 3.
Ruling A3 (lead): `includeLater` is a list of seqs. Same as the plan.
Ruling A4 (lead): no `claude -p` run; only the fake command and the scripted adapter (question #1197 is open).

T1-M1 | M | Twelve single-line doc comments in wish-list files | fixed | Text-only fix, made multi-line
T1-M2 | M | The list `used` has no cap | deferred | Spec silent; follow-up #1175
T1-M3 | M | A report can set any status on a held entry | deferred | Spec allows it; follow-up #1175
