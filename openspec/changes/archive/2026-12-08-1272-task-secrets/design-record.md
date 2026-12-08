# Design record

Text that no implementer needs. design.md gives the short form of each item.

## Decisions of the planner (2026-12-07)

The planner decided each item alone, as the brief says. No item passes the test of a question to the owner.

- **The guard in `startTaskProcess`.** The three parents (script host, launcher, `run.mjs`) all call this one function, so one guard covers each place, and a parent cannot forget a path. Alternative: a guard in each relay (`launcher-tasks.ts`, `task-relay.ts`, the script host). Rejected: three copies, and the workbench place has no relay.
- **The guard in the parent, not in the update subsystem.** #950 D7 (ruling O2): when the update subsystem checks, the value is already in an input that goes through the hub to the workbench script process. The rule of #948 ("a task result whose writes contain the value of a secret is refused") stays true.
- **Mask, not refuse, for the error, the progress, and the lines.** The issue asks that they "show no value". A refused error would hide the cause of the failure. The mask `[secret <name>]` keeps the text and names the secret (names are not secret). A user sees the mask in the terminal and in a view of the status (#951); it is easy to change later.
- **Refuse a put and a get.** A put writes `.wishem/blobs/<hash>` (a file of the project) and the input `bytes/add` (the media type is in the record). A get sends the hash to the store and, in a build, to `construct.mjs`. A mask cannot apply to bytes.
- **The guard of a child holds each value that the child got.** The scripts of one task process share one global scope, so a task can keep a value of a different task. An old value after a replace stays in the guard until the child ends.
- **The names in the mark.** The child loads the code and knows `script.secrets`, but the child is the side that the guard does not trust, and the parent must know the names before it reads the store. The update subsystem has `LoadedScript.secrets` (#950 D2) when it puts the mark. Alternative: the parent reads the sidecar from the folder. Rejected: a build has no sidecar file, and the code of the mark can differ from the files (#949 D10).
- **`secrets` optional in the mark.** The marks of #949 and #1264 stay the same text, and their tests do not change.
- **`S` in the type of the mark.** `Task` keeps the call signature of #949, so `S` must appear in another member for the contextual inference of `satisfies Handlers<...>`. The mark is a real member; its runtime value stays `{ timeLimit }`.
- **`wishem start` reads the store of the user.** It runs the launcher, so a product task with a secret would else fail with "not in the secret store" on the computer of the designer. The container diagram gets the relationship. No start line: the workbench already prints one, and `wishem start` has no panel.
- **A lazy place in `run.mjs` and `wishem start`.** A build with no secret must not fail on a bad `WISHEM_SECRETS_FILE` of the shell of an end user.

## The state on main at the plan (2026-12-07)

- `construct-manager/src/task-process.ts` (`startTaskProcess`, `ToTaskProcess`, `FromTaskProcess`), `task-process-child.ts` (`serveTasks`), `task-process-entry.ts`; `launcher-tasks.ts` (`relayTasks` of the launcher); `launchers.ts` (`childProcessLauncher` calls `relayTasks` with `productScripts`); `script-host/host.ts` (`startScriptHost` calls `startTaskProcess`).
- `product-build/src/run/task-relay.ts` (`relayTasks` of `run.mjs`) calls `startTaskProcess` with `entry: construct.mjs`, `args: ['--tasks']`, and `onLine: complain`. `construct.mjs --tasks` calls `serveTasks`.
- `update/src/update.ts` puts the mark (about line 279); `part.ts` holds `TaskMark`; `run-task.ts` makes the context; `task-runner.ts` prints the lines.
- `scripts/src/task.ts` holds the task types; `types.ts` holds `Script`; `script-types.ts` writes `Handlers` and `Secrets`.
- `workbench-app/scripts/start.ts` makes `secretStore` (about line 736), starts the script host (about line 840) and the launcher (about line 967). `command/src/cli.ts` makes the launcher (about line 298).
- `workbench-app/src/test-setup/secrets-file.ts` and `vitest.config.d/20-secrets-file.ts` give each test file its own store.
- On Node.js 24 the permission model does not limit the network, so a task process has the full network; on Node.js 26 it has `--allow-net`. The tests of #949 that fetch skip on Node.js 24.

## Other work and open bugs (full)

- #1264 (`1264-task-chains`, PR #1347, archived on its branch, merges soon). Shared files: `update/src/update.ts`, `part.ts`, `run-task.ts`, `run-task.test.ts`, `task-runner.ts`, `task-result.ts`, `construct-manager/src/task-process-support.ts`, `update/README.md`, `construct-manager/README.md`, `docs/concepts.md`, `docs/glossary.md`. It modifies the main requirement "The context of a task" of `wishem/update/tasks`; this change adds its own capability and does not modify that requirement, so no delta conflicts. Rule: rebase onto `main` after #1347 merges, before Task 1.
- #951 (`951-task-status`, apply on its branch). Shared files: `update/src/part.ts`, `update.ts`, `run-task.ts`, `task-runner.ts`, `task-result.ts`, `tasks.ts`, `index.ts`, `construct-manager/src/task-process-support.ts`, `script-host/proxy.ts` (not changed here), `workbench-app/scripts/start.ts`, `docs/designer-guide.md`, the update README, `docs/architecture/README.md` and `render.mjs` (its task storage). The second to merge keeps both; `render.mjs --check` runs again.
- #941 (after #1347): the state of the update subsystem after a failure of the script process. This change touches only the mark site.
- #952 (open): the agent guide topic of tasks and `agent/guide/pixellab.md` ("No script can call PixelLab until Wishem has tasks and secrets"). That text becomes out of date with this change; #952 owns `agent/guide/`.
- #1268: steps 1 and 7 of #948 end to end, with the refusal text of this change.
- #961 (PR, `911-script-isolation`): changes the diagrams spec and the script processes; no shared source file today.
- CI Stability PRs: #1352 (`scripts/src/task.types.test.ts`), #1326 (`workbench-app/scripts/start.ts`), #1349 (`workbench-app` start tests and `src/test/process-gone.ts`), #1312 (`workbench-app` test setup and `vitest.config.d`), #1343 (`construct-manager` host and launcher tests), #1344 and #1335 (`product-build` run tests), #1314 (`vitest-config` default limits), #1311 (`heavy.mjs`).
- Open bugs on the same files or behavior: #1350, #1351, #1174, #1303, #1304, #1188, #1222, #1063, #1039, #1300, #1308, #1309, #1317, #1058, #941. The change fixes none; its new tests follow the rules that these bugs gave (an own limit for each wait, events and not fixed waits, the end of each process checked until it is gone).

## Diagrams and examples moved from design.md

### Class diagram

```mermaid
classDiagram
  class LoadedScript { name; secrets?: string[] }
  class TaskMark { component; script; event; props; seq; secrets?: string[] }
  class SecretReader { (names) values }
  class SecretGuard { add(values); found(text); mask(text); resultHolds(result); bytesHold(data) }
  class TaskContext { event; self; bytes; signal; progress; secrets }
  LoadedScript ..> TaskMark : update subsystem copies the names
  TaskMark ..> SecretReader : parent reads the names at each run
  SecretReader ..> SecretGuard : values of the child
  SecretGuard ..> TaskContext : run message gives the values
```

### IPC `run`

```json
{
  "t": "run",
  "task": 3,
  "request": {
    "component": "c_5e6f…",
    "mark": { "script": "Keyed", "secrets": ["fake-image"], "…": "…" },
    "state": {}
  },
  "secrets": { "fake-image": "fake-key-5f2c" }
}
```

### Sequence

```mermaid
sequenceDiagram
  participant H as Hub and runner (or construct process)
  participant P as Parent (script host, launcher, run.mjs)
  participant S as Secret store (file of the user)
  participant T as Task process
  H->>P: execute(request with mark.secrets ["fake-image"]) (IPC task-run in a product place)
  P->>S: get(["fake-image"])
  alt missing or store error
    P-->>H: { error: The secret "fake-image" is not in the secret store. }
  else values
    P->>T: run { task, request, secrets }
    T-->>P: progress "Using fake-key-5f2c"
    P-->>H: progress "Using [secret fake-image]"
    T-->>P: stdout line with the key
    P->>P: mask, then onLine
    T-->>P: done { result: { note: "fake-key-5f2c" } }
    P-->>H: { error: The task result holds the value of the secret "fake-image". The result is refused. }
  end
  H->>H: tasks/result with the error, entry failed
```

### C4 diagram

Container level, the changed part. New: two relationships to the existing container "Secret store". The rest stays as in `docs/architecture/README.md`.

```mermaid
flowchart TB
  designer["Designer [Person]"]
  subgraph boundary["Wishem"]
    wp["Workbench process [Node.js]"]
    cmd["Wishem command process [Node.js]"]
    pp["Product process [Node.js]"]
    tp["Task process [Node.js]"]
    tpb["Task process of a build [Node.js]"]
    ss["Secret store [file of the user, outside each project]"]
  end
  wp -->|"Reads and writes the secrets [file system]"| ss
  cmd -->|"Reads the secrets of a task [file system]"| ss
  pp -->|"Reads the secrets of a task [file system]"| ss
  designer -->|"Edits [text editor]"| ss
  wp -->|"Starts, stops, and sends the tasks and bytes [child process, IPC]"| tp
  cmd -->|"Starts, stops, and sends the tasks and bytes [child process, IPC]"| tp
  pp -->|"Starts, stops, and sends the tasks and bytes [child process, IPC]"| tpb
```

New: the relationships from `cmd` and `pp` to `ss`, and in the component diagram of the workbench process the relationships from the script host and the launcher to the secret store, each "Reads the secrets of a task [file system]". The rows of the product process, the command process, the task processes, the script host, and the launcher say that only the parent reads the store and applies the secret guard. The package view does not change.

### Examples

The terminal of the workbench (test guide):

```text
wishem: secret store at /tmp/w1272/store/secrets.json
wishem: the task shout of c_7a1b… failed: The secret "fake-image" is not in the secret store.
wishem: the task shout of c_7a1b… started
wishem: the task shout of c_7a1b… ended
wishem: the task leak of c_7a1b… failed: The task result holds the value of the secret "fake-image". The result is refused.
wishem: scripts: key [secret fake-image]
wishem: the task noisy of c_7a1b… failed: The service refused [secret fake-image].
```

design-record.md has the records of `tasks/result` and `tasks/progress` for `leak` and `noisy`.

A product build on a computer whose store has no key:

```text
$ node run.mjs
wishem: product fixture
wishem: page at http://127.0.0.1:4770/
wishem: link at ws://127.0.0.1:4770/link
wishem: the task shout of c_8b9c… failed: The secret "fake-image" is not in the secret store.
```

The record after `leak` and `noisy`:

```json
{ "seq": 31, "source": "task-runner", "type": "tasks/result", "payload": { "component": "c_7a1b…", "seq": 30, "error": "The task result holds the value of the secret \"fake-image\". The result is refused." } }
{ "seq": 33, "source": "task-runner", "type": "tasks/progress", "payload": { "component": "c_7a1b…", "seq": 32, "message": "Using [secret fake-image]" } }
{ "seq": 34, "source": "task-runner", "type": "tasks/result", "payload": { "component": "c_7a1b…", "seq": 32, "error": "The service refused [secret fake-image]." } }
```

## Plan review corrections (2026-12-07)

- Follow-up #1356 holds paths N and M of the Security table. #1016 and #911 hold the isolation.
- The guard fails closed: a reader value that is not a string of at least 8 characters fails the task, and a throw of the guard refuses the message.
- IPC uses JSON serialization, so a cycle cannot arrive from a child. The unit test of the guard gives the cycle.
- A reviewer proved that the permission model of Node.js 24 does not limit the network (a child with `--permission` fetched from a local server), and that Node.js 26 with no `--allow-net` gives `ERR_ACCESS_DENIED`.
