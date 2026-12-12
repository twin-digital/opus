# Design

## Context

See proposal.md, "Why". The tool server of `@thrashplay/wishem-agent` registers each tool in `TOOLS` of `src/mcp.ts`. `writeScript` and `writeView` both call `write(context, tool, args, kind)` of `src/tools/write-code.ts`. In order, `write` does these steps:

1. Refusals before the check: the name, the target, the folder of the role, a folder that is only read, no code part, a name that differs only in case, a file on the disk that is not state, a helper file.
2. The check sidecar (`checkSidecar`), and the stored wish choice of a script (`storedWishOf`).
3. `checkSizes`, then `context.checker.checkCode`, then the problems result.
4. The written sidecar (`writtenSidecar`), the files that change, the unchanged result, and `submit` with `verify`. `verify` compares the code file and the sidecar of a new read of the part with `first`, the read of step 1.

`code` (the full text) is an input of steps 2 to 4. No other step reads it. The arguments of `writeScript` are `writeScriptSchema` of `src/tools/schemas.ts`. The arguments of `writeView` are `writeViewSchema`.

## Deviations from the outline of #1432 (part B)

- The outline keeps the stored wish rules with `writeScript`. Here `editScript` has the same stored wish rules and takes `sidecar` and `wish`, so an edit and a write of a script give the same result.
- The outline plans a scripted-adapter test that a small change uses an edit. The plan keeps it (task 3.1: the scripted adapter calls `editScript`, and the test reads the wish list and the undo). It adds an end-to-end test that calls `editView` through the MCP client of the start script (task 2.3), which shows the tool server of the start script.

## Goals / Non-Goals

**Goals:**

- A small change of a script or a view costs output tokens for the changed text only.
- One write path. An edit cannot have a check, a refusal, or a stored wish rule that a write does not have.

**Non-Goals:**

