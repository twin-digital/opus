# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder, `/proc`, or `~/.claude`. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`) or a settings file. The empty changeset `.changeset/2101-00-plan.md` of the plan commit covers the change (no package); add no changeset.

Sublead runs: Tasks 1, 2, 3, 8; then Tasks 4, 5, 6, 7; then Task 9.

## Task 1: The drain file, the process record, and drain start and cancel

Read: design.md "Context", D1, D2, D4, "Data Model", "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/lead-handover` "The drain file names the outgoing session"

Files: `drain-lib.mjs` (new), `drain-lib.test.mjs` (new), `control.mjs`, `control.test.mjs`
Interfaces: produces `DRAIN_FILE`, `readDrain`, `writeDrain`, `claudeProcess`, `recordLeadPid`, `readLeadPids`, `processMatches`, `drainSession`, `transcriptFile`; consumes `currentSession` (`capacity.mjs`), `writeAtomic` and `commit` (`control-lib.mjs`).

- [ ] 1.1 Write the tests of `drain-lib.test.mjs` (design.md "Tests and fixtures") with a fake `/proc` and the commands `drain start` (also the refusal of a session with no live process record) and `drain cancel` in `control.test.mjs`. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/drain-lib.test.mjs nodejs/wishem/docs/flow-scripts/control.test.mjs`.
- [ ] 1.2 Add `drain-lib.mjs` (D1, D2, D4 `drainSession`) and the commands `drain start` and `drain cancel` in `control.mjs` (D1). Add the options `hours`, `session`, and `now` to `parseArgs`, and `drain` to the usage line. Verify with the command of 1.1.

## Task 2: The handover mail

Read: design.md D9, "Examples", "Tests and fixtures"; spec `wishem/flow/lead-handover` "The handover mail"

Files: `mail-lib.mjs`, `mail.mjs` (usage comment), `mail.test.mjs`
Interfaces: produces the sender `outgoing` and the kind `handover` of `send`.

- [ ] 2.1 Write the tests: a valid `handover` mail; each missing body line; `Result: drain done`; each refused pair of sender and kind of D9; the ID letter `x`. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/mail.test.mjs`.
- [ ] 2.2 Change `SENDERS`, `KINDS`, and `send` (D9), and the usage comment of `mail.mjs`. Verify with the command of 2.1.

## Task 3: The current sessions, drain status, and drain end

Read: design.md "Context", D1, D3, D4, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/lead-handover` "The state of a drain", "The caps count the two sessions", "The rules of a drain apply only in a live drain"

Files: `claim-check.mjs`, `claim-check.test.mjs`, `capacity.mjs`, `capacity.test.mjs`, `drain-status.mjs` (new), `drain-status.test.mjs` (new), `control.mjs`, `control.test.mjs`
Interfaces: consumes the exports of Task 1; produces `drainStatus`, `applies`, `ownedIssues`, `outgoingCounts`, `landRuns`, and the list `current` of `claimVerdict` and `currentSession`.

- [ ] 3.1 Write the tests: `claimVerdict` with a list `current`; `currentSession` with and without a drain; each state of D3 in its order; `ownedIssues`, `outgoingCounts`, `landRuns`; `drain status` lines; `drain end` refusal, move, and `--now`. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/claim-check.test.mjs nodejs/wishem/docs/flow-scripts/capacity.test.mjs nodejs/wishem/docs/flow-scripts/drain-status.test.mjs nodejs/wishem/docs/flow-scripts/control.test.mjs`.
- [ ] 3.2 Change `claimVerdict` and `currentSession` (D4). Add `drain-status.mjs` without `drainResume` (D3), and the commands `drain status` and `drain end [--now]` (D1). Verify with the command of 3.1 and with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/reconcile.test.mjs nodejs/wishem/docs/flow-scripts/dispatch-check.test.mjs`.

## Task 4: The dispatch rules of a drain

Read: design.md "Context", D2, D3, D5, "Failure Modes", "Tests and fixtures"; spec `wishem/flow/lead-handover` "The outgoing main thread starts no agent", "The new lead does not take an owned issue", "The rules of a drain apply only in a live drain"

Files: `flow-hook.mjs`, `flow-hook.test.mjs`
Interfaces: consumes `recordLeadPid`, `drainStatus`, `applies`, `ownedIssues`.

- [ ] 4.1 Write the tests: the process record at a main-thread Agent call (fake `/proc` through an environment variable that only the test sets, for example `WISHEM_PROC_DIR`), none at a subagent call, a record fault that does not change the answer; each rule of D5; a bad drain file. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/flow-hook.test.mjs`.
- [ ] 4.2 Add the record (D2) and `drainRule` (D5) to `flow-hook.mjs`, and the lines of the header comment. Verify with the command of 4.1 and `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/flow-hook-check.test.mjs`.

## Task 5: The counts of the outgoing lead

Read: design.md D3, D6, "Tests and fixtures"; spec `wishem/flow/lead-handover` "The caps count the two sessions", "The rules of a drain apply only in a live drain"

Files: `flow-hook.mjs`, `flow-hook.test.mjs`
Interfaces: consumes `drainStatus`, `outgoingCounts`.

