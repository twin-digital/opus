---
issue: https://github.com/twin-digital/opus/issues/2124
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

On 2026-12-12 the lead ran `land.mjs` from an old copy of the flow scripts (`main/tree/nodejs/wishem/docs/flow-scripts.old-20261207/` in the state folder). Its `after-merge.mjs` read the full project board with GraphQL for each merge, used up the limit of 5000 points for the hour, and 9 after-merge steps failed. The lead card does not name the folder of the scripts, and no script finds an old copy.

## What Changes

- A new script `copy-check.mjs` compares a folder of flow scripts with the folder `nodejs/wishem/docs/flow-scripts/` of `origin/main`. It gives `current`, `old`, or `unknown`.
- `land.mjs` and `after-merge.mjs` refuse to run when the check of their own folder gives `old` or `unknown`. They print one line and exit 1 before each other step.
- A new script `flow-copies.mjs` lists each copy of the flow scripts in the state folder, with its role (`flow-main`, `kept`, `other`) and its state.
- `lead-resume-extra.mjs` prints one line `FLOW SCRIPTS` that names the one folder of the flow scripts (`<state>/flow-main`), its state, and the count of the other copies.
- A new script `refresh-flow-main.mjs` does the refresh of `<state>/flow-main` that is now a shell function in a document. The refusal line and the lead card give its command.
- The lead card, `flow/scripts.md`, and `flow/starting-the-lead.md` name the one folder and the refusal. A guard test checks the lead card.

## Capabilities

### New Capabilities

- `wishem/flow/flow-copies`: the check of a copy of the flow scripts against `origin/main`, the refusal of `land.mjs` and `after-merge.mjs` to run from an old copy, the list of the copies in the state folder, and the line of the resume block.

### Modified Capabilities

None.

## Impact

- Files: `nodejs/wishem/docs/flow-scripts/` (`copy-check.mjs`, `flow-copies.mjs`, `land.mjs`, `after-merge.mjs`, `lead-resume-extra.mjs`, `lead-card.test.mjs`, and their tests) and `nodejs/wishem/docs/flow/` (`lead-card.md`, `scripts.md`, `starting-the-lead.md`).
- No package changes. After the merge of a flow change, `land.mjs` refuses until the lead refreshes `flow-main`.
- The resume hook of the lead imports `<state>/tools/lead-resume-extra.mjs`, a copy outside the repository. The new line shows in the resume block only after that copy follows the repository file (outside the scope of this change). The Migration Plan of the design names the copies that the lead makes: the card, the full resume text, and `lead-resume-extra.mjs`.
