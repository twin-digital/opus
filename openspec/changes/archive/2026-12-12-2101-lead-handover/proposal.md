---
issue: https://github.com/twin-digital/opus/issues/2101
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

A restart of the lead session stops each subagent of the session. Some changes need a new session (the model, `--agents`, a hook entry of the `--settings` file). Thus each such change costs all the work in progress. The owner asked for a handover: the outgoing lead drains its agents, and a new lead does all new work at the same time (issue #2101, owner decisions of 2026-12-12 01:24).

## What Changes

- A drain file `<state>/control/drain.json` names the outgoing session. `control.mjs drain start|status|end|cancel` writes, shows, ends, and removes it.
- `flow-hook.mjs` records the process ID and the start time of the `claude` process of each lead session in `control/lead-pids.json`.
- `flow-hook.mjs` refuses an Agent call of the main thread of the outgoing session, and permits a call of its subagents.
- `flow-hook.mjs` refuses a dispatch of the new lead for an issue that the outgoing lead owns. It adds the live agents of the outgoing lead to the counts of the `Check:` line.
- The claim check and the slot record treat the outgoing session as current during a drain.
- `lead-slot-hook.mjs` does not ask the outgoing lead for dispatches. Its first stop after `drain start` blocks one time with the drain card.
- A function gives the resume text of a drain (the drain card, the owned issues, the text for a dead session). The resume hook of the state folder calls it.
- A new hook `drain-guard.mjs` refuses a write to the lead sheet, a read or an ack of mail to `lead`, a due item, `land.mjs`, `dispatch-check.mjs`, and `sheet.mjs` writes in the outgoing session. It does nothing in each other session and on each fault.
- `mail.mjs` accepts the sender `outgoing` and the kind `handover`, and refuses a `handover` mail without its body lines.
- `sheet.mjs` writes the lead sheet with a lock and a rename.
- A new file `flow/lead-handover.md` holds the steps of the owner, the rollback, the mail form, and the user settings entry of `drain-guard.mjs`. `flow-scripts/drain-card.md` holds the drain card.

## Capabilities

### New Capabilities

- `wishem/flow/lead-handover`: the drain of an outgoing lead session while a new lead session does all new work.

### Modified Capabilities

None.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/` (new `drain-lib.mjs`, `drain-status.mjs`, `drain-guard.mjs`, `drain-card.md`, and their tests; changed `control.mjs`, `flow-hook.mjs`, `lead-slot-hook.mjs`, `claim-check.mjs`, `capacity.mjs`, `mail-lib.mjs`, `mail.mjs`, `sheet.mjs`).
- Docs: `nodejs/wishem/docs/flow/lead-handover.md` (new), `flow/starting-the-lead.md`, `flow/scripts.md`, `autonomous-flow.md`.
- No package: `docs/flow-scripts/` is in no package. The changeset is empty.
- After the merge, outside the repository: the lead adds a few lines to `<state>/resume-hook.mjs` and `<state>/tools/agents-lib.mjs` (design.md "Migration Plan"). The owner adds the entry of `drain-guard.mjs` to the user settings.

## Out of scope

- More than two lead sessions at one time.
- A move of a running subagent to a different session.
- A change of the caps, the pace rules, or the mail between the lead and the concierge.
- An automatic start of a drain.
- One dispatcher script for each hook event (#2102).
- A script that starts the new lead, and the drain in the status of the concierge and the page of the owner.
