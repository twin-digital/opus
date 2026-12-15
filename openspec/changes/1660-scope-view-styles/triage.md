T1-M1 | M | no test for rootRewrite inside @media/@supports/@container | deferred | follow-up minor-log
T1-M2 | M | rewriteRoot misses a selector with a leading comment | deferred | follow-up minor-log
T2-M1 | M | no test that the stop function runs at unmount | deferred | follow-up minor-log
T2-M2 | M | scopeSheet lacks tests for nested layer, media, layer case | deferred | follow-up minor-log
T3-I1 | I | viewScopePlugin scopes css?raw and css?url JS modules | fixed | fbf46f18c skips raw and url queries; re-review 0 findings
T3-M1 | M | plugin order against vite:css not tested in a real server | deferred | follow-up minor-log
T3-M2 | M | whole package test exceeds the slot limit, run in parts | deferred | follow-up minor-log
T4-I1 | I | no browser test for the scenario A CSS file of a view | fixed | 6b44f7249 adds the test; not run: UI run
T4-M1 | M | expects lack an own limit in the guide spec | fixed | 6b44f7249 sets the limits
T4-M2 | M | screenshot test worst case above the timeout | fixed | 6b44f7249 splits it into three tests
T4-M3 | M | implementer pkill pattern may hit other worktrees | deferred | follow-up minor-log
T4-M4 | M | font and image tests miss the imported asset path | deferred | follow-up minor-log
T4-I2 | I | the new CSS-file test was never seen to pass or fail | escalated | needs the UI run with the plugin off; not run: UI run
