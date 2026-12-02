# Design record

It holds the probes, the rejected options, and the comparison with the outline. `design.md` holds each line that a task needs.

## The probes

On the development computer, Node.js 26, TypeScript 6.0.3, `@types/react` 19.2.18, main at 10e34cc1. The probes used the TypeScript API in memory, with the `dist` types of the Wishem packages.

| Measure                                                 | Result                                              |
| ------------------------------------------------------- | --------------------------------------------------- |
| Load of `typescript`                                    | 160 ms                                              |
| First check of a script (120 files)                     | 150 to 200 ms, 140 MB RSS, 43 MB heap               |
| Second check of a script (`oldProgram`, the same files) | 7 to 30 ms                                          |
| First check of a view (124 files) after scripts         | 310 ms; alone 500 ms                                |
| Second check of a view                                  | 20 to 80 ms                                         |
| The view `AppBar` of the workbench, with no cache       | 480 ms, 127 files, 6 of them of `workbench-app/src` |
| After about 45 checks of the two kinds                  | 363 MB RSS, 98 MB heap after a collection           |
| A child process: start, load, one script                | 350 ms                                              |
| 5000 declarations in one file                           | 640 ms, 403 MB RSS                                  |

The limits of a check (time and memory):

| Case                                     | Worker thread, 512 MB                  | Worker thread, 90 MB                                            | Child process, 512 MB          |
| ---------------------------------------- | -------------------------------------- | --------------------------------------------------------------- | ------------------------------ |
| `time2`: the permutations of 10 letters  | `ERR_WORKER_OUT_OF_MEMORY` after 4.6 s | `ERR_WORKER_OUT_OF_MEMORY`                                      | `SIGABRT` after 5.2 s          |
| `union`: 60 mapped types over 10000 keys | no end; `terminate()` in 17 ms         | no end; `terminate()` in 5 ms                                   | no end; `SIGKILL` at 10 s      |
| 30000 declarations                       | `ERR_WORKER_OUT_OF_MEMORY` after 2.3 s | **`FATAL ERROR: Reached heap limit`: the whole process aborts** | not run (above the size limit) |
| A list nested 20000 times                | `RangeError`, caught                   | not run                                                         | not run                        |

So a thread of the workbench is not a safe limit of memory: Node.js can abort the process of the workbench, with the live state of the designer. The thread did not block the main thread.

A child process with `--max-old-space-size=512` and no thread ended at the memory limit with `SIGABRT`, and left a core file of more than 1 GB in its `cwd` (`ulimit -c unlimited`, `core_pattern` `core`). A watchdog thread that reads `process.ppid` missed a death of the parent before its first read (5 of 5 processes stayed).

## The probe of D1

A worker thread in a child process, with the options of D1, `cwd` `/`, `ulimit -c unlimited`, TypeScript 6.0.3, only the `lib` files.

| Measure                                               | Node.js 26.13.1                           | Node.js 24.16.0                                  |
| ----------------------------------------------------- | ----------------------------------------- | ------------------------------------------------ |
| Start of the process to `started`                     | 210 ms                                    | 230 ms                                           |
| `time2`, 512 MB                                       | `ERR_WORKER_OUT_OF_MEMORY` after 6.4 s    | the same after 4.5 s                             |
| `time2`, 128 MB, 20 runs                              | the same 20 times, 1.4 to 3.2 s           | the same 20 times, 1.1 to 1.6 s                  |
| `time2`, 64 MB                                        | the same after 0.9 s                      | the same after 0.8 s                             |
| 4 MB of declarations, 512 MB                          | the same after 3.9 s                      | the same after 4.3 s                             |
| 4 MB of declarations, 90 MB                           | the same after 0.7 s                      | **`SIGABRT` of the child process**, no core file |
| 4 MB of declarations, 64 MB                           | the same after 0.6 s                      | the same after 0.5 s                             |
| 256 KiB of declarations, 512 MB                       | a result in 0.65 s                        | a result in 0.65 s                               |
| `union`, timer of the main thread 5 s                 | `limit` at 5.03 s, `terminate()` in 11 ms | `limit` at 5.03 s, `terminate()` in 13 ms        |
| `nested`                                              | `RangeError`, caught                      | `RangeError`, caught                             |
| `SIGKILL` of the parent at `started` (busy), 5 runs   | gone in 0 to 11 ms, 5 of 5                | gone in 0 to 11 ms, 5 of 5                       |
| `SIGKILL` of the parent directly after `fork`, 3 runs | gone in 26 to 31 ms, 3 of 3               | gone in 26 to 31 ms, 3 of 3                      |
| `SIGKILL` of the parent, idle process, 3 runs         | gone in 0 to 6 ms, 3 of 3                 | gone in 5 to 6 ms, 3 of 3                        |
| Write, link, spawn, fork (main thread and worker)     | `ERR_ACCESS_DENIED`                       | `ERR_ACCESS_DENIED`                              |
| Connection, server (main thread and worker)           | `ERR_ACCESS_DENIED`                       | **permitted**                                    |
| Environment (main thread and worker)                  | `{}`                                      | `{}`                                             |

