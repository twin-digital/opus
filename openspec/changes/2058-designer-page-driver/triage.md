T1-M1 | M | wish text starting with a dash is a usage error | deferred | follow-up logged
T1-M2 | M | readSession throws raw SyntaxError on invalid JSON | deferred | follow-up logged
T2-I1 | I | the UI test and the open path have never run | escalated | UI run is for the gate runner by the brief; not run: UI run
T2-M1 | M | start-limit 40 not 5 in test b, dead mkdir, D8 not updated | deferred | follow-up logged
T2-M2 | M | token visible in argv of session process | deferred | follow-up logged
T2-M3 | M | cleanupSession trusts a PID of the session file | deferred | follow-up logged
T2-M4 | M | dock wait uses full limit; SIGTERM races exit codes | deferred | follow-up logged
T2-M5 | M | close runs outside the action queue; D4 silent | deferred | follow-up logged
T3-I1 | I | box 3.3 checked with no UI runs | escalated | box 3.3 unchecked and marked not run: UI run; the gate runner runs the 5 runs
T3-M1 | M | wish-refusal baseline and wait count different elements | fixed | countShownErrors runs in the page for both; unit test
T3-M2 | M | click collection loop never runs in a test | fixed | README names the gap (UI steps not added: UI run not allowed)
T3-M3 | M | --in selector does not escape backslash; 2 scopes no message | fixed | scopeSelector and scopeProblem; unit tests
T3-M4 | M | wait-reply works only after wish; README silent | fixed | README sentence in wait-reply
