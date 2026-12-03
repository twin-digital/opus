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
- **A base text (optimistic check) on a write.** Rejected: the record keeps each version, and a rewind gives a lost hand edit back. The warning of D6 tells the agent before it writes.
- **checkScript and checkView stay on the files.** Rejected: a check could pass and the write of the same code fail, in the 50 ms before the storage takes a hand edit, or when a file is not state.

## The warning of a hand edit (D6)

R12 (Agreed) says that the system warns before a reapply destroys a hand edit. The agent reads the code before it writes it (rule of the system prompt), so the warning in the result of the read comes before the write. The status of the panel (#878) can use the same function.

The walk follows the rewinds: the state after a rewind with the target `t` is the state after the input `t`, so the inputs between `t` and the rewind are not the cause of the current text.

## The comments of the plan of #1013

- "A removal by a wish of a path that was once held is also held": a tool does not remove code. An undo of a wish removes a file that a write added. When that path was a file that was not state at the position of the rewind, the storage keeps it, with one line. The spec scenario "A path that was not state" of `wishem/workbench/code-state` and step 6 of the test guide cover it. The tool refuses a write of a path whose file is on the disk and not in the state (D4).
- "L1: a tool must refuse a write of a view of the installed workbench": D4 item 2.

## The question rule

No question to the owner. Each decision has one option that is clearly better, or is easy to change later (a text of a result, a key of a sidecar).
