# Tasks

## Task 1: pace-log.mjs measures the pace and writes the row

Read: design.md "Context", D1, D2, D3, D4, D5, "Interfaces", "Failure Modes", "Tests"; spec `wishem/flow/pace-log` requirement "The script measures the units of the last 60 minutes"; spec `wishem/flow/pace-log` requirement "units_per_hour never holds the minutes of the clock"; spec `wishem/flow/pace-log` requirement "The script writes one row with the nine columns"; spec `wishem/flow/pace-log` requirement "The script sets the soft caps by the step"; spec `wishem/flow/pace-log` requirement "The note gives the step and the text of the caller"; spec `wishem/flow/pace-log` requirement "The script writes no row when an input fails"

Files: `nodejs/wishem/docs/flow-scripts/pace-log.mjs`, `nodejs/wishem/docs/flow-scripts/pace-log.test.mjs`
Interfaces: produces `nextSoftCaps` and `paceRow` of `pace-log.mjs`, and the command `node pace-log.mjs [--note <text>]`

- [ ] 1.1 Write the `nextSoftCaps` tests of design.md "Tests" in `pace-log.test.mjs` (line 1: `// Usage: node --test pace-log.test.mjs`). Add an empty `pace-log.mjs` export stub so that the import works. Show the failing run of `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/pace-log.test.mjs`.
- [ ] 1.2 Write the command-line tests of design.md "Tests": a temporary state folder, `WISHEM_STATE_DIR`, `WISHEM_NOW`, and a stub token-log through `WISHEM_TOKEN_LOG`. Show the failing run.
- [ ] 1.3 Write D1 to D5 in `pace-log.mjs`, with a doc comment at the top that gives the usage and the three environment variables. Verify that each test of `pace-log.test.mjs` passes, and that `usage-report.test.mjs` and `limits.test.mjs` still pass (one `heavy.mjs node --test <file>` command for each file).
- [ ] 1.4 Run Prettier on the two files. Run steps 1 to 3 of design.md "The test guide" and record the output in the report.

## Task 2: The flow docs name pace-log.mjs and the window of 60 minutes

Read: design.md D6, "Package Impact"; spec `wishem/flow/pace-log` requirement "The script measures the units of the last 60 minutes"

Files: `nodejs/wishem/docs/flow/limits.md`, `nodejs/wishem/docs/flow/tokens.md`, `nodejs/wishem/docs/flow/starting-the-lead.md`, `nodejs/wishem/docs/flow/concierge.md`, `nodejs/wishem/docs/autonomous-flow.md`, `.changeset/2121-pace-log-script.md`
Interfaces: consumes the command `node pace-log.mjs [--note <text>]` of Task 1

- [ ] 2.1 Write the doc changes of D6 in the five files. Use ASD-STE100 Simplified Technical English. Verify with `git grep -n -E "last 2 hours|window_hours.{1,2} is 2" nodejs/wishem/docs` that no text gives a window of 2 hours for the pace, and with `git grep -n "pace-log.mjs" nodejs/wishem/docs` that each of the five files names the script.
- [ ] 2.2 Add the empty changeset `.changeset/2121-pace-log-script.md` (frontmatter `---` and `---`, body `Flow: \`pace-log.mjs\` measures the token pace of the last 60 minutes and writes the row of \`pace-log.csv\`.`). Run Prettier on the changed files. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-docs-check test` (exit 0).

## Workflow follow-up

- After the merge, the lead agent sends the concierge one `request` mail with the body of the due item `pace-check` from design.md D6.
