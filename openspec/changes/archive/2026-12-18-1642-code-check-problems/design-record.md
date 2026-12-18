# Design record

Text that no implementer needs. The decisions are in `design.md`.

## The alternatives of the recommendations

- R1: a method `checkFile` on `ToolServer` that uses the one checker of the tool server. It saves one process, but it changes `agent`, and a full pass of the panel fills the queue of the checker (at most 4 waiting checks), so a check of a wish can wait up to 10 s or get `busy`.
- R2: a watch of the two folders, as the key `scripts` does. It sees a file that the code storage refused, but its input differs from the input of the agent tools, so acceptance criterion 9 can fail.
- R3: no check after an install. A row of a missing package then stays until the next save of the file.
- R4: a row `<k> of <n> files checked.`. It sends one input for each file into the record of the hub.
- R5: `scripts/Count.ts`. The keys `scripts` and `views`, the go-to of #1640, and D10 use the name in the folder.

## The rule of one row

- In the workbench process: the check source reads the keys `scripts` and `views` and asks the other sources to drop a row. This couples three sources, and the part then loses a fact.
- With each `TS1xxx` code as a syntax error: `TS1192`, `TS1484`, and other codes of the range are semantic, so a second fault can be hidden. D10 asks the loader row for `ERR_INVALID_TYPESCRIPT_SYNTAX`, and asks the `views` row for a line.

## Context of main

- The part `problems` (#1636) holds the rows of each key. `ProblemList.set(key, rows)` replaces the rows of one key, sends no input for equal rows, keeps 499 rows and adds one `message` row above 500 rows, and cuts a message above 2000 characters. A file of a row is a relative path with `/` and no `..`. The sources of a row are `model`, `script`, `view`, `run`, and `task`.
- The key `scripts` (#1637, `scripts/script-problems.ts`) holds one row of a load fault of the product scripts, with no line. A syntax error gives `<file>: the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: ...`. `scriptProblemRows` makes the thing `Script <s> · <label>` (the short ID with `shortId` when the type has no label).
- The key `views` (#1638, `scripts/view-problems.ts`) holds a row for each view file that the page server cannot transform (with the line and the column when Vite gives them) and a `warning` for a refused file.
- The page joins the rows with `joinProblems` (`src/tools/problem-sources.ts`). The panel counts and orders the joined list. The go-to of #1640 opens the tab `Code` at the line of a row of the source `script` or `view`.
