# Design record

The implementers do not need this file. The plan review and the final review read it.

## The write path (D1)

- Members of `ToolServer` with the port `code-editor`, next to `saveCode`: one checker, one port, the definitions of the model, and one input for the code and the sidecar. Selected.
- The page makes the files and sends them through `saveCode`: `saveCode` writes only a code file that has a sidecar, and never a sidecar. Rejected.
- The page sends `code/setFiles` through the link: no check, and a second copy of the rule of the prop map in the page. Rejected: AC 2 needs the check.
- A wish of the agent that writes the template: slow, costs a model call, and the change is a wish (`Undo last wish`). Rejected.

## The place of the templates (D2)

The issue proposed the templates in `workbench-app`. The tool server makes the prop map and runs the check, so the templates are in `agent`. The page only makes the name.

## The types of the view (D2, D4)

- The view imports `Props` from `./<Name>.view.gen.js`: the check gives the props of the map, also after `Add to the prop map`, with no edit of the view. Selected.
- The view declares its own `interface Props`: the designer guide gives this for a project view (#733), but each new prop needs an edit of the interface, and the template must copy the type rule of the generator. Rejected.

## The names of props (D3)

The generator refuses a map in which two fields give one name. A new field whose name the map has (for example a field that a person removed and added again) would then never get a prop through the workbench. A number suffix keeps each call able to write.

## Add to the prop map (D8)

- One callout for the shown file, one click for each field with no prop. Selected: the issue says one click; the person removes a prop that is not wanted in a later change of the sidecar.
- One button for each field: more controls, and the issue gives one control. Rejected.
- A callout for each sidecar of the type at the same time: the tab shows one file at a time, so the shown file selects the callout. Rejected.

## One change step for each input of `code-new` (D7)

Without it, `New script` and then `New view` are one step, and one undo removes both. A step of one input matches a page input.

- One step for each input of `code-new`, a second port with its own source: the saves of the editor keep their step. Selected: the decision is in the plan (autonomous decision, recorded in the review issue).
- One step for each input of `code-editor`: also changes the step of the editor saves of #1662, which the issue does not ask for. Rejected.

## Workbench types

The editor of #1662 edits only product files. The views of the installed workbench are only read. So the controls are for the product only.

## The reload of the views folder (D12)

- Keep the reload and restore the place of the page from sessionStorage, and stop a write that reloads while a draft is dirty. Selected: page only, AC 3 needs no HMR.
- No full reload for a write of the source `code-new`, the stage loads the view by HMR: the stage loads its view list and the styles only at page load, so this is a change of the stage spec and of `start.ts`, and #1673 AC 3 owns it. Rejected.

## The issue text

AC 7 names `Undo last wish`. A file that a person makes is a change of a person, and `Undo last wish` undoes only a wish. The plan uses `Undo last change` (the bar `Changes`), which undoes the last change of a person.
