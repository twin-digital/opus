# Design record

This file holds the text that no implementer needs. The design is in `design.md`.

## The outline

- Parts: the store (`core`), the wrapped store (`update`), and the run of the bench with the documents.
- Seams: the input type `<id>/write-fields` and `storeInputs(id).writeFields` between `core` and `update`. The report file between this change and #1556.
- Tasks: 1. The check of a scalar write and the input `write-fields` (core). 2. The wrapped store applies one `write-fields` input (update). 3. The batch through the link, the run of the bench, and the documents (bench).
- Dependencies: Task 2 and Task 3 need Task 1. Task 3 measures Task 1 and Task 2. D1 alone is below the limit 1 in the prototype (no client: p95 1.14 ms), so Task 1 is an independent part. The plan stays one change (rule 3 of "The size of a plan"): the issue names the batch write, the outline has 3 small tasks, and a second change repeats a final review stage, a pull request, and the run of the bench.

## The full profile of one tick

Node.js 26.13.1, commit 655ddef12, 2026-12-08. The construct is `startBenchConstruct({ stepMs: 16, running: false })` with no link client. The profiler of the inspector sampled each 50 µs during 1,000 ticks, after 200 ticks that were not measured. The load average of the computer was 7 to 10 during the runs. Tick time: median 10.39 ms, 95th percentile 10.73 ms.

| Where the time goes (share of the tick, with each function that it calls)                    | Share  |
| -------------------------------------------------------------------------------------------- | ------ |
| `validateModel`, 36 calls in each tick                                                       | 87.2 % |
| - of this, the write session of the update subsystem (18 calls)                              | 45.7 % |
| - of this, the wrapped store (18 calls)                                                      | 45.6 % |
| - in `validateModel`: `readOwners` (the entities and their fields)                           | 66.6 % |
| - in `readOwners`: `checkId`, mostly `new RegExp` for each ID (time in the function itself)  | 29.7 % |
| - in `validateModel`: `indexComponents` and `findComponentCycles` (the component references) | 14.8 % |
| All other work                                                                               | 12.8 % |
| - of this, `componentOf` of the update subsystem (a search of all entities for each write)   | 3.0 %  |
| - of this, the garbage collector                                                             | 1.8 %  |
| - of this, `deepFreeze`                                                                      | 1.3 %  |
| - of this, each other function                                                               | < 1 %  |

**The share of the model validation in the tick time is 87 %.** One `validateModel` of the model of the full size takes 0.24 ms (0.17 ms when each pattern of an ID is made one time).

The bench on the same commit (`bench --kind tick --step 16`): one link client, median 10.18 ms, 95th percentile 11.94 ms; no client, median 10.14 ms, 95th percentile 11.41 ms.

### Prototypes of the options

Each prototype changed only the built files, at step 16 ms, with no client, for 1,000 ticks. The files were restored after the runs.

| Option                                                                                                  | Checks in each tick | Median ms   | p95 ms      |
| ------------------------------------------------------------------------------------------------------- | ------------------- | ----------- | ----------- |
| Now                                                                                                     | 36                  | 10.39       | 10.73       |
| A batch in the wrapped store: one check for each batch (3 runs)                                         | 19                  | 6.05 – 6.33 | 8.97 – 9.44 |
| Also one check for each result of a handler in the write session (2 runs)                               | 10                  | 3.84 – 4.19 | 5.26 – 6.02 |
| No check of the whole model for a write of a finite number (the check of D1 with no type, and no batch) | 0                   | 0.89        | 1.14        |

So a batch write alone does not reach the limit 1. The time is in the check of the whole model at each write, and a scalar write cannot make the model incorrect. D1 removes that check for a scalar write. D2 and D3 are the batch write of the issue.

## Decisions that the owner can change

- D1: the scalar check is a part of this change, because the batch write alone does not reach the limit.
- D3: the write session keeps one input for each write.

## Where #676 and #1556 meet

#1556 (the React renderer draws between two ticks) is planned at the same time. The two changes share no source file: #676 changes `core` and `update`, and #1556 changes the renderer and the bench page. They meet in two places:

- `smooth-motion-measurement.md` is written by `bench:report`. The change that merges second runs the bench and `bench:report` again on its branch after a merge of `main`, and does not merge the file by hand.
- The limit 3 (motion) of `bench/src/limits.ts` passes when the step of 16 ms passes the limits 1 and 2. After #676, the limit 1 passes, so the report can say `not needed` for "the React renderer draws between two ticks". The owner approved #1556 on 2026-12-08 for the motion at each step. #676 does not change the limits or the held work lines. #1556 decides how the report measures its own work.

## Open work in the same files

- #1058 (a list value with `toJSON` or a Proxy in the result of a handler ends the process): it touches the path of a write of a handler. D1 applies only to `string`, `number`, and `boolean` values, which are primitives. A list value still goes through `validateModel`, which copies it. This change does not fix #1058 and does not make it worse.
- #1567 (draft PR #1581: a script waits while its component type lacks a field of its prop map): it changes `update/src/update.ts`, `part.ts`, the `update` README, and a different requirement of `wishem/update/update-subsystem`. It shares the `update` README with Task 2. D1 keeps the checks of `locate` first, so the refusal of a write to a missing field keeps its message. The change that merges second rebases the README.
- #1434 (two entities and nine assets with the same name in the product panel): no shared file. This change runs no Godot test.
