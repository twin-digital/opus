Role: fixer
Issue: #521
Check: --implementers <n> --total <n> --stability-running 0 --stability-ready 0 --row "#521 retrospective fact collection [fixer sonnet]"
No-ruling: fact collection only; no decision.
Collect the facts for the retrospective of the period <period end of the last retrospective> to now. Read `git show origin/main:nodejs/wishem/docs/flow/retrospective.md`, step 1 (the list of facts). Collect each item that you can with the scripts that the step names:

- `control.mjs gates` (skips).
- The changes that were merged in the period (`GH_ORG=twin-digital gh api`, the merged pull requests since the start of the period).
- The rounds of corrections for each pull request (count the fixer runs in the reports).
- The faults that each review found.
- `token-log.mjs --since <start> --by model` and `usage-report.mjs status`.
- The resource use: the peak of anon_mb/mem_max_mb, cpu_pct, swap, and the timeouts of tests and browsers (summary of `resources.csv`).
- `lead-fault.mjs rotate` (one time) and `lead-fault-review.mjs`, as step 1 says.
- The pace rows of `pace-log.csv` and the lead stops of `lead-stops.csv`.
- The notes on #521 since the start (`gh api repos/twin-digital/opus/issues/521/comments --paginate`, with `since`).
- The free-slot minutes (slots free while startable work waited) and each stall of GitHub or of the lead agent in the period.
  Write the facts in `<state>/reports/retro-<date>/facts.md` (you may write this one folder). The one other write is `lead-fault.mjs rotate` (it moves `lead-faults/pool.jsonl` to `lead-faults/done/`) and the notes file of `lead-fault-review.mjs`. Do not write elsewhere in the state folder. You run the rotate one time. The lead does not run it again. Report in at most 12 lines: what you collected and what you could not. rm: literal absolute paths only; no variable, no wildcard, no ../ path. Never run pkill, killall or any command that matches processes by name. Heavy commands only through heavy.mjs.
