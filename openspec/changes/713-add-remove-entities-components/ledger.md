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

Dependencies: Task 3 needs Task 1 and Task 2. Task 4 needs Task 2 and Task 3. Task 1 and Task 2 are independent.

Decomposition: 4 tasks, and no part that can merge alone and gives the person a full result. One change.

## Rulings and events

- 2026-12-08: plan written. The lead did the brainstorm role. The decisions are D1 to D12 of `design.md`.
- 2026-12-08: sizes: design.md 22627 bytes (4 tasks; the reasons are in `design-record.md`), tasks.md 10887 bytes. `openspec validate --strict` passes. `read-pack.mjs --task 1..4` exit 0, with no NOT FOUND, NOT APPLIED, WHOLE, or NOTE line.
