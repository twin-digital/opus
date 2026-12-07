# Spec Delta

## ADDED Requirements

### Requirement: A workbench task runs in the task process of the script host

The script host SHALL run each workbench task in its task process (see "A task runs only in a task process" in `wishem/workbench/construct-manager`), with the code of the digest of its mark. The workbench process SHALL NOT load the code. `attachScriptHost` SHALL attach the task runner before `update/start`. The terminal SHALL show one line when a task starts and one when it ends.

#### Scenario: A workbench task with the network

- **WHEN** a workbench script has `generate: task(...)` that fetches a PNG from the local service, puts it, and returns `{ image: hash }`, and a view sends `update/send` with `generate`
- **THEN** the service logs one request, `.wishem/blobs/<hash>` of the workbench model folder exists, the field holds the hash, and the terminal shows `wishem: the task generate of <component> started` and `wishem: the task generate of <component> ended`

#### Scenario: A handler call during a task

- **WHEN** a task waits for the service at a hold point, and a client sends `store/set-field` for a mapped field of a component whose script has a handler of `changed`
- **THEN** the input applies in its call limit, the handler of `changed` writes, and the task result applies after the release

### Requirement: The bytes of a workbench task go to each store of the workbench construct

`bytes.put` of a workbench task SHALL store the bytes in the hidden store and the byte index of each store of the workbench construct (`store`, and with a product also `product`). A put SHALL wait until the workbench construct exists. `bytes.get` SHALL read the hidden stores.

#### Scenario: A task on start

- **WHEN** a workbench script has `start: task(...)` that puts bytes and returns `{ image: hash }`, and the workbench starts
- **THEN** the task runs one time, the field holds the hash, and the entry is `idle`

### Requirement: The workbench script process keeps no network

The workbench script process SHALL run no task and SHALL get no `--allow-net`, also when the workbench runs tasks.

#### Scenario: The workbench script process keeps no network

- **WHEN** the workbench runs a task on Node.js 26
- **THEN** the flags of the workbench script process hold no `--allow-net`, and a workbench script that opens a TCP connection still gets `ERR_ACCESS_DENIED`

### Requirement: A task of a task process that stops fails

When the task process of the script host goes down while a task works, the runner SHALL send a task result with the error of the failure of the process for each task that it runs. The workbench script process and the handlers SHALL NOT be affected.

#### Scenario: The task process ends during a task

- **WHEN** a task works, and the task process ends with a signal
- **THEN** the entry of the task is `failed`, its error names the end of the task process, and `fault` of the part `update` is `null`
