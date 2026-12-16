# Design

## Context

See proposal.md "Why". The source of the gaps is `reports/1669/final.txt`, findings M3, M4, and M5. The spec is `openspec/specs/wishem/workbench/run-controls/spec.md` (no change).

Rule 2 is true (Task 2 can merge alone); the lead keeps one change by rule 3 (ruling #1986 R1): a split costs a final review, a PR, an archive, and CI for one unit test.

- `nodejs/wishem/workbench-app/tests/run-keys.guide.spec.ts` has two serial tests. The first test has 76 waits. Each wait has a limit of `WAIT_MS` (10 s), and each of 3 quiet windows has a limit of 10.75 s. `test.setTimeout(793_000)` is the sum of the limits plus 30 s. The lint rule `wishem/limits-fit-timeout` checks that the limits fit the timeout.
- The doc comment of the file gives the measured times: from Run to `Running` 225 to 240 ms, and from the key down of ArrowRight to the first growth of `x` 114 to 120 ms.
- `tickOf(page)` reads the tick of the Run tool. `xOf(page)` reads x of the stage view.
- `src/tools/run-keys.ts` `useRunKeys`: line 60 returns for `step` and `back` in a text box with no `preventDefault`. Line 68 calls `event.preventDefault()` before the check of `event.repeat` and before `onControl`.
- `src/tools/RunTool.test.tsx` has the helpers `draw()`, `running()`, `settle()`, `press(name)`, `ack(timeState)`, `button(name)`, `stage()`, `lastInputs()`, and, in `describe('the run keys')`, `runKey(init, target)` and `ctrlP`. After `press('Pause')` with no `ack`, the Pause button has `aria-busy="true"` (test "shows a line with the name of the control for a pass that is not ok"). The busy state stays until the result comes, or until the wait of 5 s (`WAIT_MS` of `stage-input.ts`) ends.

## Goals / Non-Goals

Goals: close M3, M4, and M5 with tests that fail when the rule breaks.

Non-Goals:

- No change to product code. A key while a control is busy does nothing: each control is disabled while one is busy, and a key for a disabled control does nothing (run-controls spec). No issue records it (reports/1669/final.txt:54 names #1976 by mistake). The test of D4 does not assert what the key sends.
- Open Bug #1673 touches `RunTool.tsx`. This change does not change it.
- No test guide. The change adds nothing that a person can use or see.

## Decisions

### D1: The quiet window

Add one helper to `run-keys.guide.spec.ts`:

```ts
const HOLD_MS = 750
const steady = (label: string, read: () => Promise<number>, value: number) => within(label, ..., HOLD_MS + WAIT_MS)
```

- The helper reads the value every 50 ms until `HOLD_MS` has passed. It fails on the first read that is not `value`, with the label and the read value in the message.
- `HOLD_MS` is 750 ms: more than 3 times the 240 ms from a control key to its outcome (Run to `Running`), and more than 3 times the 120 ms from the key down of ArrowRight to the first growth of x. Add this reason to the doc comment of the file.
- The pause between reads is `page.waitForTimeout(50)` with one line `// eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens` (precedent `tests/product-list.spec.ts:200`). Put the disable only in the helper.
- One call of `steady` is one wait with the limit `HOLD_MS + WAIT_MS`. The first test then has 76 waits: 73 waits of 10 seconds (with the reads x0 and tick0 of D3) and 3 calls of `steady`. Write the comment `// The first test has 76 waits, the longer one. 73 waits of 10 seconds, 3 quiet windows of 10.75 seconds, and 30 seconds more give 793 seconds.` and `test.setTimeout(793_000)`. The rule `wishem/limits-fit-timeout` does not see the limits of a helper, so count the waits by hand.

### D2: F10 in the wish box (M3)

In the text-box part of the first test, replace `expect(await tickOf(page)).toBe(boxTick)` with `await steady('the tick after F10 in the wish box', () => tickOf(page), boxTick)`. Keep the checks of the status and the focus.

### D3: x and the tick while paused (M4)

In AC 4, while the status is `Paused`:

1. Before `keyDown(page, 'ArrowRight')`, read `x0 = await xOf(page)` and `tick0 = await tickOf(page)`.
2. After the view shows `move 1,0`, and before `keyUp`, call `steady('x while paused', () => xOf(page), x0)` and `steady('the tick while paused', () => tickOf(page), tick0)`.
3. Keep the key up and the check that the view text goes back.

### D4: Ctrl+P while a control is busy (M5)

Add one test to `describe('the run keys')` of `RunTool.test.tsx`:

1. `draw()`, `await running()`, `await press('Pause')`. Do not call `ack`.
2. Expect `button('Pause').getAttribute('aria-busy')` to be `'true'`.
3. `const event = runKey(ctrlP)`, then `await settle()`.
4. Expect `event.defaultPrevented` to be `true`.

The unit level is the correct level: a browser cannot hold a control busy at a known point, because the outcome comes about 225 ms after the press. The test is deterministic: the busy state stays until `ack` or 5 s.

## Rules of the tests

- Each new check must fail with the rule broken. Record the failing line in the report, then restore the code.
  - M3: remove the `return` for `step` and `back` in the text-box branch of `run-keys.ts` (line 60 to 62). The `steady` call of D2 must fail. The AC 5 line for F10 can fail too; the report shows the line of D2 first.
  - M4: make x or the tick change while the product is paused and a stage key is held, in `src/tools/stage-input.ts` `createStageInput`, after the send of each stage key (line 89), also submit the input `time/advance` that `RunTool.tsx:137-145` sends for `step`. A `steady` call of D3 must fail.
  - M5: remove `event.preventDefault()` at `run-keys.ts:68`. The test of D4 must fail. Other tests of "the run keys" can fail too.
- Task 1 needs the one UI test run of the lead agent (R-005). Run `run-keys.guide.spec.ts` 5 times: 3 plain runs and 2 runs under `under-load.mjs`. Record the time of each run.
- Open Bug #1976: `pnpm test:ui -- <file>` fails. Run the one file from the root of the worktree as `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/browser-server.ts playwright test tests/run-keys.guide.spec.ts` (the workaround of #1976). For the 2 runs under load, put `node nodejs/wishem/docs/flow-scripts/under-load.mjs` before `pnpm`. This change does not fix #1976.
- The task reviews and the re-reviews use the path test-review: the diff has only test files, changesets, and the change folder.
- Task 2 runs only vitest of `RunTool.test.tsx` (no browser).

## Package Impact

| Package                              | Published or private | Bump  | Why                                                          |
| ------------------------------------ | -------------------- | ----- | ------------------------------------------------------------ |
| `@thrashplay/wishem-workbench-app`   | private              | patch | New checks in two test files.                                |
| `@thrashplay/wishem-docs-check`      | private              | patch | Depends on workbench-app (review-gate).                      |
| `@thrashplay/wishem-three-renderers` | private              | patch | Depends on workbench-app (review-gate).                      |
| `@thrashplay/wishem`                 | private              | patch | `workbench-archive`; depends on workbench-app (review-gate). |

Add `.changeset/1986-run-keys-test-gaps.md` (patch, `@thrashplay/wishem-workbench-app`) and `.changeset/1986-run-keys-test-gaps-dependents.md` (patch, each dependent of this table). If `review-gate.mjs` lists a different set of dependents at the gate, the changeset follows `review-gate.mjs`.
