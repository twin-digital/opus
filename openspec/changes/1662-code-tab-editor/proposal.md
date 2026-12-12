---
issue: https://github.com/twin-digital/opus/issues/1662
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The tab `Code` of the component type panel shows the script as read-only text, and at 900 pixels of height it shows 3 lines (review #1613, finding F2, change 4). The agent changes code with `writeScript` and `writeView`, which check the code first. A person has no path in the workbench to change and save code.

## What Changes

- The tab `Code` is an editor for the script (`.ts`) and each view (`.tsx`) of a product component type. The editor is CodeMirror 6, with TypeScript and TSX syntax, line numbers, and its own undo.
- `Save` and Ctrl+S save the file. The save runs the code check of `agent` and writes the code file as one input of the hub, through the code part, like `writeScript` and `writeView`. A save with problems, also a syntax error, is written. The problems show at their lines and in a list below the editor.
- The editor shows `Not saved` while its text differs from the file. A close of the panel with text that is not saved asks first.
- A change of the file outside the editor (a wish, a text editor, an undo, a rewind) shows in the editor when it has no text that is not saved. Otherwise a message gives two choices: keep the text of the editor, or load the file.
- The editor takes the free height of the panel, at least 15 lines.
- The marked line of a go-to (#1640) shows in the editor.
- `agent`: the tool server gets `saveCode`, the save of a person. The workbench gets the route `POST /@wishem/code/save`.
- New catalog entries: `@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/lang-javascript`, `@codemirror/lint`, and `@lezer/highlight`.

## Capabilities

### New Capabilities

- `wishem/workbench/code-editor`: the editor of the tab `Code`: the files that it edits, the save and its outcomes, the mark of text that is not saved, a change outside the editor, the check before a close, the keyboard, the height, and the route `POST /@wishem/code/save`.

### Modified Capabilities

- `wishem/workbench/component-type-panel`: the tab `Code` edits the script and the views; the layout of the panel; the focus order of the tab `Code`.
- `wishem/agent/code-write`: `saveCode` writes the code of a person, with its problems, as an input of the source `code-editor`.
- `wishem/design-system/component-catalog`: the code editor and its states in the style guide.

## Impact

- Packages: `agent` (`saveCode`), `workbench-app` (the editor, the tab `Code`, the check before a close, the route). `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` depend on `workbench-app` and get a patch.
- No new process, part, or package. The input type `code/setFiles` exists. The hub port `code-editor` is new.
- Builds on #1640 (the files of the tab `Code`, the select `File`, the marked line) and #1649 (the panel). The apply starts after #1640 is merged.
- For wishes: the agent reads a hand save as a hand edit (`changedBy: "person"`), and `Undo last wish` counts it as a later change.
