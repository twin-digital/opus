T1-M1 | M | the node: import test misses dynamic import and require | deferred | follow-up (minor-log)
T1-M2 | M | the report lacks the full package lint and test result | deferred | follow-up (minor-log); the 34 failures are a worktree gap, not the change
T2-I1 | I | the report lacks result lines for the failing run and the five runs | fixed | rerun, results in .superpowers/T2-fix.txt; the 20 s failures are a missing dist
T2-M1 | M | a relativeLines test name says the opposite of what it checks | fixed | renamed
T2-M2 | M | a stray doc comment in build-runner.test.ts | fixed | removed
T2-M3 | M | the new diagram lane at x=1246 is 14 px from lane 1260 and the SVG was not looked at | deferred | follow-up (minor-log); no SVG converter here
T3-I1 | I | group id menu-button collides by prefix with menu in shows | fixed | matcher takes exact group ids; re-review closed it
T3-M1 | M | jsdom Enter and Space cases do not prove the keys open | deferred | follow-up (minor-log); the browser test covers it at the UI run
T3-M2 | M | failing run lacks result lines of the later 2 cases | deferred | follow-up (minor-log)
T3-M3 | M | fix report gives no failing line of the break run | deferred | follow-up (minor-log)
T4-I1 | I | prop menuOpen not in the design and not tested | fixed | design line and unit test added; re-review clean
T4-M1 | M | startBuild export differs from D5 text | fixed | text-only: design D5 and Interfaces name it
T4-M2 | M | edit phase hides separator and project name | deferred | follow-up (minor-log)
T4-M3 | M | report gives only totals for the failing run | deferred | follow-up (minor-log)
T5-M1 | M | Down and Up Arrow step is a no-op with one menu item | deferred | follow-up (minor-log)
T5-M2 | M | forced second choice checked after a roundtrip of another link | deferred | follow-up (minor-log)
T5-M3 | M | build/start goes through a test link client, not the browser | deferred | follow-up (minor-log)
T5-M4 | M | the budget comment lists fewer waits than the spec has | deferred | follow-up (minor-log)
T5-M5 | M | the spec has no check for a stale dist of the two packages | deferred | follow-up (minor-log)
T6-M1 | M | the milestone guide uses fixed ports 5199 and 5198 | deferred | follow-up (minor-log, logged by the reviewer)
