---
issue: https://github.com/twin-digital/opus/issues/1956
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The lead agent loses turns on refusals of the hooks. A refusal of the `Check:` line names one fault at a time, the texts do not show a valid brief head, and no record shows how often each refusal occurs. The owner wants a fault row for each refusal and clearer texts (owner mails c400 and c403).

## What Changes

- A new module `hook-faults.mjs` appends one row to `<state>/hook-faults.csv` for each refusal of a hook: `time,hook,class,reason`. It keeps the format of the backfilled file. A write fault goes to `control/hook-errors.log`.
- `flow-hook.mjs` writes one row for each deny, with a class: `usage`, `correct`, `gate`, or `crash`.
- `lead-slot-hook.mjs` gets a home in the repository (`nodejs/wishem/docs/flow-scripts/`) with a test. It writes one `stop` row for each Stop block. Its Stop text shows the full valid brief head.
- A new module `brief-head.mjs` is the one source of a valid brief head (Role line, Issue line, Check line).
- Clearer refusal texts:
  - A refusal of the `Check:` line names all bad options at once and shows one full valid line. `dispatch-check.mjs` gives the list of faults of its options.
  - The text for "no Check line" shows the full template.
  - The text for the `Role:` first line shows the exact first line to write.
  - The model text names the role, how the hook found it, and the model to use.
- The lead card gets the block "The brief head". A test keeps it equal to the output of `brief-head.mjs`.
- The flow documents describe `hook-faults.csv`, `brief-head.mjs`, and `lead-slot-hook.mjs`.

## Capabilities

### New Capabilities

- `wishem/flow/hook-refusals`: the fault rows of the hooks of the lead session, and the texts of their refusals and Stop blocks.

### Modified Capabilities

None.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/` (`flow-hook.mjs`, `role.mjs`, `dispatch-check.mjs`, new `hook-faults.mjs`, `brief-head.mjs`, `lead-slot-hook.mjs`, and their tests).
- Docs: `nodejs/wishem/docs/flow/lead-card.md`, `flow/scripts.md`, `flow/briefs-and-reviews.md` ("The dispatch hook").
- No package: `docs/flow-scripts/` is in no package. The changeset is empty.
- After the merge, the concierge points the Stop entry of `lead-settings.json` at the copy of `lead-slot-hook.mjs` in `flow-main` (ruling R2). The change does not edit the state folder.
