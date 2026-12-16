# @thrashplay/wishem-change-check

The package checks that a change of PNG art landed and that no other pixel changed. It has two parts. The function `checkRequest` runs the rules of one change request. The command `wishem-change-trial` gives the change requests of a trial to a designer, one at a time.

The package is private. It runs in Node.js.

## The command wishem-change-trial

```
wishem-change-trial start <run folder> --project <copy> [--requests <file>] [--wishem <command>] [--driver <command>] [--test-limit <s>]
wishem-change-trial done <run folder>
wishem-change-trial status <run folder>
```

| Command  | Result                                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------------------------- |
| `start`  | Keeps a copy of the start pieces in the run folder, and shows request 1. A second `start` shows the open request again.     |
| `done`   | Waits for a quiet state, runs the play tests and the checks, then shows the next request or one sentence of the fixed list. |
| `status` | Shows the number of the request, the try, and the minutes and wishes that are left. It shows no later request and no total. |

- Without `--requests`, `start` uses `requests.json` of the nearest folder above the run folder. A trial uses this form, so that the designer gets no name of the request file.
- The request file is JSON. It must be outside the project and the run folder. `start` refuses it otherwise.
- The request file has `requests` (each with `text`, `rules`, `references`, and optional `id` and `sentences`), optional `sentences`, and optional `limits` (`minutes`, `wishes`). `references` is a folder of PNG files, relative to the request file.
- The sentence of a failed try comes from `sentences` of the request, then of the file. The keys are `damage`, the name of a failed rule, `play-tests`, and `default`.
- A request has 3 tries. After the third failed try, the command saves the reference pieces over the pieces of the project, and shows the next request.
- The pieces of the project are `<copy>/product/model/assets/*.png`. The play tests run as `<command> test <copy>`. The command is `wishem` unless `--wishem` gives another one.
- The quiet state is a time of 3 seconds in which no file of the pictures changes, `<driver> state --project <copy>` shows `agent: idle` and no line `tasks: working`, and no row has the mark `[saving]`. The driver is `wishem-driver` unless `--driver` gives another one. When the state does not hold at the limit of 60 seconds, or the state cannot be read, `done` says why, ends with exit code 2, and counts no try.
- The quiet state does not see a task whose status the page does not show. When such a task writes only at its end, `done` can count a try before the task ends.
- Exit codes: 0 done, 1 refusal or error, 2 the workbench is not quiet, or the state of the driver cannot be read.
- Each try adds one line to `<run folder>/tries.jsonl`: time, request, try, pass, damage, failures, the hash of each piece, and after a replacement the pieces that it wrote.
- The state of the run is `<run folder>/trial-run.json`. A new start of the command keeps the open request and the count of tries.

## The function waitQuiet

```ts
import { waitQuiet, type Quiet } from '@thrashplay/wishem-change-check'

const quiet: Quiet = await waitQuiet(project, driver, { quietMs, quietLimitMs, pollMs }, { now, sleep })
```

`waitQuiet` waits for the quiet state of a copy (see the command `done`). It gives `{ quiet: true }`, or `{ quiet: false, reason }` at the limit or when the state of the driver cannot be read. The package `image-trial` uses it before the freeze of a `submit`.
