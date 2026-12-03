# Design record

This file holds the text that no implementer needs: the reasons and the alternatives of the decisions of `design.md`.

## The outline

Three parts of the outline of #875 (comment on #1015): C1 the write tools, C2 the reads from the state, C3 the joined test guide. Three tasks, no part that can merge alone, so no split (rule 2 of "The size of a plan").

## Alternatives

- **The tool writes the files itself.** Rejected: the record would not hold the code, and no undo would restore it (decision 1 of #875). The code storage of #1013 is the one writer of the code folders.
- **Two inputs: one for the code and one for the sidecar.** Rejected: a rewind between them gives code with no sidecar, and one undo of the wish is less clear.
- **A check in the hub (a model rule of the code part).** Rejected: the check takes seconds and runs in a child process; the hub applies an input synchronously. A hand edit is also never checked (decision 2 of #875).
- **The tool writes the generated files.** Rejected: generated files are not state (decision 4 of #875), and an undo would leave them. The result gives `types` to the agent. #733 and #859 add the generators of the product.
- **The write waits for the file write and the reload.** Rejected for this change: the reads of the agent use the state, and the reload result belongs to the status of the panel (#878). A test waits for `onCodeSync`.
- **A base text (optimistic check) as an argument of a write.** Rejected: the record keeps each version, and a rewind gives a lost hand edit back. The warning of D6 tells the agent before it writes. The second read of D2 covers a hand edit during the check of one call.
- **checkScript and checkView stay on the files.** Rejected: a check could pass and the write of the same code fail, in the 50 ms before the storage takes a hand edit, or when a file is not state.

## The warning of a hand edit (D6)

R12 (Agreed) says that the system warns before a reapply destroys a hand edit. The agent reads the code before it writes it (rule of the system prompt), so the warning in the result of the read comes before the write. The status of the panel (#878) can use the same function.

The walk follows the rewinds: the state after a rewind with the target `t` is the state after the input `t`, so the inputs between `t` and the rewind are not the cause of the current text.

## The comments of the plan of #1013

- "A removal by a wish of a path that was once held is also held": a tool does not remove code, and it refuses a write of a foreign path (D4 item 4), so no write of a wish names a path that the storage holds as not state. One undo of the wish removes each file that a write added (#870 Result 2). The scenario "A path that was not state" of `wishem/workbench/code-state`, step 6 of the test guide, and Task 3.2 test the refusal with the hold point `onCodeSync`.
- "L1: a tool must refuse a write of a view of the installed workbench": D4 item 2.

## Reasons of the refusals (D4)

- Item 2: the code storage sends the disk text back after the write (L1 of #1013), so the write of the wish would be undone with no error.
- Item 3: the storage holds such a path (`cannot write`) on a file system with no case.
- Item 4: the storage does not write or remove a path that was not state, so one undo of the wish could not remove the code (#870 Result 2). A foreign path that a person later made state is state at the position of the wish, so one undo restores the text of the person.

## Moved sections of the design

### Goals / Non-Goals

Goals: the tools of C1 and C2 of the outline of #875, and the joined test guide (C3). One undo path: the record of the workbench (decision 1 of #875).

Non-goals: a tool that removes or renames code; the generated files of the product (#733, #859); the agent subsystem and the undo control (#876, #877); isolation of written scripts (#911).

### Data Model

No persisted schema changes, and no domain type changes. The record gets `set-files` inputs whose source is a wish ID. The `ReplacedFile` entity of #1013 also holds a hand edit that an undo of a wish replaced.

### Risks / Trade-offs

- [The result comes before the file write and the reload] → The agent reads the state, so its reads agree with the write. A test waits for `onCodeSync`, not for the result.
- [The walk of D6 reads the record] → At most 100000 inputs; it reads only the keys of `set-files`.
- [Two writes of a wish are two steps] → One undo of #876 rewinds to the position before the first one.

### Issues of the same files

- #1137 (Bug, `checkCode` with a folder that ends with `/`): the tools give resolved folders, so a write is not affected. Not fixed here.
- #1065 (Bug, the model folder storage writes over a hand edit): a write of code does not use it. A wish that also changes a definition and an undo of it write the definition file with that storage. The test guide edits no model file. Not fixed here.
- #979 (Bug, a message of the load): not touched. #941 (Bug, update part after a failed script process): the guide does not kill the script process. Not touched.
- #1063 (Bug, a cut of `test:ui` leaves the e2e server on its port) and #1039 (Bug, a browser test run that a timeout ends leaves its servers): the mode `--write-tools` has the same risk. Not fixed here.
- #911 (deferred): see "Security". #733, #859: see D3.

### The files that #901 and this change both touch

- `agent`: `src/mcp.ts` (`TOOLS`: `writeScript` and `writeView` after `checkView`, before `addComponentType`), `src/tools/types.ts`, `src/tool-server.ts`, `src/tools/schemas.ts`, `src/tools/query.ts` and `query.test.ts` (keep the assets of #901; replace only the source of the scripts and views), `src/test-support.ts`, `prompt/system.md`, `src/system-prompt.test.ts`, `src/guide.test.ts`, `src/guide-topics.test.ts`, `guide/script-api.md`, `src/tool-server.test.ts`, `src/index.ts`, `README.md`, `nodejs/wishem/CLAUDE.md`.
- `workbench-app`: `scripts/start.ts`, `scripts/e2e-server.ts`, `playwright.config.ts`, `.gitignore`, `src/e2e-server.modes.test.ts`, `docs/architecture/README.md` and `render.mjs`.

## The question rule

No question to the owner. Each decision has one option that is clearly better, or is easy to change later (a text of a result, a key of a sidecar).
