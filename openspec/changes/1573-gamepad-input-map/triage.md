T1-M1 | M | a non-string button name shows with no quotes in the problem text | deferred | follow-up: logged with minor-log
T2-M1 | M | no test shows the stick memory reset on release, blur, or disconnect | deferred | follow-up: logged with minor-log
T2-M2 | M | fake gamepad set changes axes before it checks the button names | deferred | follow-up: logged with minor-log
T2-M3 | M | changeset package list of task 2 is not checked with check-change.mjs | deferred | follow-up: logged with minor-log
T3-I1 | I | the changed UI test input-map.page.ui.test.ts has no 5 runs | escalated | the brief bars UI runs for the sublead; the gate runner of the lead runs it with the one-line edit of fieldsOf
T3-M1 | M | the replay test ends with toMatchObject on four fields | deferred | follow-up: logged with minor-log
T4-M1 | M | the guide never says the sign of the gamepad needs a view that shows it | deferred | follow-up: logged with minor-log
T5-I1 | I | send-count baselines taken before the test link settles can flake | fixed | settled() wait added in dac7f071c, re-review found nothing
T5-M1 | M | viewsFolder called outside the try block | deferred | follow-up: fixed in dac7f071c with the I1 fix, logged with minor-log
T5-M2 | M | no failing run, 5 runs, or step results in the report | deferred | follow-up: the lead UI run supplies them, logged with minor-log
T6-I1 | I | changeset lacks the package three-renderers | fixed | added in d5d8a702a, re-review found nothing
T6-I2 | I | cover test takes its baseline before the test link settles | fixed | expectFields wait added in d5d8a702a, re-review found nothing
T6-M1 | M | no failing run, 5 runs, or step results in the report | deferred | follow-up: the lead UI run supplies them, logged with minor-log
