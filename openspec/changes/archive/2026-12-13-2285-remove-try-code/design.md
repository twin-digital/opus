# Design

## Context

See proposal.md (Why). The state on `main`:

- `writeScript`, `writeView`, `editScript`, and `editView` (`agent/src/tools/write-code.ts`) send one `set-files` input of the code part of the target (`code` or `product-code`). Their refusals come before the input. A `verify` of `submit` (`agent/src/tools/change.ts`) stops the input when a person changed a file of the write.
- The code storage removes a file for a `set-files` input of `null`, and keeps the replaced file. The undo of a wish rewinds each input of the wish, so it brings a removed file back. The change list (`agent/src/runner/undo.ts`, `itemsOf`) works by path.
- The tool `reply` (`agent/src/tools/reply.ts`, `answerProblem`) counts each live input of the wish on a code part as a change of its target. `sessions.ts` runs the same check again when it gives the kept answer.
- No tool removes a script or a view. In run c02 a compare view of the workbench stayed after a repair wish.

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

Ruling R1 (`reports/2285/2285-plan-rulings.txt`): option (a), the tools `removeScript` and `removeView` and a prompt rule; R2: no owner question. Reason: the `set-files` `null` path of `removePlayTest` (`kept-play-tests.ts`) already removes and undoes a code file; a scratch list needs new state and UI and leaves the files.

### D2: removeScript and removeView

