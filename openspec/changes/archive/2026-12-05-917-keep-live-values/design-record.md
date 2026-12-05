# Design record

Text that no implementer needs. The design holds the decisions.

## Proof on main

The proof on `main` (a2242899): `.superpowers/probe-917.diff.txt` adds tests to `construct-manager.test.ts` (paused `play`, count `25`). The result of the run is in `.superpowers/probe-main.txt` of the plan worktree, and the plan report copy is in `/workspace/.agent/wishem/reports/917/plan/`:

| Input to the workbench                        | Inputs that `play` got | Count after |
| --------------------------------------------- | ---------------------- | ----------- |
| `product/add-component-type`                  | `store/replace-model`  | 0           |
| `product/add-field`                           | `store/replace-model`  | 0           |
| `product/add-component`                       | `store/replace-model`  | 0           |
| `product/remove-component`                    | `store/replace-model`  | 0           |
| `product/remove-field`                        | `store/replace-model`  | 0           |
| `product/remove-component-type`               | `store/replace-model`  | 0           |
| `hub/rewind` past `add-component-type` (undo) | `store/replace-model`  | 0 (not 30)  |
| `product/replace-model` with a new type label | `store/replace-model`  | 0           |
| `product/set-field`, `product/add-entity`     | part inputs            | 25          |

Sources of the same reset, with the same cause: each agent tool that changes a definition or a component, a client input, a hand edit of a definition file or of `state.json` (the model-folder storage sends `product/replace-model`), an undo of a wish (a rewind of the workbench), and a step back (`stepBack` sends `productChanges(first.given, item.given)`). A code write (#1013, #1015) changes the part `code` or `product-code`, not `product`, so it sends no store input. The spec `wishem/workbench/code-state` already requires that a reload keeps the live state.

The probe is `.superpowers/probe-917.diff.txt` (tests added to `construct-manager.test.ts`, paused `play`, count `25`). The result of the run is in `/workspace/.agent/wishem/reports/917/plan/`.

## Rejected for D1

Rejected: map each definition change to the inputs that exist (`add-component-type`, `remove-component-type`, `add-field`, `remove-field`). No input changes a label or an order, and a changed field would need a removal and an addition. A hand edit of a label would still reset each live value.
Rejected: `clear-field` from the construct manager before the change. The construct manager knows only the authored values. A live value that a script set in a field with no authored value would stay, and the store would refuse the change.
