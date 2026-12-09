# Design

## Context

- The tab `Problems` of the workbench page shows the list of `useProblems` (`workbench-app/src/tools/problem-sources.ts`). The list is the part `problems` (`joinProblems`), and the page lists that a source on the page adds. Now no page list exists. The tab counts (`countProblems`) and the panel (`ProblemsPanel`) use the same list.
- The part `problems` holds only the key `model`: the problems of the model files of the product. The problems of the workbench model files show in the terminal only (`docs/designer-guide.md`).
- The steps of the sprite pipeline are components of the workbench model. Their tasks run in the workbench construct. The part `tasks` of the page port maps a component ID to a `TaskEntry` (`update/src/part.ts`): `status`, `script`, `entity`, `error`, `cycle`, and other members.
- A write of a task result through a reference that enters a cycle fails the task: the entry of the writer is `failed`, its `error` is `The write through the reference "<prop>" enters a cycle: <cycle>.`, and its `cycle` holds the IDs. The target gets an `idle` entry with the same `cycle` (spec `wishem/update/tasks`).
- `tasks/stop` makes the entry `failed` with the error `The task was stopped.` (the constant `STOPPED` of `update/src/tasks.ts`, not exported).
- The plan #1639 (not applied) adds rows for the part `tasks` of the stage link: the tasks of the product. It does not read the part `tasks` of the page port.

## Goals / Non-Goals

**Goals:**

- A failed task of the workbench, and thus each refused write of a workbench task, shows as an error row in the tab `Problems`.

**Non-Goals:**

- The problems of the workbench model files (for example the warning `the component references make a cycle`). They stay in the terminal only. See D3.
- The tasks of the product. #1639 adds them.
- A change of the target list of the select step.

## Decisions

### D1: A failed task of the workbench is one error row

The decision of the issue: the tab `Problems` shows a refused write. The tab shows the present problems. A failed task is present until the next result of that task, a rewind, or a restore changes the entry. So the row follows the entry.

`workbenchTaskRows(tasks)` (`workbench-app/src/tools/workbench-task-problems.ts`, new) gives one row for each entry with the status `failed`, in code-point order of the component IDs (`compareCodePoints`):

| Member     | Value                                                       |
| ---------- | ----------------------------------------------------------- |
| `severity` | `error`                                                     |
| `source`   | `task`                                                      |
| `message`  | `The task of the workbench script <script> failed: <error>` |
| `file`     | none                                                        |
| `line`     | none                                                        |
| `thing`    | none                                                        |

- An entry whose `script` is empty text uses `the component <ID>` in place of `script <script>`: `The task of the workbench component c_a1 failed: <error>`.
- An entry whose `error` is `null` or empty text gives `The task of the workbench script <script> failed.`
- An entry whose `error` is `TASK_STOPPED` gives no row: a view stopped the task.
- The statuses `working`, `idle`, and `interrupted` give no row. An idle entry with a `cycle` (the target of the refused write) gives no row: the row of the writer holds the cycle text. One refused write gives one row.
- `undefined`, a value that is not an object, and an entry that is not an object give no row. The function does not throw.

The words `the workbench script` tell this row from the rows of the product tasks of #1639 (`The task of the script <script> failed: ...`).

Alternatives:

- A source in the workbench process (`host-nodejs`) that sets a key `tasks` of the part `problems`. Rejected: the part `tasks` is already on the page, so a page source is less code, needs no new input, and follows a rewind with no extra step. `joinProblems` names the page lists as the place of a page source.
- A warning row for each entry with a `cycle`. Rejected: one refused write would give two rows for one fault.

### D2: The file and the thing stay empty

The file of a row is relative to its model folder, and `<script>.ts` would name a file of the product scripts in the rows of #1639. A thing of the workbench model would be the same kind as a thing of the product model. The plan #1640 (go to a problem) opens the file and selects the thing of a row. A row of the workbench with a file or a thing could open the wrong file or select a thing of the wrong model. So the row has neither. The message names the script.

### D3: The workbench model files stay out

