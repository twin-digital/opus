## ADDED Requirements

### Requirement: The check of a script refuses new assets in a pure handler

The check of a script SHALL refuse a handler that is not a task and whose result has the key `newAssets`. When the code has no TypeScript error, the problem is `The handler "<name>" returns "newAssets", but only a task can add assets.`, also with no annotation of the result. It SHALL give no such problem for a task.

#### Scenario: A pure handler with newAssets

- **WHEN** the code of `Color` is `export default { 'time/advance': () => ({ newAssets: [] }) }` with no annotation
- **THEN** the result holds `passes: false` and one problem only: `The handler "time/advance" returns "newAssets", but only a task can add assets.`

#### Scenario: A pure handler of an annotated script

- **WHEN** the code of `Color` is `const script: Script<P> = { 'time/advance': () => ({ color: 'a', newAssets: [] }) }` and `export default script`
- **THEN** the result holds `passes: false` and one problem only: `The handler "time/advance" returns "newAssets", but only a task can add assets.`

#### Scenario: A task with newAssets

- **WHEN** the code of `Generator` has `generate: task(async (_props, { newId }) => ({ newAssets: [{ id: newId('asset'), components: [] }] }))`
- **THEN** the result holds `passes: true`
