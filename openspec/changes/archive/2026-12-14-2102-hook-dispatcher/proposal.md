---
issue: https://github.com/twin-digital/opus/issues/2102
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

A running session reads its settings file only at the start. On 2026-12-12 a hook entry that was added to `<state>/lead-settings.json` had no effect in the running lead. A hook script is read at each call, so a change in a script reaches the running lead, but a new settings entry does not. The live file and `flow/starting-the-lead.md` step 2 also differ: the live file has no entry for `bash-hook.mjs`, no entry for gate G4 (`Edit|Write|MultiEdit|NotebookEdit`), and no entry for `send-message-hook.mjs` (`SendMessage`).

## What Changes

- A new rule table `nodejs/wishem/docs/flow-scripts/hook-rules.json`. Each row names one hook event, an optional match, one script, and a timeout. The table holds each entry of the live `lead-settings.json` and each entry of `starting-the-lead.md` step 2.
- A new dispatcher `nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs`. The settings file of the lead has one entry for each hook event, with no matcher, and each entry calls the dispatcher. The dispatcher reads the table at each call, runs each rule that applies, and gives one merged result.
- A rule fault (a crash, a timeout, a bad output, a missing script) adds one row to `hook-faults.csv` and one line to `control/hook-errors.log`. The other rules run, and their result stays.
- `hook-faults.mjs` accepts the hook name `hook-dispatch` (JSDoc only).
- Docs: `flow/starting-the-lead.md` (the settings entries, how to add a rule, the migration), `flow/scripts.md`, `flow/briefs-and-reviews.md`, and the hook text of `autonomous-flow.md`.

## Capabilities

### New Capabilities

- `wishem/flow/hook-dispatch`: one dispatcher for each hook event of the lead runs the rules of a table that it reads at each call, merges their results, and records the fault of a rule.

### Modified Capabilities

None.

## Impact

- Code: two new files in `nodejs/wishem/docs/flow-scripts/` and their test. No hook script changes.
- Settings: after the merge, the owner or the concierge replaces the object `hooks` of `<state>/lead-settings.json` with the seven entries of the dispatcher, and starts the lead again one time. Then a new rule needs only a table row, a merge, and a refresh of `flow-main`.
- Behavior: `bash-hook.mjs`, gate G4, and `send-message-hook.mjs` become active in the lead, as `starting-the-lead.md` step 2 says.
- Bug #2128: no change. The rule `resume` gets the same input, with `transcript_path`, and starts the lead-fault scan as before.
- Packages: none (the files are in `nodejs/wishem/docs/`, which is not a package). An empty changeset.
