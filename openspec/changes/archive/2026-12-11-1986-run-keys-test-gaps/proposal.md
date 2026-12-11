---
issue: https://github.com/twin-digital/opus/issues/1986
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The final review of #1669 (the run keys) found three gaps in the tests (findings M3, M4, and M5 of `reports/1669/final.txt`):

- M3: after F10 in the wish box, the browser test reads the tick one time, at once after the key. A step that arrives a round trip later does not fail the test.
- M4: AC 4 does not check that x and the tick stay the same while the product is paused and ArrowRight is held. The test checks only the view text.
- M5: no test presses Ctrl+P while a control waits for its outcome, and checks `defaultPrevented`. The spec scenario "No print dialog" requires this.

## What Changes

- `tests/run-keys.guide.spec.ts` of `workbench-app` gets one helper for a quiet window. The helper reads a value for a hold time and fails on the first change.
- The wish-box part of the test uses the helper for the tick after F10 and Ctrl+Shift+P (M3).
- AC 4 uses the helper for x and the tick while the product is paused and ArrowRight is held (M4).
- `src/tools/RunTool.test.tsx` "the run keys" gets one test: Ctrl+P while the Pause control is busy has `defaultPrevented` true (M5).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The change has `skip_specs: true`: no product behavior changes. The change adds checks to two test files. The spec `wishem/workbench/run-controls` stays as it is.

## Impact

- `nodejs/wishem/workbench-app/tests/run-keys.guide.spec.ts`
- `nodejs/wishem/workbench-app/src/tools/RunTool.test.tsx`
- `.changeset/`: one patch changeset.
- No product code changes. No test guide: the change adds or changes nothing that a person can use or see.
