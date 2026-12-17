---
issue: https://github.com/twin-digital/opus/issues/1667
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A person who builds a game by hand cannot make a script or a view in the workbench. The tab `Code` of a type with no script says `This type has no script. Make a wish in the tab Wish to make one.` The reviewer of #1613 (findings F2 and F4, change 4) wrote 4 code files and 4 sidecars with prop maps by hand. The format of a sidecar and of a prop map is only in the guide folder of the agent.

## What Changes

- The tab `Code` of a product component type with no script shows the button `New script`. With no view, it shows `New view`. A type of the workbench shows neither.
- `New script` writes `scripts/<Name>.ts` and `scripts/<Name>.script.json` as one input. The code has one handler `start` that changes nothing. The sidecar names the component type and has a prop map with a prop for each field of the type.
- `New view` writes `views/<Name>.tsx` and `views/<Name>.view.json` as one input. The view draws the label of the type and the value of each field. The sidecar has the prop map of each field.
- The name comes from the label of the type: each word starts with a capital letter, and the workbench removes each character that is not a letter or a digit (`Health bar` gives `HealthBar`). When that name is in use, or the label gives no name, the tab asks for a name.
- The tool server checks the new code with the code check of the agent, and writes it through the code part, as a save of the editor does. The new code file opens in the editor.
- When the prop map of the shown script or view does not name each field of the type, the tab shows `Add to the prop map`. One click adds a prop for each such field to the sidecar.
- `Undo last change` or a rewind removes the new files. Each input of the source `code-editor` is one change step.
- The zero state of the tab `Code` names the two controls and the tab `Wish`.
- `agent`: `ToolServer.newCode` and `ToolServer.addProps`. `workbench-app`: the routes `POST /@wishem/code/new` and `POST /@wishem/code/props`.

## Capabilities

### New Capabilities

- `wishem/workbench/new-code`: the controls `New script`, `New view`, and `Add to the prop map` of the tab `Code`: when they show, the file name and the question for a name, the files that they write, the templates, the status line, the routes, and the undo.

### Modified Capabilities

- `wishem/workbench/component-type-panel`: the tab `Code` shows the new controls, the zero state has a new text, and the focus order of the tab `Code` has the controls.
- `wishem/agent/code-write`: the tool server writes a new script or view (`newCode`) and adds props to a sidecar (`addProps`) as inputs of the source `code-editor`.
- `wishem/workbench/change-undo`: an input of the source `code-editor` is a change step of one input.
- `wishem/design-system/component-catalog`: the style guide shows the tab `Code` with no script, with no view, with the question for a name, and with `Add to the prop map`.

## Impact

- Packages: `agent` (`newCode`, `addProps`, the templates, the change step of `code-editor`) and `workbench-app` (the routes, the controls, the style guide, the browser test). `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` depend on them and get a patch.
- No new process, container, package, or dependency. The routes use the relationship of the page to the workbench process that saves code.
- Uses #1662 (the editor, `saveCode`, the route `POST /@wishem/code/save`), #1649 (the fields of the panel), and #859 (the prop maps of product view sidecars while the workbench runs). #1673 needs `New view`.
- Fixes the fault of #2534 (the editor keeps the draft of a file that leaves the code part), because an undo of `New script` removes a file that the editor shows.
