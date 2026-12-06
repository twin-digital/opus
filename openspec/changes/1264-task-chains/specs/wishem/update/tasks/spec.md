# Spec Delta

## MODIFIED Requirements

### Requirement: One task runs for each component at a time

While the entry of a component has the status `working`, the update subsystem SHALL refuse an input `update/send` whose handler is a task of that component, with the reason `invalid` and the message `The task of the component <ID> is working.` For a `changed` from a task result to a task handler of that component, it SHALL put a mark, and the mark SHALL wait as a pending mark. For each other event of a task handler of that component, it SHALL put no mark and SHALL NOT refuse the input.

#### Scenario: A second custom event

- **WHEN** the task of `C` is working, and an input subsystem sends `update/send` with `generate` for `C`
- **THEN** the hub refuses the input with the message `The task of the component C is working.`, and the record does not hold it

#### Scenario: A change while the task works

- **WHEN** the task of the `changed` handler of `C` is working, and an input changes a mapped prop of `C`
- **THEN** the input is accepted, and the entry of `C` keeps its mark

#### Scenario: A change from a task result while the task works

- **WHEN** the task of the `changed` handler of `D` is working, and a task result writes a mapped prop of `D` through a reference
- **THEN** the input is accepted, the entry of `D` stays `working` with its `seq`, and `pending` of the entry holds one mark with the path of that result and `D`

### Requirement: A task result applies the returned writes with the usual checks

The input `tasks/result` with `{ component, seq, result, path }` SHALL apply the own props and the writes `through` of `result` with the rules of the result of a pure handler: the prop map, the prop values, the rules of a write through a reference, and the checks of the store. The writes SHALL apply as the writes of one input. The entry SHALL become `idle`. A task result SHALL send `changed` only to the targets of its writes `through`, as "A task result sends changed to its targets" says.

#### Scenario: A result with an image

- **WHEN** the task of `C` returns `{ image: H }`, the byte index holds `H`, and the runner sends the result
- **THEN** the field `image` of `C` holds `H`, `writes` of the part `update` has the `set-field` with the script `Generator`, and the entry of `C` is `idle` with `error` `null`

#### Scenario: A result that writes through a reference

- **WHEN** the result is `{ through: { target: { image: H } } }`, and `target` refers to a valid target
- **THEN** the field of the target holds `H`

#### Scenario: No changed to the own component

- **WHEN** the result of the task of `C` writes `image` of `C`, and the script of `C` has a handler of `changed` that maps `image`
- **THEN** the handler of `changed` of `C` does not run for that input

## ADDED Requirements

### Requirement: A task result sends changed to its targets

For each started, enabled component of the own store that a write `through` of a task result changed, except the component of the task, the update subsystem SHALL send `changed` with the names of the changed props in the order of the map, in the input of the task result. A pure handler of `changed` SHALL run. A task handler of `changed` SHALL get a mark. A target in a different store SHALL get no event.

#### Scenario: The target has a task

- **WHEN** the task result of `A` (input 50) writes `image` and `round` of `B` through `next`, and the script of `B` has `changed: task(...)`
- **THEN** `marks` of the part `update` holds one mark for `B` with the event `{ type: 'changed', props: ['image', 'round'] }` and `seq` `50`, and the entry of `B` is `working`

#### Scenario: The target has a pure handler

- **WHEN** the task result of `A` writes `image` of `B` through `next`, and the handler of `changed` of `B` returns `{ seen: 1 }`
- **THEN** `seen` of `B` is `1` after the input of the task result

#### Scenario: The same value

- **WHEN** the task result of `A` writes through `next` the value that `image` of `B` holds
- **THEN** `B` gets no `changed`

### Requirement: A mark holds its path

Each task mark and each entry of the part `tasks` SHALL hold `path`, a list of component IDs. A mark from a `changed` of a task result SHALL have the path of that task result followed by its own component. Each other mark SHALL have the path that holds only its own component. A chain SHALL have no limit of the length of a path.

#### Scenario: A chain of three

- **WHEN** a person sends `generate` to `A`, the result of `A` writes into `B`, and the result of `B` writes into `C`
- **THEN** the path of `A` is `[A]`, the path of `B` is `[A, B]`, and the path of `C` is `[A, B, C]`

### Requirement: The record holds the path of a task result

