T1-M1 | M | no-log test checks a file that no run writes | deferred | follow-up, logged in the minor log
T1-M2 | M | malformed queue line crashes the fake with a stack trace | deferred | follow-up, logged in the minor log
T2-I1 | I | a throw of the model call ends the judge run | fixed | ModelCommandError becomes an invalid sample; re-review clean
T2-M1 | M | samples outside 1 to 5 fall back to 3 silently | deferred | follow-up, logged in the minor log
T3-M1 | M | a failed new sample drops its command problem text | deferred | follow-up, logged in the minor log
T4-M1 | M | scrub removes only the exact criteria string from errors | deferred | follow-up, logged in the minor log
T4-M2 | M | model log has a line only for criteria-refused | deferred | follow-up, logged in the minor log
T4-M3 | M | tasks.md and D2 name index.ts, code uses node.ts | deferred | follow-up, logged in the minor log
T5-I1 | I | stages.test.ts file list lacks judge-core.ts | fixed | one line added; the test passes (40 tests)
T5-M1 | M | model service not stopped if startScriptHost throws | deferred | follow-up, logged in the minor log
T5-M2 | M | agent sidecar schema and deriveStageType lack model key | deferred | follow-up, logged in the minor log
T6-I1 | I | stage() keeps old notes so a rerun with new settings shows a stale score | escalated | needs a ruling on stage() or the Judge output
T6-M1 | M | spec One ask expects 1280 tokens; the fake gives 1300 | deferred | follow-up, logged in the minor log
T6-M2 | M | no-model-service text differs between task and host | deferred | follow-up, logged in the minor log
