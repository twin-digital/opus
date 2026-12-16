# Design record

The implementers do not need this file. The plan review and the final review read it.

## The editor (D1)

- CodeMirror 6: MIT. The set of D1 is 461 KB minified, 155 KB with gzip (esbuild, 2026-12-12, `@codemirror/view` 6.44.3, `@codemirror/lang-javascript` 6.2.5). It has a screen-reader model (`contenteditable` with `role="textbox"`), `aria-hidden` gutters, and the tab focus mode (Esc, then Tab). Selected.
- Monaco: above 2 MB, needs web workers and a loader in the vite build, and its accessible mode is a separate mode. Rejected for size and setup.
- A `textarea` with a line-number column: no syntax colors, no line marks inside the text, and no undo that survives a change of the file. Rejected: the issue asks for marks at lines.

## The save path (D2)

- A route of the workbench process that calls `ToolServer.saveCode`: one checker for the agent and the person, and the write goes through the code part as one input. Selected.
- The page sends `code/setFiles` through the link, then asks a route for the check: two steps, and the write happens before the check. Rejected.
- A wish session for each save: a save of a person would read as a change of a wish (`changedBy: "wish"`), and `Undo last wish` would undo it. Rejected.

## Save with problems (D3)

The issue says a person can save code with problems, also a syntax error, so that the person can stop and continue later. The agent tools keep their refusal. When the check cannot run (time, busy), the save writes with a note: the person asked to save, and a check that did not run gives no problem to refuse on.

## Drafts (D6)

The drafts live in the open panel only. A close with text that is not saved asks first (the issue). The drafts are not kept across a reload: the browser asks before a reload.
