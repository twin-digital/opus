T1-I1 | I | defaultRunner has no time limit and no kill | fixed | commit d21a2ac7c, confirmed by the re-review
T1-M1 | M | no test for missing archive, missing package.json, unstartable bin | deferred | follow-up logged
T1-M2 | M | implementer report gives the 5 runs as one sentence | deferred | follow-up logged
T1-I2 | I | runner tests kill the child before it prints its pid | escalated | fixer 2 could not start: subagent limit; open after one fix round
T1-M3 | M | fixer report gives the 5 runs as one sentence | deferred | follow-up logged
T2-I1 | I | worktree leaks when abort comes during git worktree add | fixed | build is set before the call; test aborts after the add; re-review open
T2-I2 | I | new tag stays when abort comes during git tag | fixed | madeTag is set before the call and cleared on a failed tag; test aborts after the tag
T2-M1 | M | restore test passes even if madeTag is always true | fixed | test with an existing same-commit tag and a throwing now
T2-M2 | M | empty out removed before a failed rename | fixed | rm of out removed; rename onto the empty folder; test with content that appears before the rename
T2-M3 | M | a file at out is treated as absent | fixed | only ENOENT gives absent; test with a file at out
T3-G1 | M | 3.5 real pin not run; pinTrial logs only the last line, not the build and archive lines of the Examples | open | report of the T3 implementer
