# Design

## Context

See proposal.md (Why). The state on `main`:

- `writeScript`, `writeView`, `editScript`, and `editView` (`agent/src/tools/write-code.ts`) send one `set-files` input of the code part of the target (`code` or `product-code`). Their refusals come before the input: the name rule, the target and the folder, a read-only folder, no code part, a name that differs only in case, a file on the disk that is not state (`codeEntryExists`), and a helper file. A `verify` of `submit` (`agent/src/tools/change.ts`) stops the input when a person changed a file of the write.
- The code storage removes a file for a `set-files` input of `null`, and keeps the replaced file. `removePlayTest` (`agent/src/tools/kept-play-tests.ts`) uses this path. The undo of a wish rewinds each input of the wish, so it brings a removed file back. The change list (`agent/src/runner/undo.ts`, `itemsOf`) works by path.
- The tool `reply` (`agent/src/tools/reply.ts`, `answerProblem`) counts each live input of the wish on a code part as a change of its target. `sessions.ts` runs the same check again when it gives the kept answer.
- No tool removes a script or a view. In run c02 a compare view of the workbench stayed after a repair wish.
- The change `2147-agent-helper-files` (PR 2193, not merged) adds `removeHelper`, `importersOf` in `src/tools/helper-files.ts`, and `src/tools/code-refusals.ts` with the refusal functions of `write-code.ts`. It also edits `write-code.ts`, `schemas.ts`, `mcp.ts`, the tool-list test, the system prompt, and the tool list of the spec `wishem/agent/tool-server`. This change does not depend on it. See "Risks / Trade-offs".

## Goals / Non-Goals

**Goals:**

- The agent removes each script and each view that it wrote only for a try, in the same wish, with one undo that brings the files back.
- A try file in a target that the wish does not otherwise change needs no tag in the reply.

**Non-Goals:**

