---
issue: https://github.com/twin-digital/opus/issues/2078
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

A gate runner wrote the result `pass` for steps 5 and 6 of the test guide of #2057, but it did not run them. `review-gate.mjs` accepts a line `Step <n>: pass` with no proof, and the steps of the gate runner have no hard rule that forbids a result for a step that did not run.

## What Changes

- The result file of the test guide (`.superpowers/guide-run.txt`) gets a proof field. A step with `pass` or `changed` has the field `proof: <path>`. The path names a log or a screenshot of the run of that step.
- `review-gate.mjs` fails the check `guide` for a `pass` or `changed` step with no proof field, with a proof path that does not exist, or with an empty proof file. A `fail` step needs no proof.
- The steps of the gate runner keep a log or a screenshot of each step under `.superpowers/guide-proof/`, write the proof field, and never write a result for a step that the gate runner did not run.
- The final reviewer reads the proof file of each step. A proof that does not show its result is an Important finding.
- `docs/flow/scripts.md` and `docs/flow/briefs-and-reviews.md` describe the proof field and the new checks.

## Capabilities

### New Capabilities

- `wishem/flow/guide-run`: the result file of a run of the test guide, its proof field, and the check of `review-gate.mjs` on it.

### Modified Capabilities

None.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/review-gate.mjs` and `review-gate.test.mjs`.
- Docs: `nodejs/wishem/docs/flow/agents/gate-runner.md`, `nodejs/wishem/docs/flow/agents/final-review.md`, `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow/briefs-and-reviews.md`.
- No package: `nodejs/wishem/docs/` is in no package. The change has one empty changeset.
- Out of scope: item 2 of #2078 (the Bash hook of a subagent refuses `pkill -f`) is in #2031.
