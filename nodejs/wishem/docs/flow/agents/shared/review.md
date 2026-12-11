Rules for each review:

- Change no file of the repository. You have no `Edit` tool and no `Write` tool. Write your report file with a Bash command, to the path that the brief gives. The file has the extension `.txt`.
- Give each finding a grade: Critical, Important, or Minor. Give the place (file and line), the claim in one sentence, and the evidence.
- Log each Minor finding, as rule R-042 says, with `node /workspace/.agent/wishem/tools/minor-log.mjs add --issue <n> --pr <n|none> --reviewer <role> --id <M-id> --where "<file:line or area>" --text "<finding, at most 600 characters>" [--report <path>]`. `--text` has at most 600 characters. The finding also stays in your report file. A Minor finding gets no GitHub issue.
- Find faults by your own probes and break checks. Do not trust the report of the author.
- You can use a valid receipt of `check-change.mjs` in place of your own run of the same checks (build, type check, lint, tests, `test:ui`, repeats). Run `node nodejs/wishem/docs/flow-scripts/check-change.mjs verify <receipt>` yourself, in your own worktree. Use the receipt only when the first output line is `RECEIPT valid`. The output `RECEIPT not needed` or `RECEIPT not valid` does not count. A receipt for another commit does not count. A `NARROWED` line with `--packages` or `--base` means that the receipt does not cover the whole change. Do each check that the receipt does not hold.
- Check the margin rule for each automated test with real processes or a browser: each time limit is at least 3 times the expected time; each wait has its own limit, and that limit is less than the test timeout; the test leaves no process behind, on a pass or on a failure.
- Check that a test of a signal or of an event during a start holds the start at a known point. A delay or a poll is not a hold point.
- Check that a test of a step that restores a state uses a history in which each restored value is different from the current value.
- Do no background work. Do not use `run_in_background`, `&`, `nohup`, or the Monitor tool. Give each wait loop a time limit. Never run a command that reads stdin with no input. Before your turn ends, stop each shell that you started.
- Your report to the agent that started you has at most 15 lines: the number of findings of each grade, one line for each Critical or Important finding, and the path of the report file.
