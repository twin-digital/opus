# Tasks

## Task 1: The path rules of the project folder

Read: design.md "Context", D1, D2, "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/agent/project-files` requirement "The tools refuse a path outside the project folder"; spec `wishem/agent/project-files` requirement "The tools refuse a file that can hold a secret"; spec `wishem/agent/project-files` requirement "The tools refuse a file that git ignores"

Files: `nodejs/wishem/agent/src/tools/project-paths.ts` (new), `nodejs/wishem/agent/src/tools/project-paths.test.ts` (new), `nodejs/wishem/agent/src/tools/types.ts`, `nodejs/wishem/agent/package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`
Interfaces: produces `ProjectFolder`, `ProjectPathResult`, `resolveProjectPath`, `isSecretName`

- [ ] 1.1 Add `ignore: ^7.0.6` to the catalog of `pnpm-workspace.yaml` and `"ignore": "catalog:"` to the dependencies of `@thrashplay/wishem-agent`; run `pnpm install` and verify that `pnpm-lock.yaml` changes only for this entry
- [ ] 1.2 Write `project-paths.test.ts` with each scenario of the three requirements (the forms of a bad path, a link out, a link in to a file in the project, a link in to `.env`, each secret name in upper and lower case, a `hidden` file, the temporary file of a `hidden` file (`<file>.4242.ab12cd34.tmp` in the same folder), the three hidden folders at depth 2, a rule of the root `.gitignore`, a rule of a `.gitignore` in a sub folder, a folder rule `build/`, a file that does not exist); show the failing run
- [ ] 1.3 Add `ProjectFolder` to `types.ts` and implement `project-paths.ts` (D2); verify step 1 of the test guide passes

## Task 2: The tools listProjectFiles and readProjectFile

Read: design.md "Context", D1, D3, "Interfaces", "Examples", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/agent/project-files` requirement "The tools of the project folder are read-only"; spec `wishem/agent/project-files` requirement "A workbench with no project folder gives an error"; spec `wishem/agent/project-files` requirement "listProjectFiles lists the entries of a folder of the project"; spec `wishem/agent/project-files` requirement "readProjectFile gives the current text of a text file"

Files: `nodejs/wishem/agent/src/tools/project-files.ts` (new), `nodejs/wishem/agent/src/tools/project-files.test.ts` (new), `nodejs/wishem/agent/src/tools/schemas.ts`, `nodejs/wishem/agent/src/tools/types.ts`, `nodejs/wishem/agent/src/tool-server.ts`, `nodejs/wishem/agent/src/mcp.ts`, `nodejs/wishem/agent/src/tool-server.test.ts`, `nodejs/wishem/agent/src/test-support.ts`, `nodejs/wishem/agent/README.md`
Interfaces: consumes `resolveProjectPath`, `ProjectFolder`; produces `ToolServerOptions.project`, `ToolContext.project`, `listProjectFilesSchema`, `readProjectFileSchema`, the tools `listProjectFiles` and `readProjectFile`

- [ ] 2.1 Write `project-files.test.ts` with each scenario of the four requirements, and the refused entries that the list leaves out (a link out, `.env`, an ignored file, `.wishem/`, the temporary file of the secret store); show the failing run
- [ ] 2.2 Add `project` to `ToolServerOptions` and `ToolContext`, the two schemas, `project-files.ts` (D3), and the registration in `mcp.ts` after `readGame`; verify the tests of step 2.1 pass
- [ ] 2.3 Add the two names to the test `names the tools, with their annotations` and to its list of reads in `tool-server.test.ts`; verify step 2 of the test guide passes
- [ ] 2.4 Add the section `The project file tools` to `agent/README.md`. Change the lines "Each read tool has the argument `target`" and "A read tool reads no file of the disk" so that they except the two tools

## Task 3: The workbench gives the project folder to the tool server

Read: design.md "Context", D1, "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/agent/project-files` requirement "A workbench with no project folder gives an error"; spec `wishem/agent/project-files` requirement "The tools refuse a file that can hold a secret"

Files: `nodejs/wishem/workbench-app/scripts/start.ts`, `nodejs/wishem/workbench-app/src/start.packages.test.ts`, `nodejs/wishem/workbench-app/README.md`
Interfaces: consumes `ToolServerOptions.project`

- [ ] 3.1 Add the tests `gives the project folder and the secret file to the tool server` and `gives no project folder to the tool server for a workbench with no packages` to `start.packages.test.ts`; show the failing run
- [ ] 3.2 Give `project: { root: projectPackages.root, hidden: [<secret store file>] }` in the call of `startToolServer` when `projectPackages` is set; verify step 3 of the test guide passes
- [ ] 3.3 Add the option `project` to the list of what `startWorkbench` gives the tool server in `workbench-app/README.md` (line 103)

## Task 4: The guide and the system prompt

Read: design.md D4, "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/agent/guide` requirement "The guide and the system prompt tell the agent to read a file that the person names"

Files: `nodejs/wishem/agent/prompt/system.md`, `nodejs/wishem/agent/guide/workbench-and-product.md`, `nodejs/wishem/agent/src/guide-topics.test.ts`, `nodejs/wishem/agent/src/system-prompt.test.ts`, `docs/architecture/README.md`, `docs/designer-guide.md`, `.changeset/*.md` (new)
Interfaces: consumes the tool names of Task 2

- [ ] 4.1 Add tests to `guide-topics.test.ts` for the section `The files of the project` (each scenario of the requirement) and to `system-prompt.test.ts` for the two tool lines and the rule, and change the expectation at `system-prompt.test.ts:70-72` to the new sentence of `system.md:51` that names the two tools as tools with no `target`; show the failing run
- [ ] 4.2 Write the text (STE) of D4 in `system.md` (the two lines, the rule, and the sentence at line 51 that lists the tools with no `target`) and in `workbench-and-product.md`; verify step 4 of the test guide passes
- [ ] 4.3 Add one changeset for each row of "Package Impact" (one for the tools of `@thrashplay/wishem-agent`, one for the option of `@thrashplay/wishem-workbench-app`); verify `pnpm exec changeset status` lists both packages
- [ ] 4.4 Update `docs/architecture/README.md` (the tool server component, line 267, and the Workbench process row, line 117): the tool server reads the text files of the project folder, read-only, with the refusals of D2
- [ ] 4.5 Add the section `What the agent can read` to `docs/designer-guide.md` (near lines 174 and 528): the agent reads each text file of the project that git does not ignore, for a wish and for a file that the person edits by hand; the text goes to Anthropic; the person keeps a file from the agent with `.gitignore`, a secret name, or the secret store

## Workflow follow-up

- Break-test `@thrashplay/wishem-agent` (`project-paths.ts`, `project-files.ts`) before the final review.
- Archive the change after the final review.
