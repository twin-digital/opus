---
issue: https://github.com/twin-digital/opus/issues/1836
milestone: https://github.com/twin-digital/opus/milestone/45
---

# Proposal

## Why

The slots tab of the control page gets the issue, the milestone, and the slot of an agent from its description with a regex. It gets the parent from a scan of each sublead log. It cannot show the milestone slot. The dispatch events are now a complete slot record (#1835), and the work snapshot has a `slots` section (#1807). The tab must read that record, so that the tab and `dispatch-check.mjs` give the same counts.

## What Changes

- New script `nodejs/wishem/docs/flow-scripts/slot-tab.mjs`. Its function `slotTab` makes the data of the slots tab from the `slots` section of the work snapshot.
- The groups are the implementation slots, the Fable slots, the milestone slot, and the other agents. The counts of each group are the counts of the slot record.
- Each row gets its slot, issue, milestone, parent, and status from the record. The function reads no agent description and scans no sublead log.
- The liveness of a row comes from `logFacts` of `claim-check.mjs`. This is the one liveness reader of the repository. The reconcile uses it too.
- The current tool call of an agent ("now") is an input of the function. The caller gives it.
- The function numbers the rows of each group for display. The record stores no slot number.
- Docs: `flow/scripts.md` describes the script.

The control page (`<state>/tools/control-ui.mjs`), `agents-lib.mjs`, and `tools.test.mjs` are in the state folder, outside the repository. This change does not edit them. After the merge, the owner of those files changes the page to call `slotTab` and removes the regex and the log scan from `agents-lib.mjs`. That edit completes the Done-when items "The tab shows the milestone slot" and "The test `agents:` of `tools.test.mjs` passes with no description regex". Done-when 2 is met at the function level, and on the page after step 1 of D5. Issue item 3 (remove the regex and the log scan) is complete only after the follow-up issue #2130, which moves `lead-slot-hook.mjs` to the slot record. The parent scan of `scanAgents` stays until then.

## Capabilities

### New Capabilities

- `wishem/flow/slot-tab`: the data of the slots tab of the control page, made from the slot record of the work snapshot.

### Modified Capabilities

None.

## Impact

- New: `nodejs/wishem/docs/flow-scripts/slot-tab.mjs` and `slot-tab.test.mjs`.
- Docs: `nodejs/wishem/docs/flow/scripts.md`.
- No package changes. The flow scripts are not part of a package. An empty changeset covers the change.
