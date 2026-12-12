T1-I1 | I | drain cancel fails on a corrupt drain file | fixed | fixer made cancel remove it; re-review clean
T1-M1 | M | recordLeadPid prune can evict the drain session record | deferred | follow-up, logged by the reviewer
T1-M2 | M | tests leave temp folders in .superpowers | deferred | follow-up, logged by the reviewer
T1-M3 | M | drain file with text null still breaks cancel | deferred | follow-up, logged by the reviewer
T1-M4 | M | fix report lacks the failing line | deferred | follow-up, logged by the reviewer
T2-M1 | M | no result lines for five runs in the report | deferred | follow-up, logged by the reviewer
T2-M2 | M | no test for a near miss of Result: drain done | deferred | follow-up, logged by the reviewer
T3-M1 | M | drain status prints agent null for a claim with no role | deferred | follow-up, logged by the reviewer
T3-M2 | M | capacity test leaves folders in .superpowers | deferred | follow-up, logged by the reviewer
T3-M3 | M | title of a drain end test does not match its check | deferred | follow-up, logged by the reviewer
T8-I1 | I | report lacks failing runs and 5 run results | fixed | fixer gave the evidence, no code change
T8-M1 | M | stale lock removal is not atomic | deferred | follow-up, logged by the reviewer
T8-M2 | M | only add is tested under the lock | deferred | follow-up, logged by the reviewer
T4-M1 | M | report gives a summary of the five runs only | deferred | follow-up, logged by the reviewer
T4-M2 | M | drainRule reads claims itself, not through ownedIssues | deferred | follow-up, logged by the reviewer
T5-M1 | M | no test of the past-limit state for the counts | deferred | follow-up, logged by the reviewer
T5-M2 | M | the drain line says added when no count option is given | deferred | follow-up, logged by the reviewer
T6-M1 | M | flow-hook points the drain session at the raw card with the placeholder | deferred | follow-up, logged by the reviewer
T6-M2 | M | lead-slot-hook test leaves a folder under a cwd-relative path | deferred | follow-up, logged by the reviewer
T7-I1 | I | mail rule misses forms that read mail as lead | fixed | fixer widened the rule; re-review clean
T7-M1 | M | cat lead.md 2>&1 is refused as a write | deferred | follow-up, logged by the reviewer
T7-M2 | M | no test of past-limit and done states | deferred | follow-up, logged by the reviewer
T7-M3 | M | mail rule refuses a send that quotes the read command | deferred | follow-up, logged by the re-reviewer
T9-I1 | I | rollback text omits the heartbeat cron after drain cancel | fixed | text-only fix, step added
T9-M1 | M | faults row 4 says log line, code uses transcript mtime | deferred | follow-up, logged by the reviewer
T9-M2 | M | faults row 4 omits who runs cancel and the owner-less agents | deferred | follow-up, logged by the reviewer
F-I1 | I | outgoing lead never sees done (own cron resets transcript age) | fixed | emptySince marker in the drain file
F-I2 | I | after drain end the outgoing session is a second lead | fixed | endedSession in drain-lib, used by flow-hook and lead-slot-hook
F-I3 | I | lead-slot-hook test writes the real projects folder | fixed | WISHEM_PROJECTS_DIR set in the test