- An edit of a sidecar, an input map, or a helper file (a file with no sidecar).
- A line-based or diff-based format. A pattern match (a regular expression) in `old`.
- A change to the editor of the workbench, the state, or the hub. A person already changes a part of a file in the editor.
- The measurement of the time of a wish (#1432, part A).

## Decisions

### D1: The code source of the write path

`write` gets a fourth argument, `source: CodeSource`, in place of `args.code`:

- `{ code }` for `writeScript` and `writeView`.
- `{ edits, writeTool }` for `editScript` and `editView`. `writeTool` is `'writeScript'` or `'writeView'`, for the refusal text.

After the refusals of step 1, and before step 2, `write` calls `codeOf(source, kind, name, first[codePath])`. The result is the code text or a refusal. Steps 2 to 4 use that text with no other change. So `verify` compares with the same `first` that the edits used, and a hand edit of the code file during the check stops an edit (spec `wishem/agent/code-write` requirement "An edit has the refusals, the check, and the stored wish rules of a write").

The tool name of `submit` is the name of the called tool (`editScript` or `editView`). Each other text of a refusal stays the text of a write ("so the script Count was not written").

Alternative: a separate function that calls `writeScript` with the full edited text. Rejected: it reads the part two times, so a hand edit between the two reads is lost with no stop.

### D2: The apply of the edits

`applyEdits(code, edits, kind, name)` is a pure function of `src/tools/write-code.ts`:

- It applies the edits in order. Edit `n` (from 1) works on the text that edits 1 to `n - 1` gave.
- `old` is a plain text. The match is exact, with no change of the line ends or the white space.
- When `text.indexOf(old)` is `-1`, the result is the refusal `Edit <n>: the text of old is not in the code of the <kind> <name>, so the <kind> <name> was not written. Read it again.`
- When `text.indexOf(old, first + 1)` is not `-1`, the result is the refusal `Edit <n>: the text of old occurs more than one time in the code of the <kind> <name>, so the <kind> <name> was not written. Give more text around it.`
- Else it replaces that one occurrence with `new`. It uses `slice`, not `String.prototype.replace`, so a `$` in `new` stays as it is.

When `first[codePath]` is `undefined`, `codeOf` gives the refusal `The <kind> <name> has no code in the state, so it was not changed. Use <writeTool> for a new <kind>.` and calls no `applyEdits`.

### D3: The schemas and the registration

`src/tools/schemas.ts`:

- `editsSchema`: an array of 1 to 50 objects `{ old: z.string().min(1), new: z.string() }`. Descriptions: `old` "The exact text to replace. It must occur one time in the code, after the edits before it."; `new` "The text in place of old."; the array "The changes, applied in order.".
- `editScriptSchema = writeScriptSchema.omit({ code: true }).extend({ edits: editsSchema })`.
- `editViewSchema = writeViewSchema.omit({ code: true }).extend({ edits: editsSchema })`.

`src/mcp.ts` registers `editScript` and `editView` after `writeView`, with no `readOnly`, no `destructive`, and no `idempotent` (the annotations are `{ destructiveHint: false }`). An edit is not idempotent: a second call finds no `old`. Tool descriptions:

- `editScript`: "Changes parts of the code of a script of the workbench or of the product that the state has, then does what writeScript does with the new code. Each edit is { old, new }: old must occur exactly one time in the code, and the edits apply in order. Use it for a small change. Use writeScript for a new script or a large change. Takes sidecar, secrets, and wish as writeScript does."
- `editView`: "Changes parts of the code of a React view of the workbench or of the product that the state has, then does what writeView does with the new code. Each edit is { old, new }: old must occur exactly one time in the code, and the edits apply in order. Use it for a small change. Use writeView for a new view or a large change."

`prompt/system.md` lists the two tools after `writeView`, so that the test "The system prompt names the tools" passes in the same task:

- `` `editScript`: changes parts of the code of a script with `{ old, new }` edits, then checks and writes it as `writeScript` does. ``
- `` `editView`: changes parts of the code of a view with `{ old, new }` edits, then checks and writes it as `writeView` does. ``

`agent/README.md`: a new section "The edit tools" after "The write tools", with D1 and D2 in short: the arguments, the order, the exact match, the three refusals, and the shared path.

### D4: The rule of use in the prompt and the guide

`prompt/system.md`, the rule of the stored wish (the line that says "give the argument `wish` of `writeScript` for each script that you write"): change it to "give the argument `wish` of `writeScript` or `editScript` for each script that you write or edit". An edit of a script with a stored wish of the agent needs `wish` (spec `wishem/agent/code-write`, scenario "A stored wish of the agent"), so the agent that follows the prompt gives it at the first call.

`prompt/system.md`, the rule "Read the code first": add the sentence "For a small change of a file that the state has, use `editScript` or `editView`: give only the text that changes, with enough text around it to occur one time. Use `writeScript` or `writeView` for a new file or a large change."

`guide/script-api.md` (after the sentence of `writeScript`) and `guide/view-api.md` (after the sentence of `writeView`): "Use `editScript` (`editView`) for a small change of a script (view) of the state. Each edit is `{ old, new }`. `old` must occur one time in the code. An edit checks the code as a write does, and writes nothing when the check finds a problem. Use `writeScript` (`writeView`) for a new script (view) or a large change." Each topic names both edit tools.

`guide/sidecars.md`, the paragraph "`writeScript` and `writeView` write the sidecar with the code": add "`editScript` and `editView` write the sidecar in the same way, and write nothing when the check finds a problem."

`guide/workbench-and-product.md`, the list item of `writeScript` and `writeView`: add "`editScript` and `editView` change parts of the code, and the same rules apply." In the same file, the paragraph that gives the argument `wish` of `writeScript` names `editScript` also.

`docs/architecture/README.md`: the sentence "`writeScript` and `writeView` send one `set-files` input of the wish" names `editScript` and `editView` also.

## Interfaces

Package `@thrashplay/wishem-agent`, `src/tools/schemas.ts`:

```ts
export const editsSchema: z.ZodArray<z.ZodObject<{ old: z.ZodString; new: z.ZodString }>>
export const editScriptSchema: z.ZodObject // target, name, edits, sidecar?, wish?
export type EditScriptArgs = z.infer<typeof editScriptSchema>
export const editViewSchema: z.ZodObject // target, name, edits, sidecar?
export type EditViewArgs = z.infer<typeof editViewSchema>
```

Package `@thrashplay/wishem-agent`, `src/tools/write-code.ts`:

```ts
export interface CodeEdit {
  readonly old: string
  readonly new: string
}
type CodeSource =
  { readonly code: string } | { readonly edits: readonly CodeEdit[]; readonly writeTool: 'writeScript' | 'writeView' }
export const applyEdits: (
  code: string,
  edits: readonly CodeEdit[],
  kind: CodeKind,
  name: string,
) => { ok: true; code: string } | { ok: false; text: string }
export const editScript: Tool<EditScriptArgs>
export const editView: Tool<EditViewArgs>
```

`applyEdits` is exported for its unit tests. `src/index.ts` does not export it.

## Examples

A call of `editScript` and its result:

```json
{
  "target": "product",
  "name": "Count",
  "edits": [{ "old": "count + 1", "new": "count + 5" }]
}
```

```json
{
  "ok": true,
  "seq": 41,
  "files": ["scripts/Count.ts"],
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" },
  "warnings": []
}
```

The call edits the `Count.ts` of the sample product (`{ count: count + 1 }`, one time). The sidecar is in `files` when the `wishCode` changes (a script with a stored wish). An error result:

```text
Edit 1: the text of old occurs more than one time in the code of the script Count, so the script Count was not written. Give more text around it.
```

## Failure Modes

| Failure                                                     | Behavior                                                                  | Recovery                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------- |
| `old` not in the code, or in it two times                   | Refusal before the check, no input.                                       | The agent reads the code again and gives a longer `old`. |
| A hand edit of the code file between the read and the input | `verify` stops the write, no input.                                       | The agent reads the code again and edits again.          |
| A hand edit before the read                                 | The edit works on the hand-edited text and keeps it.                      | None needed.                                             |
| The wish session closes during the check                    | `SESSION_CLOSED` refusal, as for a write.                                 | None.                                                    |
| A second call with the same edits                           | Refusal "not in the code" when `new` does not hold `old`. Not idempotent. | The agent reads the code.                                |

## Package Impact

| Package                                | Published or private | Bump  | Why                                                               |
| -------------------------------------- | -------------------- | ----- | ----------------------------------------------------------------- |
| `@thrashplay/wishem-agent`             | private              | minor | D1 to D3: the new tools `editScript` and `editView`.              |
| `@thrashplay/wishem-agent`             | private              | patch | D4: the prompt and the guide give the rule of an edit.            |
| `@thrashplay/wishem-workbench-app`     | private              | patch | Its tool server serves the new tools.                             |
| `@thrashplay/wishem-workbench-archive` | private              | patch | It ships the agent, so its tool server serves the new tools.      |
| `@thrashplay/wishem-docs-check`        | private              | patch | It depends on the agent, so its tool server serves the new tools. |
| `@thrashplay/wishem-three-renderers`   | private              | patch | It depends on the agent, so its tool server serves the new tools. |

The file `docs/architecture/README.md` has no package and no changeset.

Changesets: `2148-01-agent-edit-tools.md` (agent minor), `2148-02-edit-tools-dependents.md` (workbench-app, workbench-archive, docs-check, and three-renderers patch), `2148-03-agent-edit-guide.md` (agent patch).

## The measurement

Criterion 10 of #2148 moves to #1432 part A. Reason: the credentials of the real model stalled, and the measurement is not a code behavior. The measurement runs one wish of the same project two times: with the edit tools, and with no edit tools (a build of the agent that does not register them). It records the time from the wish start to the end report, from the report of the wish in the wish list, and posts the two numbers on #1432. The measurement needs no input from #2136 (the time of each part of a wish): the time of the whole wish is enough. When #2136 has merged, the post also gives the time of each part.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- A unit test of an edit is in the new file `src/tools/edit-code.test.ts`. It uses `rig`, `Setup` (with `holdBeforeSubmit`), and the code constants (for example `COUNT_TEN`) of `src/tools/write-code.test.ts`. Move each of them that both files need to the new file `src/tools/write-code-test-support.ts`, and import it in both files. Do not copy a helper. A test reads the result of the tool and the files of the part, not the internal calls.
- A test of `applyEdits` needs no checker.
- The test of the tool list is `names the thirty tools, with their annotations` of `src/tool-server.test.ts`.
- The end-to-end test copies the pattern of `workbench-app/src/start.write-tools.test.ts` (the start script, an MCP client, each wait with its own limit through `within`).

## The test guide

The expected results are the results after the change. Each step uses the repository root as the working folder and Node.js 26. Each step is also an automated test. Run each command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/edit-code.test.ts`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tool-server.test.ts -t "names the"`. Result: the list has `editScript` and `editView` after `writeView`.
3. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/system-prompt.test.ts src/guide-check.test.ts`. Result: each test passes.
4. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.edit-tools.test.ts`. Result: the test "editView changes one part of a view, and keeps a hand edit" passes.
5. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/runner/attach.test.ts src/runner/undo.test.ts -t "editScript"`. Result: the test of the wish list entry (`tools: ['editScript']`, `changes: 1`) and the test of the undo pass.

The test of step 1 uses the `Count.ts` of `sample-product/scripts` and the `<p>{title}</p>` view code of `start.write-tools.test.ts`. The test of step 4 first writes that view code, with the line `// hand edit`, into `views/AppBar.tsx`, because the `AppBar.tsx` of the workbench has no `<p>`. The tests of steps 1, 4, and 5 start a checker or a workbench. Their limits follow the margin rule: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and no process stays after a pass or a failure. Expected time: about 2 s for a check, and about 1 s for the start of the workbench (limits as in `write-code.test.ts` and `start.write-tools.test.ts`). Run each new test file 5 times: 3 plain, 2 under load.

## Risks / Trade-offs

- [The agent gives an `old` that is too short] → The refusal "occurs more than one time" names the edit, and costs one call. The prompt tells the agent to give enough text around it.
- [A file with `\r\n` line ends] → The match is exact, so an `old` with `\n` does not match. The refusal tells the agent to read the code again, and `readScript` gives the exact text.
- [The agent uses a write for each small change] → The prompt rule (D4) asks for an edit. The measurement of #1432 part A can show the use.

## Migration Plan

No migration. The tools are new, and no state changes.