A new module `agent/src/tools/remove-code.ts` holds both tools, over one function `remove(context, tool, args, kind)`. It has its own table of the two kinds (role, code suffix, sidecar suffix, kind word) and its own `refusal`. It does not edit `write-code.ts`, so that file has no conflict with PR 2193 (#2147). If PR 2193 is merged when the apply starts, steps 1 and 2 use `readOnlyRefusal` and `noCodePartRefusal` of `code-refusals.ts` with `done = 'removed'`, and step 7 uses `importersOf` (D3). The steps, in this order:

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

If PR 2193 is merged when the apply starts, do not create this module or its test: use `importersOf(part, folder, file)` of `src/tools/helper-files.ts`. Else a new module `agent/src/tools/code-importers.ts` holds the async `codeImportersOf(texts, file, kind)`. It loads `check/resolve.ts` with a dynamic import at the call, so the import of the module loads no TypeScript (test `does not load typescript in the main thread of the workbench`). `texts` is `codeTexts(part, role)`: the texts of the folder by their path in the folder. For each code text of the folder except `file` (`isCodePath` of `check/resolve.ts`), it reads each specifier with `importsOf`, keeps the relative ones (`isRelativeSpecifier`), and resolves each with `resolveRelative(specifier, from, kind, lookup)`. `lookup` gives the text of a path of `texts`, else `null`. A file is an importer when one specifier resolves to `file`. It reads no file of the disk, and it does not follow imports further. The result is in code-point order.

### D4: A hand edit before the input

The tool reads the part before step 3. `verify` reads it again, and refuses when the text of the code file or of the sidecar differs: `The <kind> <name> changed while the removal ran, so it was not removed. Read it again.`

### D5: A try file is no change of its target for reply

- `SessionState` gets `touched?: Set<string>` and `added?: Set<string>`, with keys `<part id>:<path>`.
- `submit` reads the part of a code target before the input. After the hub accepts a `set-files` input of a code part (`codeParts.workbench` or `codeParts.product`), it adds each path to `touched`. It first adds to `added` each path with a text (not `null`) that is not in `touched` and that the part did not have before the input. So `added` holds no path that was there before the wish. `submit` gets `session` and `codeParts` in its context.
- `answerProblem` takes `added`. A live input of the wish on a code part counts as no change of its target when each path of its `files` is a try path. A try path has its key in `added`, and the last live input of the wish that sets it sets `null`.
- `sessions.ts` gives `state.added` to `answerProblem` in `answer()`.

The wish entry still counts each input in `changes`, and the undo still rewinds both inputs, with no net change of the files.

### D6: The guide and the system prompt

`prompt/system.md`, section "Your tools", after the line of `editView`:

- `` `removeScript`: removes the code and the sidecar of a script. The undo of the wish brings the files back. ``
- `` `removeView`: removes the code and the sidecar of a view. The undo of the wish brings the files back. ``

Section "Rules", after the rule "Correct each problem of a check, and check again. …": the rule of the spec requirement "The system prompt gives the rule for code of a try", word for word.

The topic `script-api` (the paragraph of the code tools) adds: `Use removeScript to remove a script that a wish no longer needs, for example a script that you wrote only for a try. removeView does the same for a view.` The topic `view-api` adds the same sentence for `removeView` and `removeScript`. The topic `workbench-and-product` adds to the line of the code tools: `removeScript and removeView remove a script or a view of the target. One undo of the wish brings it back. A view of the installed workbench cannot be removed.`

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
export const codeImportersOf: (
  texts: Readonly<Record<string, string>>,
  file: string,
  kind: CodeKind,
) => Promise<string[]>

// src/tools/types.ts
export interface SessionState {
  openRequest?: OpenRequest
  asking?: AskingRequest
  touched?: Set<string> // `<part id>:<path>`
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

## Failure Modes

| Failure                    | Behavior                             | Recovery      |
| -------------------------- | ------------------------------------ | ------------- |
| Hand edit before the input | `verify` refuses (D4)                | Read again    |
| Session closed             | `The wish session is closed.`        | None          |
| Hub refuses the input      | `submit` result                      | Read problems |
| Second call for a name     | `The <target> has no <kind> <name>.` | None          |
| Importer in another folder | Not found by D3                      | Undo the wish |

## Package Impact

| Package                                  | Published or private | Bump  | Why                                        |
| ---------------------------------------- | -------------------- | ----- | ------------------------------------------ |
| `@thrashplay/wishem-agent`               | private              | minor | new tools, reply rule, guide, prompt       |
| `@thrashplay/wishem-workbench-app`       | private              | patch | serves the tool server                     |
| `@thrashplay/wishem` (workbench-archive) | private              | patch | ships the agent                            |
| `@thrashplay/wishem-designer-driver`     | private              | patch | depends on the workbench archive           |
| `@thrashplay/wishem-docs-check`          | private              | patch | depends on the agent and the workbench app |
| `@thrashplay/wishem-three-renderers`     | private              | patch | depends on the workbench app               |

Changesets: `2285-01-remove-code-tools.md` (agent minor), `2285-02-reply-try-files.md` (agent patch), `2285-03-try-rule.md` (agent patch), `2285-04-dependents.md` (workbench-app, workbench-archive, designer-driver, docs-check, three-renderers: patch).

The READMEs change in Task 1: `agent/README.md` gets a section "The remove tools" after the section of `editScript` and `editView`, and `docs/architecture/README.md` names `removeScript` and `removeView` with the tools that send one `set-files` input of the wish.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- The tool tests are in the new file `src/tools/remove-code.test.ts`. They use `rig`, `Setup` (with `holdBeforeSubmit`), and the constants of `src/tools/write-code-test-support.ts`. The scenarios "The change list shows a removal" and "Undo of the wish" use `startAgentFixture` and `createScriptedAdapter`, as the test `one undo of the wish` of `src/tools/kept-play-tests.test.ts` does. Do not copy a helper. A test reads the result, the record, and the files of the part, not internal calls.
- A test of `codeImportersOf` is in `src/tools/code-importers.test.ts` and needs no checker: a static import, an `export from`, a `.js` path to a `.ts` file, a dynamic import, and a file that imports nothing.
- The test of the tool list is the test `names the … tools, with their annotations` of `src/tool-server.test.ts`.
- The fixture test of a repair wish is in the new file `src/tools/remove-code.wish.test.ts`. It uses `startAgentFixture` of `src/test-support.ts` and `createScriptedAdapter`. The scripted calls: `writeView` of the workbench view `TryCompare` (a view with no import, for example `const TryCompare = () => <p>try</p>` with a default export, and a sidecar of the component type `TRY_TYPE` of `src/test-support.ts`, which `addTryType` adds through the port `page` before the wish), `checkView` of the same code, `removeView` of `TryCompare`, `writeScript` of the product script `Count` with `COUNT_TEN`, and `reply` with one change of the target `product`. Result: the wish ends `done`, the part `code` has no `views/TryCompare.tsx` and no `views/TryCompare.view.json`, the answer of the wish has one change, of the target `product`, and no text of the answer names `TryCompare`. Then the undo of the wish: `Count.ts` has the text that it had before the wish, and `TryCompare` does not come back.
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

- [PR 2193 (#2147, not merged) adds `removeHelper`, `importersOf`, and `code-refusals.ts`. It and this change both edit `schemas.ts`, `mcp.ts`, `tool-server.test.ts`, `prompt/system.md`, `guide/script-api.md`, `guide/view-api.md`, `guide-topics.test.ts`, `system-prompt.test.ts`, `agent/README.md`, `docs/architecture/README.md`, and the tool list of the spec `wishem/agent/tool-server`. The tests of Task 1 use `write-code-test-support.ts`, which PR 2193 edits] → If PR 2193 merges first, step 1.0 of tasks.md applies. If this change merges first, see "Workflow follow-up" of tasks.md. In each case, the lists hold the tools of both.
- [The agent removes a script with a stored wish of the designer] → The undo of the wish brings it back. The prompt rule names only files that the agent wrote for a try. Report it as a finding if a trial shows it.
- [The agent does not follow the rule] → The tools only make the removal possible. The trial runs show if the rule works.
- [A try path keeps its key in `added` after the session] → The set lives in the session state, and the session ends with the wish.

## Migration Plan

No migration. The tools are new, and no state changes.
