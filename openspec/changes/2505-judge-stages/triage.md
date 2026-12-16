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
T6-I1 | I | stage() keeps old notes so a rerun with new settings shows a stale score | fixed | ruling R1: renote in stage(), re-review clean
T6-M1 | M | spec One ask expects 1280 tokens; the fake gives 1300 | deferred | follow-up, logged in the minor log
T6-M2 | M | no-model-service text differs between task and host | deferred | follow-up, logged in the minor log
T6-I2 | I | no test for add with renote refreshing the old output item | fixed | test added, break-proved, test-only
T6-M3 | M | fixer report gives only counts of failing runs | deferred | follow-up, logged in the minor log
T7-M1 | M | README builtInDefinitions row omits Set judge | deferred | follow-up, logged in the minor log
T7-M2 | M | design D9 says partial on stop but Set judge fails the run | deferred | follow-up, logged in the minor log
T7-M3 | M | 13-picture scenario tested with 4 pictures | deferred | follow-up, logged in the minor log
T7-M4 | M | fallback name and empty-set text not in spec | deferred | follow-up, logged in the minor log
T8-M1 | M | design Interfaces says the system texts are sync re-exports | fixed | text-only fix in design.md
T8-M2 | M | loadJudge test does not test the cache | deferred | follow-up, logged in the minor log
T8-M3 | M | node.ts holds its own literal of CRITERIA_MARKER | deferred | follow-up, logged in the minor log