No run left a core file. The abort at 90 MB is inside the child process only, and `SIGABRT` is the fallback for `memory`.

## What the probes changed in the plan

- `ComponentType<Props>` refused `ClearColor`, `Count`, and `Sprite` of the sample product, and two examples of the guide, because they declare `wishem: ViewTools` or `ViewTools<Record<string, never>>`. The form of D5 passes all of them, and refuses `ViewTools<{ count: string }>` for a `number` field and a name that does not exist. A plain test of "`Props` or `ViewTools`" accepted these two.
- `Handlers<Custom>` alone refused `Script<Props>` with the default third parameter, which the guide teaches. So `Script<Props, Custom>` is also accepted.
- TypeScript accepted `{ color, colour }` as the result of a handler, a function as the default export, `// @ts-nocheck`, and `memo`. Each one has a rule of its own (D5, D6).
- With `exactOptionalPropertyTypes`, `through: undefined` and `start: undefined` are problems, `color: undefined` is not, and each `ts` example of the guide passes.
- A relative import needs a resolver of its own: `ts.resolveModuleName` asks `directoryExists` for a folder that exists only in memory.

## The outline

The outline of #875 (part B) has 4 tasks. This plan has 7 tasks: the types in memory became a task (they change two packages), the process became a task (a child process with a worker thread), and the guide became a task. Both are less than 10.

- Decision 2 of the outline (a hand edit is always taken) needs nothing here: a check writes nothing.
- Decision 7 (a view that does not pass is not written) is for #1015. The check gives the same form for both kinds.
- The security section is in `design.md`.
- B4: no problem with size (about 26 MB) or license (Apache-2.0, MIT).
- New against the outline: the workbench target had no scripts folder in the tool server (D9), and a view of the workbench imports files out of its views folder (`importRoot`).

## Rejected

- **A worker thread of the workbench process.** See the probe. A thread also has the permissions of the workbench process.
- **A child process with no thread.** Its memory limit is an abort, which writes a core file. A busy process does not get `disconnect`.
- **The reaper of `construct-manager`.** It makes `agent` depend on `construct-manager`, and adds a second process for each check process. The main thread of the process needs neither.
- **`files` as a map of all texts of the folder.** The tool would read a full folder for each check. The process asks for the files that the code imports.
- **The process reads the folder.** The read paths would change with each folder, and the link check would exist two times.
- **The type of the check in the `typescript` CLI (`tsc`).** It needs files on the disk, so the check would write.
- **An error result for a check with problems.** The call worked. An agent that sees an error can try the call again.
- **`sidecar` as a text in the tool.** The agent would write JSON in JSON. `checkCode` takes a text, because #1015 has the text of the file.
- **A cache of results.** The check is fast.
- **A warm start with the workbench.** Most starts have no wish. The first check takes 0.5 s more.
- **The browser or Node.js types for a script.** A script runs with no such promise. Only `console` is given.