The warning of a cycle of references in the workbench model (step 7 of #976) is a problem of a workbench model file. `docs/designer-guide.md` says that such problems show in the terminal only. To show them needs a second key of the part `problems` and a way to tell the two model folders apart in the column `File`. That is a separate decision. The planner reports it to the lead agent as a finding outside the scope.

### D4: The join and the open plans

`useProblems(port)` reads the part `tasks` of the port with `usePart(port, TASKS_ID)`, and gives `joinProblems(part, [workbenchTaskRows(tasks)])`. It memoizes on the two parts, so the list keeps its identity while neither part changes.

#1638 and #1639 add a parameter `pageLists` to `useProblems`. When one of them merged first, keep its parameter and put the rows of the workbench tasks first in the page lists: `[workbenchTaskRows(tasks), ...pageLists]`. #1639 also exports `TASK_STOPPED` from `update`. When it merged first, use its export and do not add a second one.

### D5: The export TASK_STOPPED

`update/src/tasks.ts` exports `TASK_STOPPED = 'The task was stopped.'` in place of the local `STOPPED`. `update/src/index.ts` exports it. The text does not change.

## Interfaces

```ts
// @thrashplay/wishem-update (src/tasks.ts, src/index.ts)
export const TASK_STOPPED: 'The task was stopped.'

// @thrashplay/wishem-workbench-app (src/tools/workbench-task-problems.ts, new)
import type { ProductProblem } from '@thrashplay/wishem-core'
/** One error row for each failed task of the workbench; see D1. */
export const workbenchTaskRows: (tasks: unknown) => ProductProblem[]

// @thrashplay/wishem-workbench-app (src/tools/problem-sources.ts), signature unchanged
export const useProblems: (port: PagePort) => readonly ProductProblem[]
```

## Examples

The part `tasks` of the page port after step 9 of `tasks.cycle.guide.spec.ts` (shortened):

```json
{
  "c_trim": {
    "status": "failed",
    "script": "Trim",
    "error": "The write through the reference \"next\" enters a cycle: c_gen -> c_trim -> c_gen.",
    "cycle": ["c_gen", "c_trim", "c_gen"]
  },
  "c_gen": { "status": "idle", "script": "Generator", "error": null, "cycle": ["c_gen", "c_trim", "c_gen"] }
}
```

The rows: one row.

```json
[
  {
    "severity": "error",
    "source": "task",
    "message": "The task of the workbench script Trim failed: The write through the reference \"next\" enters a cycle: c_gen -> c_trim -> c_gen."
  }
]
```

## UI

No new component and no new token. The row uses the table of `ProblemsPanel` as each other row does: the badge `Error`, the message, and three empty cells. The style guide does not change: no component, state, or token changes. The narrow view, the keyboard, and the themes are those of the panel.

```text
┌ Wishes │ Problems 1 error 0 warnings ───────────────────────────────────────────────┐
│ Severity  Message                                                  File  Line  Thing │
│ [ERROR]   The task of the workbench script Trim failed: The write                    │
│           through the reference "next" enters a cycle: c_gen -> …                    │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

## Package Impact

| Package                            | Published | Bump  | Why                                               |
| ---------------------------------- | --------- | ----- | ------------------------------------------------- |
| `@thrashplay/wishem-update`        | private   | minor | The new export `TASK_STOPPED`.                    |
| `@thrashplay/wishem-workbench-app` | private   | patch | The tab `Problems` shows a failed workbench task. |

No breaking change. No new package and no new dependency between packages: `workbench-app` already depends on `update`.

## Rules of the tests

- Unit tests (vitest) cover each case of D1 with plain objects for the part `tasks`. A hook test covers the identity of the list (D4) and the row in the list of `useProblems`.
- The browser test is a step of `tests/tasks.cycle.guide.spec.ts` (project of the mode `--tasks`). Only the agent that holds the one UI test run runs it. A task with a browser runs the test 5 times and reports the result line of each run.
- Each wait for a row uses `expect(...).toContainText` with its default limit. No fixed sleep.

## Risks / Trade-offs

- [The message is long: the cycle text holds full component IDs] → the message cell wraps (`break-words`), as for each long message.
- [#1639 merges first and changes `useProblems`] → D4 gives the merge rule.
- [A row with no file and no thing gives #1640 nothing to go to] → the message names the script; D2 gives the reason.