The runner SHALL send the path of the entry in the payload of `tasks/result`. The construct SHALL refuse with the reason `invalid` a `tasks/result` whose `path` differs from the path of the entry. A payload with no `path` SHALL use the path of the entry.

#### Scenario: The payload

- **WHEN** the task of `B` with the path `[A, B]` ends
- **THEN** the record holds `tasks/result` with `path` `[A, B]`

#### Scenario: A different path

- **WHEN** the entry of `B` has the path `[A, B]`, and an input `tasks/result` for `B` with the `seq` of the entry has `path` `[B]`
- **THEN** the hub refuses the input, and no field changes

### Requirement: A write into a component on the path fails the task result

When a write `through` of a task result changes a field of a component that is on the path of the result, the input SHALL apply no write of the result, and the entry of the task component SHALL become `failed` with the error `The write through the reference "<prop>" enters a cycle: <cycle>.` and with `cycle`, the path followed by that component. `fault` SHALL stay `null`.

#### Scenario: A cycle of two

- **WHEN** `next` of `A` refers to `B`, `next` of `B` refers to `A`, the task result of `A` writes into `B`, and the task of `B` (path `[A, B]`) returns `{ seen: 2, through: { next: { round: 3 } } }`
- **THEN** `seen` of `B` and `round` of `A` do not change, the entry of `B` is `failed` with `The write through the reference "next" enters a cycle: A -> B -> A.`, and `cycle` of `B` is `[A, B, A]`

#### Scenario: A write into the own component

- **WHEN** `next` of `A` refers to `A`, and the task result of `A` (path `[A]`) changes `round` through `next`
- **THEN** no field changes, and the entry of `A` is `failed` with `cycle` `[A, A]`

### Requirement: The target of a refused write shows the cycle

When a write enters a cycle, the entry of the target SHALL get `cycle`, the same list as the entry of the task component, and SHALL keep its status. A target with no entry SHALL get an entry with the status `idle`, `event` `null`, its own component as its path, and that `cycle`. The next mark of a component SHALL set its `cycle` to `null`.

#### Scenario: The first component of the cycle

- **WHEN** the write of `B` into `A` enters the cycle `[A, B, A]`, and the entry of `A` is `idle`
- **THEN** the entry of `A` is `idle` with `cycle` `[A, B, A]`

#### Scenario: A target with no entry

- **WHEN** the task result of `B` (path `[A, B]`) writes into `A`, which never had a task
- **THEN** the part `tasks` has an entry for `A` with the status `idle`, `event` `null`, and `cycle` `[A, B, A]`

### Requirement: Two paths to one component run two times

The rule SHALL use the path, not each component that the chain reached. When a task result ends a task, the first pending mark of that entry SHALL become the working task in the same input, with the `seq` of that input. The runner SHALL start it as a new task.

#### Scenario: A diamond

- **WHEN** the result of `A` writes into `B` and `C`, the results of `B` and `C` each write into `D`, and the task of `D` works when the second result comes
- **THEN** the task of `D` runs two times, one time with the path `[A, B, D]` and one time with the path `[A, C, D]`

### Requirement: A stop and an interrupt drop the pending marks

`tasks/stop` and `tasks/interrupt` SHALL make the `pending` list of the entry empty. No pending mark SHALL start after a stop, a rewind, or a start from a record.

#### Scenario: A stop with a pending mark

- **WHEN** the task of `D` works with one pending mark, and a person sends `tasks/stop` for `D`
- **THEN** the entry of `D` is `failed` with `The task was stopped.`, `pending` is empty, and the runner starts no task for `D`

### Requirement: A fault of a target keeps the writes of the task result

When a pure handler of a target that got `changed` from a task result throws, the update subsystem SHALL hold the fault as for each other input. The writes of the task result SHALL stay, and the entry of the task component SHALL become `idle`.

#### Scenario: The handler of the target throws

- **WHEN** the task result of `A` writes `image` of `B`, and the handler of `changed` of `B` throws
- **THEN** `image` of `B` holds the new hash, `fault` names the script of `B`, and the entry of `A` is `idle`

### Requirement: A replay gives the same refusal of a cycle

A rewind and a replay SHALL give the same marks, paths, pending marks, cycles, and fields as the first run, and SHALL start no task.

#### Scenario: A replay of a cycle

- **WHEN** a new hub replays the record of the scenario "A cycle of two"
- **THEN** the part `tasks` and the fields equal those of the first hub, and the executor runs no task
