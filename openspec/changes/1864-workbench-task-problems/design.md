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

### D2: The file and the thing stay empty

The row has no file and no thing, so #1640 (go to a problem) cannot open a file or select a thing of the wrong model. The message names the script. The reason is in `design-record.md`.

### D3: The workbench model files stay out

The problems of the workbench model files (for example the warning of a cycle of references, step 7 of #976) show in the terminal only (`docs/designer-guide.md`). The planner reports them to the lead agent as a finding outside the scope. The reason is in `design-record.md`.

### D4: The join and the open plans

`useProblems(port)` reads the part `tasks` of the port with `usePart(port, TASKS_ID)`, and gives `joinProblems(part, [workbenchTaskRows(tasks)])`. It memoizes on the two parts, so the list keeps its identity while neither part changes.

The apply order: apply #1864 first. It is a small Bug fix, #1636 is merged, and it does not depend on #1638 to #1641. Before a task edits `src/tools/problem-sources.ts`, `src/Page.tsx`, or the documents of Task 2, rebase the branch on `main`.

When #1638 or #1639 merged first, it adds a parameter `pageLists` to `useProblems`. Keep that parameter and put the rows of the workbench tasks first in the page lists: `[workbenchTaskRows(tasks), ...pageLists]`. The order has no effect on the panel: `orderProblems` sorts the rows. When #1639 merged first, use its export `TASK_STOPPED` and do not add a second one.

When #1864 merges first, #1639 gets this rule in a comment: "`TASK_STOPPED` is exported by #1864; do not add it again; keep the read of the part `tasks` in `useProblems` and add `pageLists` after it."

The documents: the card of the Problems panel in `render.mjs` and the text of `docs/architecture/README.md` say that the panel "reads the part problems and the part tasks from the output port". A later change adds its own parts (for #1639: the parts `update` and `tasks` of the stage link) to the same sentence.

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
- The scenario "The next run of the task" has its test in `src/Page.test.tsx` (Task 1), not in the browser. After step 9, `next` of `Trim` is `G`. Its value before step 9 is no value. The select of a `component` field cannot set no value again, and `next` = `G` or `next` = `T` both enter a cycle. So the guide test has no step 10.
- Each wait for a row uses `expect(...).toContainText` with its default limit. No fixed sleep.
- The time of `tasks.cycle.guide.spec.ts`: step 9 adds one read of the tab `Problems` before step 9 (`QUICK_MS`, 3 s), one click on the tab (`QUICK_MS`, 3 s), one wait for the row (`STATUS_MS`, 10 s), and one wait for the count (`STATUS_MS`, 10 s). The waits become 255 s (12 status waits), the clicks, fills, and immediate checks at most 90 s, the total 345 s. `CYCLE_TEST_MS` becomes `420_000`. The "Limits" line of the header gives 12 status waits, 255 s, 90 s, and the timeout 420 s.

## Risks / Trade-offs

- [The message is long: the cycle text holds full component IDs] → the message cell wraps (`break-words`), as for each long message.
- [#1639 merges first and changes `useProblems`] → D4 gives the merge rule.
- [An open Bug changes the same code] → None of the 28 open Bug issues of `app:wishem` edits `problem-sources.ts`, `Page.tsx`, or `update/src/tasks.ts`. #1731 and #1738 touch the select of `FieldRow` that step 9 uses: no change.
- [A row with no file and no thing gives #1640 nothing to go to] → the message names the script; D2 gives the reason.
