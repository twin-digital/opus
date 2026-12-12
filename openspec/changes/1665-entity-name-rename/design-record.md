# Design record

This file holds text that no implementer needs: the outline and the decision of the lead agent.

## The decision of the lead agent

Rule 3 of "The size of a plan", 2026-12-12: keep #1665 as one change with seven tasks. Reason: seven tasks is under nine, and a split repeats a final review stage, a pull request, an archive, and CI. Tasks 1 to 4 apply first. Tasks 5 to 7 apply after #1654 and the pull request #2001 merge.

## The outline

Issue #1665, milestone [WSH] Manual game creation R1 (43). Written on 2026-12-12 before any design text.

### Decision: where the name is kept

Way 2 (the `Name` component), not Way 1 (`Entity.name`).

- #1904 rejected `Asset.name` for rule R6 (each kind of thing is declared). `Entity` and `Asset` share the form `ComponentOwner`. A property `Entity.name` splits that form and is state outside a declared field.
- `core` already has the name rule (`nameOf`, `nameFields`, #1434) and `set-asset-name`, which adds the type `Name` and a `Name` component when the owner has no `Name` field. The entity uses the same rule and the same store logic.
- AC6 (an older model loads) needs no migration: the model format does not change.
- The inspector shows the `Name` component as a normal component.

### Parts

- **A. Default names with a number** (`core`, `names.ts`). `entityNames(model)` gives one text for each entity: the name (#1434 rule), else the type labels, else `No components`. Among the entities with no name and the same base text, in model order, the first shows the base text and the k-th shows `<base> k` (`Coin`, `Coin 2`). The page computes it; the store keeps no default name. An empty name gives the default again (AC5). A new entity (#713) and a duplicate (#1654) get the default name by the same rule.
- **B. The input `set-entity-name`** (`core`, `store.ts`). `{ entity, name, ids? }`. The same logic as `set-asset-name`, made common for the two owner kinds. One input, so one undo.
- **C. The problems panel label** (`core`, `problem-thing.ts`). The owner label of an entity becomes `<entity name> · <short ID>`, not `Entity <short ID>`.
- **D. The agent** (`agent`). `query` gives `name` for each entity with a name (as for an asset). A new tool `set_name` with `id` (`e_` or `a_`) and `name` sends `set-entity-name` or `set-asset-name` with new IDs. This is the path for wishes (owner rule of mail c619).
- **E. The names in the page** (`workbench-app`). `entity-name.ts` uses `entityNames` of `core`. The list, the inspector heading, the reference and reference-list options, the component-field owner, and the remove check show the same text (AC3, AC4).
- **F. The rename state of a row** (`workbench-app`, `EntityList`, `ProductPanel`). F2 or a double click on the row changes the row to a text box with the stored name (empty when the entity has no name, the default name as placeholder). Enter and blur send `set-entity-name` with IDs from `makeId`. Escape drops the change and the focus goes back to the row. A refused input keeps the text box and shows the alert. Path for work by hand.
- **G. The style guide** (`workbench-app`). The row in the rename state (idle, pending, error), light and dark, with screenshot tests and axe tests (AC8).
- **H. The docs.** Spec deltas and the test guide `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (AC9), and the agent README and guide text of `set_name`.

### Seams

- A to C, E: `entityNames(model): Map<Id, string>` of `@thrashplay/wishem-core`.
- B to D, F: the input type `<store>/set-entity-name` and `StoreInputs.setEntityName`.
- F to G: the props of `EntityList` for the rename state (`initialRename` for the style guide).

### Tasks (one line each)

1. `core`: `entityNames` with the numbers, and the entity label of `problem-thing`; unit tests, README.
2. `core`: `set-entity-name` (common logic with `set-asset-name`); unit and hub tests, README table.
3. `agent`: `name` of each entity in `query`, and the tool `set_name`; tests, README, guide.
4. `workbench-app`: `entity-name.ts` on `entityNames`, in each place that shows an entity name; tests.
5. `workbench-app`: the rename state of a row and the `set-entity-name` input from `ProductPanel`; unit tests and a session test that `state.json` has the name.
6. `workbench-app`: the style guide entries of the rename state, with screenshot and axe tests.
7. Docs: the test guide of the milestone and the spec deltas that tasks 1-6 do not already hold.

Dependencies: 3 needs 2. 4 needs 1. 5 needs 2 and 4. 6 needs 5. 7 needs 1-6.

### Decomposition (rule 2 of "The size of a plan")

7 tasks: not more than 9. But one condition of rule 2 is true: **the part A+B+C+D (tasks 1-3, `core` and `agent`) can merge alone**. With it, a wish renames an entity, the agent reads the name, and the problems panel shows the default names. It needs no UI and no open issue. #1904 was split the same way (store inputs first, the row later).

The part E+F+G (tasks 4-6) needs tasks 1-2. It also touches `EntityList.tsx`, which these open items change:

- #1654 (open, no PR): the keys and the right-click menu of the entity list. GitHub has #1665 blocked by #1654. F2 goes next to the keys of #1654.
- PR #2001 (#1917, open): the filter of the entity list changes `EntityList.tsx` and its test.

Proposed split for the lead agent:

- **1665a** (`core`, `agent`): tasks 1-3, plus its spec deltas and the agent part of the test guide. It can start now.
- **1665b** (`workbench-app`): tasks 4-6, plus the UI part of the test guide. Blocked by 1665a, #1654, and the merge of #2001.

The lead agent can keep one change (rule 3). Then the UI tasks wait for #1654 and #2001 in any case.

### Things outside the scope (reported, not done)

- The look of the rename state: `openspec/config.yaml` wants a brainstorm with the owner for a UI change. The autonomous flow records a decision instead. The proposal is a text box in the row, with the `ui` text input and the existing tokens.
- The agent has no tool for `set-asset-name` today. `set_name` of part D covers assets too.