- [ ] 5.1 Write the tests: the scenario "A cap with agents of two sessions"; a Fable count; the total; no change in the drain session, with no drain, and with a `dead` drain; the `additionalContext` line. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/flow-hook.test.mjs`.
- [ ] 5.2 Add the counts to `dispatchCheck` (D6). Verify with the command of 5.1.

## Task 6: The drain card, the Stop hook, and the resume text

Read: design.md "Context", D3, D7, "Interfaces", "Tests and fixtures"; spec `wishem/flow/lead-handover` "The Stop hook and the resume text of a drain", "The handover mail"

Files: `drain-card.md` (new), `drain-status.mjs`, `drain-status.test.mjs`, `lead-slot-hook.mjs`, `lead-slot-hook.test.mjs`
Interfaces: produces `drainResume`, `DRAIN_CARD_FILE`; consumes `drainStatus`, `applies`, `ownedIssues`, `writeDrain`.

- [ ] 6.1 Write the tests: the first stop of the drain session blocks with the card and sets `cardGiven`; the second passes; no row in `lead-stops.csv`; a different session acts as before; each mode of `drainResume`; a test that `drain-card.md` names each item of D7. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-slot-hook.test.mjs nodejs/wishem/docs/flow-scripts/drain-status.test.mjs`.
- [ ] 6.2 Write `drain-card.md` (D7, at most 2 KB, with the handover mail form of D9 and the absolute path of `control.mjs` as `<flow-scripts>/control.mjs`). Add `drainResume` and the drain step of `hook` (D7). Verify with the command of 6.1.

## Task 7: The guard of the outgoing session

Read: design.md "Context", D3, D8, "Failure Modes", "Tests and fixtures"; spec `wishem/flow/lead-handover` "The guard of the outgoing session", "The rules of a drain apply only in a live drain"

Files: `drain-guard.mjs` (new), `drain-guard.test.mjs` (new)
Interfaces: consumes `drainStatus`, `applies`, `DRAIN_CARD_FILE`, `appendFault` (`hook-faults.mjs`).

- [ ] 7.1 Write the tests: each refusal of D8 (`Edit` of the sheet through a symbolic link, each Bash pattern, also after `&&` and in `bash -c`); permitted commands (`mail.mjs send --from outgoing`, `cat lead.md`, `control.mjs drain status`); a different session; no drain; a `dead` drain; bad JSON on stdin; a bad drain file (each: exit 0, no output); the fault row. Run the script as a child process with `spawnSync` and `timeout: 5000`. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/drain-guard.test.mjs`.
- [ ] 7.2 Add `drain-guard.mjs` (D8) with a header comment. Verify with the command of 7.1.

## Task 8: The sheet lock

Read: design.md D10, "Tests and fixtures"; spec `wishem/flow/lead-handover` "The lead sheet has one writer at a time"

Files: `sheet.mjs`, `sheet.test.mjs`
Interfaces: none (the command line stays the same).

- [ ] 8.1 Write the tests: the test creates `<sheet>.lock` (the hold point), starts 10 `add` child processes, checks that each runs and the sheet has no new row, removes the lock, and checks that all 10 rows are there; a test-only environment `WISHEM_SHEET_HOLD=<file>` makes `sheet.mjs` wait for that file after its read, and the no-lock break check releases it when all 10 have read; each child has its own timeout of 10 s, the test timeout is 30 s, and a `finally` kills each child; a stale lock (removed); a held lock (exit 1 after the wait; use a short wait through an environment variable that only the test sets); no `.tmp-` file and no lock after a run. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/sheet.test.mjs`. Run `sheet.test.mjs` and `drain-guard.test.mjs` 5 times (3 plain, 2 under `under-load.mjs`) and give the 5 results in the report.
- [ ] 8.2 Add the lock and the rename (D10) and the header comment line. Verify with the command of 8.1, and `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/dispatch-check.test.mjs nodejs/wishem/docs/flow-scripts/after-merge.test.mjs`.

## Task 9: The flow documents

Read: design.md "Context", D1, D3, D7, D8, D9, "Migration Plan", "Examples", "The test guide"; spec `wishem/flow/lead-handover` (all)

Files: `nodejs/wishem/docs/flow/lead-handover.md` (new), `nodejs/wishem/docs/flow/starting-the-lead.md`, `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/autonomous-flow.md`
Interfaces: none.

- [ ] 9.1 Write `flow/lead-handover.md`: when to use a handover; the terms; "The steps of the owner" (issue section 8, and the exact JSON entry of `drain-guard.mjs` for `~/.claude/settings.json`: event `PreToolUse`, matcher `Bash|Edit|Write|MultiEdit|NotebookEdit`, command `node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/drain-guard.mjs`, timeout 5); the rollback; the steps of the new lead (owned issues, no removal of a worktree of an owned issue (`drain status` lists them), the handover mail ack after the sheet row, `drain end`, the check of the logger and `work-state.mjs watch`, a `dead` drain); a link to `flow-scripts/drain-card.md` (no copy of its text); the faults of D3.
- [ ] 9.2 `starting-the-lead.md` step 1: no other lead session runs, except the session of the drain file (`control.mjs drain status`). `scripts.md`: one item each for `drain-lib.mjs`, `drain-status.mjs`, `drain-guard.mjs`, and the changes of `control.mjs`, `flow-hook.mjs`, `lead-slot-hook.mjs`, `claim-check.mjs`, `mail.mjs`, `sheet.mjs`. `autonomous-flow.md`: one pointer to `flow/lead-handover.md` next to "The agents of an earlier session", with the exception for a live agent of the outgoing lead.
- [ ] 9.3 Run the test guide steps of design.md and record each result in the report. Run Prettier on each changed file, and `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`.

## Workflow follow-up

- After the merge, the lead refreshes `flow-main`, does the state folder edits of design.md "Migration Plan" step 2, and then sends one mail to the owner with the settings entry. The live trial of #2101 runs after the owner confirms the entry.
