# Design record

This file holds text that no implementer needs: the outline, the alternatives, and the overlaps with other work.

## The outline

Written before the design, on 2026-12-10.

Parts:

- **A. The name rule in `core`.** `nameOf` and `isNameField` move from `workbench-app/src/components/entity-name.ts` to `core` (`src/names.ts`). `workbench-app` imports them from `core`.
- **B. The input `set-asset-name`** (`core`). It writes the name field of the asset. When the asset has no `Name` field, it adds the component type `Name` (when no such type exists) and a `Name` component. An empty name clears each `Name` value of the asset.
- **C. `remove-asset` with `clear: true`** (`core`). The same input clears each `asset` value, removes each `asset-list` item, and removes each `image-list` candidate that names the asset.
- **D. The name in the tool `query`** (`agent`). Each asset of the result has `name` when it has a name.
- **E. The test guide** (`command`). A guide test with the command as a child process.

Seams:

- A to B and D: `nameOf`, `isNameField`, `nameFieldOf` of `@thrashplay/wishem-core`.
- B and C to E: the input types `<store>/set-asset-name` and `<store>/remove-asset` with `clear`.

Tasks (one line each):

1. `core`: the name rule and `set-asset-name`, with unit and hub tests, the README, and `workbench-app` on the rule of `core`.
2. `core`: `remove-asset` with `clear: true`, with unit and hub tests and the README.
3. `agent`: `name` in the result of `query`, with tests and the README.
4. `command`: the guide test of the test guide.

Dependencies: 2 needs no other task. 3 needs 1. 4 needs 1 and 2. No open dependency outside the change (#1434 is closed).

Decomposition (rule 2 of "The size of a plan"): 4 tasks. No part can merge alone with a use: ruling R1 of #1666 already made this change the part "A core inputs". So this planner goes on to the full plan.

## Rejected: `Asset.name`

A property `name` on an asset, outside the components, was proposed in #1666 (D1). It is rejected. It is state outside a declared component field. This goes against rule R6 (each kind of thing is declared, and the inspectors come from the declarations) and against the direction of rule R4. It also splits the shared form `ComponentOwner` of an entity and of an asset: "An asset is made of components, as an entity is" (#1666).

## Rejected: a rename of the asset file by the host

A rename of the asset file (for example `assets/ring.png` to `assets/gold-ring.png`) as the name of an asset is rejected. A host rename is not one input, so one undo cannot remove it (#1591, undo rule 3). The asset files belong to the host (#1434, D3). The stem of the first asset file stays the second item of the label order of an asset.

## Alternatives of the design

- **The store makes the new IDs.** Rejected. `apply` must give the same part at a replay ("The same inputs give the same model"). A random ID in `apply` breaks the replay. An ID derived from the asset ID (for example `c_` and the UUID of the asset) is deterministic, but it can collide with an ID that a person wrote, and a fixed ID of the type `Name` is the same in each project. The caller makes the IDs, as for `add-asset` and `add-component`.
- **`ids` always required.** Rejected. A caller that renames an asset that already has a `Name` field needs no new ID. The store refuses the input only when it needs an ID that the payload does not have.
- **An empty name clears only the field that `nameOf` reads.** Rejected. When the asset has a second `Name` field with a value, `nameOf` then gives that value, and the asset keeps a name after the clear. The clear removes each `Name` value of the asset, so the label falls back to the file stem.
- **A new `Name` component at the start of the asset.** Rejected. It changes the index of each other component, and `nameOf` reads the first `Name` field, which is this component only when the asset has no other one. The store adds the component at the end.
- **Add a second type with the label `Name` when the type `Name` has no `Name` field.** Rejected. The model then has two types with the same label: the validation warns of it on `main`, and #1649 refuses it. The store refuses the input, and the person corrects the type `Name` first.
- **Keep `nameOf` in `workbench-app` and copy it in `core`.** Rejected. Two copies of one rule can differ. `core` owns it, because the store and the tool `query` need it.

## Overlaps with other work

- #713 (`RemoveCheck` and the product panel) and #1591 (undo) touch the same panel files. This change changes no file of the panel UI. Only `entity-name.ts` of `workbench-app` changes; it imports `nameOf` from `core`.
- #1649 (open change) adds inputs to `core/src/store.ts` and requirements to `wishem/core/store`. Its requirements are different. The second change to merge gets a merge of the two `OPERATIONS` lists, `handlers`, `StoreInputs`, and the README table of the inputs. The plan of #1649 makes the validation refuse two component types with the same label (its store scenario "A label that another type has"). This change never adds a second type with the label `Name`: `set-asset-name` refuses the input when the type `Name` has no `Name` field. So the two rules do not conflict. On `main` the validation only warns of two types with the same label (`core/src/validate-model.ts`); the plan of #1649 says that `main` refuses them.
- The change D of the split of #1666 (rename, replace, remove in the asset row) uses `set-asset-name` and `remove-asset` with `clear: true`.
- Open `Bug` issues of `app:wishem` on 2026-12-10: #1689, #1690, #1691, #1693, and #1832 touch assets or names, but none of them touches the store, the name rule, or the tool `query`. This change does nothing about them.
