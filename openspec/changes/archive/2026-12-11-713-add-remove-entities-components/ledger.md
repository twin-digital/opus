# Ledger: 713-add-remove-entities-components

Branch `713-add-remove-entities-components` from `origin/main` `2dbc93993`. Issue #713, milestone `[WSH] Manual game creation R1` (marker #1634). Reports: `.superpowers/`.

## Outline (written before the design)

Parts and seams:

- `removal.ts` (new, pure): the values that a removal drops, the `reference` and `reference-list` values that block the removal of an entity, and the `component` values that a removal leaves not valid. It reads a `ReferenceScope`.
- `RemoveCheck` (new catalog component): the question before a removal, from the result of `removal.ts`.
- `EntityList`, `EntityInspector`, `ProductPanel`: the buttons `Create entity`, `Add component` (with the select `Component type`), `Remove entity`, and `Remove` of a component. `ProductPanel` makes the IDs and the payloads.
- `ProductTool`: sends `<store>/add-entity`, `<store>/add-component`, `<store>/remove-entity`, and `<store>/remove-component`, selects the new entity, and gives the check both parts.
- No change of `core`, the hub, the construct manager, or a renderer. The store inputs exist (#874).

Tasks:

1. The removal impact and `RemoveCheck`, with the style guide group `structure`.
2. Create an entity and add a component (list, inspector, panel, tool, IDs, focus, selection).
3. Remove an entity and a component, with the check (uses Task 1).
4. The test guide in the browser (Playwright project `structure` on the server `run`), the README, and the designer guide.

Dependencies: Task 3 needs Task 1 and Task 2. Task 4 needs Task 2 and Task 3.

Order: Task 1, 2, 3, 4 in sequence (shared style guide files).

Decomposition: 4 tasks, and no part that can merge alone and gives the person a full result. One change.

## Rulings and events

- 2026-12-08: plan written. The lead did the brainstorm role. The decisions are D1 to D12 of `design.md`.
- 2026-12-08: sizes: design.md 22627 bytes (4 tasks; the reasons are in `design-record.md`), tasks.md 10887 bytes. `openspec validate --strict` passes. `read-pack.mjs --task 1..4` exit 0, with no NOT FOUND, NOT APPLIED, WHOLE, or NOTE line.
- 2026-12-08: Ruling: R1 (I1): accept. #713 uses the `newId` helper of #1649 at `src/tools/new-id.ts`, with the same signature.
- 2026-12-08: Ruling: R2 (I2): accept. "Open work in the same files" has a bullet for PR #1675.
- 2026-12-08: Ruling: R3 (I3): accept. Tasks 2 and 3 take the page baselines that show the product panel again.
- 2026-12-08: Ruling: R4 (I4): accept. `EntityInspector` gets `removing` and `removeError`.
- 2026-12-08: Ruling: R5 (I5): accept. A blocking holder in an asset is a line of text with no button.
- 2026-12-08: Ruling: R6 (I6): accept. D7 uses the pattern of D2 for the focus after a component removal.
- 2026-12-08: Ruling: R7 (M1): accept. The asset owner text is `assetText`.
- 2026-12-08: Ruling: R8 (M2): accept. `holders` holds only the parts that the page reads.
- 2026-12-08: Ruling: R9 (M3): accept. The tasks run in sequence: 1, 2, 3, 4.
- 2026-12-08: Ruling: R10 (M4): accept. `Create entity` is below `ZeroState`, and `@thrashplay/wishem-ui` does not change.

## Apply (sublead, branch `713-apply` from `origin/main` `16be69229`)

- 2026-12-11: apply starts. Vitest workers 4. No UI test run by the sublead: each `test:ui` step is "not run: UI run" (the gate runner runs them).

| Task | Status                                 | Commit               | Notes                                                                                                                                                              |
| ---- | -------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | done (review T1-I1 fixed, re-review 0) | eb389981d (PR #2009) | 1.3 baselines components-structure-{light,dark} and the new narrow test: not run: UI run                                                                           |
| 2    | done (review T2-I1 fixed, re-review 0) | 44cf906e8            | 2.3 baselines components-{structure,product}, product-_, run-paused-_, run-narrow-dark: not run: UI run; props makeId, initialCreate, initialAdd added             |
| 3    | done (4 Minor, no fix round)           | c05571855            | 3.3 baselines (list in T3-impl.txt): not run: UI run                                                                                                               |
| 4    | done (7 Minor, no fix round)           | 726bf7a6b            | 4.2 (5 runs, break run) and 4.3 (projects product, list, run, order, refs, import, asset-list): not run: UI run; structure.guide.spec.ts unrun, selectors unproven |

F4: dark danger-text #f2666a -> #f47377 (4.4:1 on the warning tint; the same latent fault is in RemoveSecretCheck on main).
