## ADDED Requirements

### Requirement: The topic tasks gives the new assets of a task result

The topic `tasks` SHALL give the key `newAssets` of a task result: its form, `product: true`, the order of the writes, `newId` in the context, a reference to a new asset in the same result, no write after a refusal, the refusal texts, and the IDs in a replay. It SHALL hold one `ts` example of a task that adds a candidate and a product asset.

#### Scenario: The text of the new assets

- **WHEN** an agent reads `tasks`
- **THEN** the topic names `newAssets`, `product: true`, `newId`, and the text `The new asset <id> cannot go into the product: the task does not run in the workbench.`

#### Scenario: The example of the new assets

- **WHEN** a test gives the `ts` example of the new assets to the check, with a sidecar and definitions with the fields `prompt`, `service`, `target`, `outputs`, and `picked`
- **THEN** the check gives no problem, and the example returns `newAssets`, `outputs`, `picked`, `target`, and `through`

### Requirement: The topic script-api names the reserved key newAssets

The topic `script-api` SHALL say that `newAssets` is a reserved name of a prop map, as `through` is, and that only the result of a task can hold it, with the fault `The key "newAssets" is only for the result of a task.` and a pointer to the topic `tasks`.

#### Scenario: The reserved key

- **WHEN** an agent reads `script-api`
- **THEN** the item of the reserved name names `through` and `newAssets`, and the text names the topic `tasks`