- A list of scratch files in the workbench (rejected in D1).
- The removal of a helper file (`removeHelper` of #2147).
- A refusal for a script whose sidecar holds a stored wish of the designer. The undo of the wish brings it back. See "Risks / Trade-offs".

## Decisions

### D1: The agent removes its try files (ruling R1)

The rulings of #2285 (`reports/2285/2285-plan-rulings.txt` of the state folder): R1 chooses option (a), the tools `removeScript` and `removeView` and a system prompt rule. R2: the planner goes on with R1, and the owner gets no Question issue. The lead records the decision in the review issue of the milestone [WSH] Design trial fixes.

Reason: the hub and the code storage already remove a code file with one `set-files` input of `null`, keep the replaced file, and undo it, as `removePlayTest` does. So (a) is small. Option (b), a list of scratch files in the workbench, needs a new mark in the state and a new UI, and leaves the files in the project. The c02 report (request 8) shows a compare test that the agent wrote and did not remove. Option (a) removes the cause.

### D2: removeScript and removeView

A new module `agent/src/tools/remove-code.ts` holds both tools, over one function `remove(context, tool, args, kind)`. It has its own table of the two kinds (role, code suffix, sidecar suffix, kind word) and its own `refusal`. It does not edit `write-code.ts`, so it has no conflict with PR 2193. The steps, in this order:

1. The name rule, the target (`NO_PRODUCT`), the folder, and the read-only folder, with the texts of `write`, but with `was not removed` in place of `was not written`.
2. No code part: `The <target> has no code part, so the <kind> <name> was not removed.`
3. A name that differs only in case: the loop of `write` over the code file and the sidecar. A file whose suffix differs only in case gives `The file <role>/<other> differs only in case from <role>/<file>. Rename the file <role>/<other> to <file>.` Else `The name <name> differs only in case from the <kind> <other name>. Use the name <other name>.`
4. A file on the disk that is not state: for the code file and the sidecar that the state does not have, `codeEntryExists`. Text in the spec.
5. A helper file: the state has `<name>.ts` (or `<name>.tsx` for a view) and no sidecar of the name.
6. No file of the name in the state: `The <target> has no <kind> <name>.`
7. Importers (D3). With one or more: `The <kind> <name> was not removed, because these files import it: <list>.` The list is in code-point order, joined with `, `.
8. `submit` with one `set-files` input of `{ <path>: null }` for each of the two files that the state has, `verify` of D4, and `extra` `{ files }` (the paths in the order code file, sidecar).

A sidecar with no code file (the state has only `<name>.script.json`) is removed alone. A closed session and a refusal of the hub give the results of `submit`.

### D3: The files that import a code file

A new module `agent/src/tools/code-importers.ts` holds `codeImportersOf(texts, file, kind)`. `texts` is `codeTexts(part, role)`: the texts of the folder by their path in the folder. For each code text of the folder except `file` (`isCodePath` of `check/resolve.ts`), it reads each specifier with `importsOf`, keeps the relative ones (`isRelativeSpecifier`), and resolves each with `resolveRelative(specifier, from, kind, lookup)`. `lookup` gives the text of a path of `texts`, else `null`. A file is an importer when one specifier resolves to `file`. It reads no file of the disk, and it does not follow imports further. The result is in code-point order.

### D4: A hand edit before the input

The tool reads the part before step 3. `verify` reads it again, and refuses when the text of the code file or of the sidecar differs: `The <kind> <name> changed while the removal ran, so it was not removed. Read it again.`

### D5: A try file is no change of its target for reply

Without this decision, a try view of the workbench in a wish that changes only the product forces a reply tag `workbench`. That breaks the rule "The reply names only the files that stay" (D6). So:

- `SessionState` gets `added?: Set<string>`, with keys `<part id>:<path>`.
- `submit` reads the part of a code target before the input. After the hub accepts a `set-files` input of a code part (`codeParts.workbench` or `codeParts.product`), it adds each path with a text (not `null`) that the part did not have before the input. `submit` gets `session` and `codeParts` in its context.
- `answerProblem` takes `added`. A live input of the wish on a code part counts as no change of its target when each path of its `files` is a try path: its key is in `added`, and the last live input of the wish that sets that path sets `null`.
- `sessions.ts` gives `state.added` to `answerProblem` in `answer()`.

The wish entry still counts each input in `changes`, and the undo still rewinds both inputs, with no net change of the files.

### D6: The guide and the system prompt

`prompt/system.md`, section "Your tools", after the line of `editView`:

- `` `removeScript`: removes the code and the sidecar of a script. The undo of the wish brings the files back. ``
- `` `removeView`: removes the code and the sidecar of a view. The undo of the wish brings the files back. ``

Section "Rules", after the rule "Correct each problem of a check, and check again. …": the rule of the spec requirement "The system prompt gives the rule for code of a try", word for word.

The topic `script-api` (the paragraph of the code tools) adds: `Use removeScript to remove a script that a wish no longer needs, for example a script that you wrote only for a try. removeView does the same for a view.` The topic `view-api` adds the same sentence for `removeView` and `removeScript`. The topic `workbench-and-product` adds to the line of the code tools: `removeScript and removeView remove a script or a view of the target. One undo of the wish brings it back. A view of the installed workbench cannot be removed.`

The delta spec of `wishem/agent/guide` modifies the scenarios of "The guide and the system prompt give the tools that write code", and puts the names of the two tools in the new requirement "The guide and the system prompt give the tools that remove code". Reason: the text of the requirement on `main` has 465 characters, and `openspec validate --strict` warns above 500.

The MCP descriptions (`mcp.ts`): `removeScript`: `Removes the code file and the sidecar of a script of the workbench or of the product, as one input of the wish. Refused when a file of the scripts folder imports it. Use it for a script that you wrote only for a try. The undo of the wish brings the files back.` `removeView`: the same for a view and the views folder. Both are `destructive: true`, after `editView` in the list.

## Interfaces

All in `@thrashplay/wishem-agent`.

```ts
// src/tools/schemas.ts
export const removeScriptSchema: z.ZodObject<{ target: typeof targetSchema; name: z.ZodString }>
export const removeViewSchema: typeof removeScriptSchema
export type RemoveCodeArgs = z.infer<typeof removeScriptSchema>

// src/tools/remove-code.ts
export const removeScript: Tool<RemoveCodeArgs>
export const removeView: Tool<RemoveCodeArgs>
// ok value: { ok: true; seq: number; files: string[] }

// src/tools/code-importers.ts
export const codeImportersOf: (texts: Readonly<Record<string, string>>, file: string, kind: CodeKind) => string[]

// src/tools/types.ts
export interface SessionState {
  openRequest?: OpenRequest
  asking?: AskingRequest
  added?: Set<string> // `<part id>:<path>`
}

// src/tools/reply.ts
export type AnswerContext = Pick<ToolContext, 'wish' | 'record' | 'stores' | 'codeParts'> & {
  added?: ReadonlySet<string>
}
```

## Examples

A removal (MCP `tools/call`):

```json
{ "name": "removeView", "arguments": { "target": "workbench", "name": "TryCompare" } }
```

```json
{ "ok": true, "seq": 412, "files": ["views/TryCompare.tsx", "views/TryCompare.view.json"] }
```

A refusal:

```json
{ "name": "removeView", "arguments": { "target": "product", "name": "Badge" } }
```

```text
The view Badge was not removed, because these files import it: Panel.tsx.
```

## Failure Modes

| Failure                                   | Behavior                                                                                                   | Recovery                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| A hand edit of a file before the input    | `verify` refuses (D4); no input                                                                            | The agent reads the files again        |
| The session closes before the input       | `The wish session is closed.`; no input                                                                    | None needed                            |
| The hub refuses the input                 | The error result of `submit` with the problems                                                             | The agent reads the problems           |
| A second call for the same name           | `The <target> has no <kind> <name>.`                                                                       | None needed; the removal is idempotent |
| A file of another folder imports the file | Not found by D3; the removal goes on; the check of that file shows the problem at its next write or reload | The undo of the wish                   |

## Package Impact

| Package                                  | Published or private | Bump  | Why                                                                                            |
| ---------------------------------------- | -------------------- | ----- | ---------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`               | private              | minor | D2 to D6: the tools `removeScript` and `removeView`, the reply rule, the guide, and the prompt |
| `@thrashplay/wishem-workbench-app`       | private              | patch | Its tool server serves the new tools                                                           |
| `@thrashplay/wishem` (workbench-archive) | private              | patch | It ships the agent, so it serves the new tools                                                 |

Changesets: `2285-01-remove-code-tools.md` (agent minor), `2285-02-reply-try-files.md` (agent patch), `2285-03-try-rule.md` (agent patch), `2285-04-dependents.md` (workbench-app patch, workbench-archive patch).

The READMEs change in Task 1: `agent/README.md` gets a section "The remove tools" after the section of `editScript` and `editView`, and `docs/architecture/README.md` names `removeScript` and `removeView` with the tools that send one `set-files` input of the wish.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- The tool tests are in the new file `src/tools/remove-code.test.ts`. They use `rig`, `Setup` (with `holdBeforeSubmit`), and the constants of `src/tools/write-code-test-support.ts`. The scenarios "The change list shows a removal" and "Undo of the wish" use `startAgentFixture` and `createScriptedAdapter`, as the test `one undo of the wish` of `src/tools/kept-play-tests.test.ts` does. Do not copy a helper. A test reads the result, the record, and the files of the part, not internal calls.
- A test of `codeImportersOf` is in `src/tools/code-importers.test.ts` and needs no checker: a static import, an `export from`, a `.js` path to a `.ts` file, a dynamic import, and a file that imports nothing.
- The test of the tool list is the test `names the … tools, with their annotations` of `src/tool-server.test.ts`.
- The fixture test of a repair wish is in the new file `src/tools/remove-code.wish.test.ts`. It uses `startAgentFixture` of `src/test-support.ts` and `createScriptedAdapter`. The scripted calls: `writeView` of the workbench view `TryCompare` (a view with no import, for example `const TryCompare = () => <p>try</p>` with a default export, and a sidecar of the component type `CT` of `src/test-support.ts`), `checkView` of the same code, `removeView` of `TryCompare`, `writeScript` of the product script `Count` with `COUNT_TEN`, and `reply` with one change of the target `product`. Result: the wish ends `done`, the part `code` has no `views/TryCompare.tsx` and no `views/TryCompare.view.json`, the answer of the wish has one change, of the target `product`, and no text of the answer names `TryCompare`. Then the undo of the wish: `Count.ts` has the text that it had before the wish, and `TryCompare` does not come back.
- The test of the restored values uses a `Count.ts` before the wish that differs from `COUNT_TEN`.

## The test guide

The expected results are the results after the change. Each step uses the root of the worktree as the working folder and Node.js 26. Each step is also an automated test. Run each command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/code-importers.test.ts src/tools/remove-code.test.ts`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tool-server.test.ts -t "names the"`. Result: the list has `removeScript` and `removeView` after `editView`.
3. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/reply.test.ts src/sessions.test.ts`. Result: each test passes, with the tests of a try path.
4. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/remove-code.wish.test.ts`. Result: the repair wish ends with no try file in the state and none in the answer.
5. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/system-prompt.test.ts src/guide-topics.test.ts`. Result: each test passes, with the tests of the rule of a try and of the names of the two tools.

The tests of steps 1 to 4 do not start a checker process except through `rig` and the fixture, which use the shared checker. The margin rule applies to the fixture test: each wait has its own limit (`within`), at least 3 times the expected time (about 3 s for the wish with one check), below the test timeout. Run each new test file 5 times: 3 plain, 2 under load.

## Risks / Trade-offs

- [PR 2193 (#2147) and this change both edit `schemas.ts`, `mcp.ts`, the tool-list test, the system prompt, and the tool list of the spec `wishem/agent/tool-server`] → The change that merges second rebases and puts the tools of both in the list. `codeImportersOf` and `importersOf` of #2147 have the same contract (the direct importers of a file in the folder, from the part texts). The change that merges second keeps one of them and uses it in both tools. The refusal texts of D2 can then move to `code-refusals.ts`.
- [The agent removes a script with a stored wish of the designer] → The undo of the wish brings it back. The prompt rule names only files that the agent wrote for a try. Report it as a finding if a trial shows it.
- [The agent does not follow the rule] → The tools only make the removal possible. The trial runs show if the rule works.
- [A try path keeps its key in `added` after the session] → The set lives in the session state, and the session ends with the wish.

## Migration Plan

No migration. The tools are new, and no state changes.
