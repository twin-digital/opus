# Design record

No implementer needs this text.

## D1: Alternatives

- A source in the workbench process (`host-nodejs`) that sets a key `tasks` of the part `problems`. Rejected: the part `tasks` is already on the page, so a page source is less code, needs no new input, and follows a rewind with no extra step. `joinProblems` names the page lists as the place of a page source.
- A warning row for each entry with a `cycle`. Rejected: one refused write would give two rows for one fault.

## D2: The reason

The file of a row is relative to its model folder, and `<script>.ts` would name a file of the product scripts in the rows of #1639. A thing of the workbench model would be the same kind as a thing of the product model. The plan #1640 (go to a problem) opens the file and selects the thing of a row. A row of the workbench with a file or a thing could open the wrong file or select a thing of the wrong model. So the row has neither. The message names the script.

## D3: The reason

The warning of a cycle of references in the workbench model (step 7 of #976) is a problem of a workbench model file. `docs/designer-guide.md` says that such problems show in the terminal only. To show them needs a second key of the part `problems` and a way to tell the two model folders apart in the column `File`. That is a separate decision. The planner reports it to the lead agent as a finding outside the scope.
