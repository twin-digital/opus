# Design record

This file holds the text that no implementer needs: the outline, the rulings, and the alternatives.

## The outline and the rulings

The outline (`/workspace/.agent/wishem/reports/951/plan/951-outline.txt`) had two parts that can merge alone: the status in views (A) and out of date (B). The lead kept one change (ruling O1, rule 3 of "The size of a plan": B has two tasks, and a second change repeats a final review). The lead moved the Godot part to #1273, because the owner paused Godot work (O2). O3 accepted the decisions that a user sees. O4 gave port 4208. O6 sends the refusal of `tasks/result` from a client of the link to #949.

## Alternatives

- **The view gets the raw entry of the part `tasks`.** Rejected: the entry holds `props`, `digest`, `version`, `pending`, and other fields that are internal to the runner. A view would depend on them. `TaskView` is a small contract that the three renderers can give.
- **`wishem.task` gives no value for a component with no entry.** Rejected: each view would need a test for no value. `IDLE_TASK` is the meaning of "a component with no entry is idle" of #949.
- **The `tasks` subsystem compares the props by name.** Rejected: it does not know the prop map of a script. The update subsystem knows it when the result applies, so it records field IDs, and the `tasks` subsystem compares field values of the store.
- **The hash covers each prop of the mark.** Rejected: a result that writes its own `image` would make the component out of date at once. The hash covers only the props that the result does not write.
- **SHA-256 for `propsHash`.** Rejected: `update` uses no Node.js API, and `crypto.subtle` is async. The hash only compares two states of one project; FNV-1a with 64 bits is enough.
- **A failed run clears out of date.** Rejected: #948 saves "the hash of the props of its last successful result", so the mark stays until a successful result.
- **The task storage in `host-nodejs`.** Rejected: `host-nodejs` would need the types and the input names of `update`, a new dependency between packages. `construct-manager` already depends on `update` and holds the script host that attaches the runner.
- **The source check of `tasks/restore` in the link (`refusedInputs`).** Rejected: `startConstruct` has no option for more refused inputs. The model subsystem sees the source of each input, also in a replay.
- **Two UI options that were not taken.** (1) A `Callout` for each state, with the status as its title: too large for a view that shows a picture, and a callout for "Idle" is noise. (2) Only a text line with no badge: it does not match the status badges of the catalog (`ScriptStatusBadge`, `InstallStatus`), and a colour role helps to see a failure fast.
- **The stage refuses `tasks/stop`.** Rejected: a product view on the stage could not stop its task, and the product page of a build can. The stage passes only the two input types that a view needs.

## Probes

The planner ran no code. The facts of `main` come from a read of `renderer-react/src/view-tools.ts`, `Renderer.tsx`, `renderer-pixi/src/renderer.ts` and `types.ts`, `renderer-godot/godot/wishem/renderer.gd` and `main.gd`, `workbench-app/src/tools/stage-input.ts`, `scripts/start.ts`, `construct-manager/src/construct-list.ts`, `host-nodejs/src/start-construct.ts`, and `hub/src/types.ts` at `188e9f77`.
