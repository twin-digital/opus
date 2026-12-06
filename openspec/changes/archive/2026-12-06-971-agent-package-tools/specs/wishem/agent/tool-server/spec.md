## MODIFIED Requirements

### Requirement: A change after the reply removes the answer

When the hub accepts an input of the wish whose type does not start with `agent/` after the session kept an answer, the session SHALL remove the answer. An `agent/ask` or `agent/approve` of the wish SHALL not remove it. The session SHALL also give no answer when the live inputs of the wish no longer pass the check of the targets for that answer (for example after a rewind). The agent SHALL then call `reply` again to give an answer.

#### Scenario: A write after the reply

- **WHEN** the agent calls `reply`, and then calls `writeScript`, which the hub accepts
- **THEN** the session keeps no answer

#### Scenario: A rewind after the reply

- **WHEN** the agent calls `reply` with a change of the target `product`, and a rewind then removes the input of the wish that changed the product
- **THEN** the session keeps no answer

#### Scenario: A request after the reply

- **WHEN** the agent calls `reply`, and the wish then sends `agent/ask` that the hub accepts
- **THEN** the session keeps its answer

## ADDED Requirements

### Requirement: A package input counts as a change of its target

For the check of the targets of the tool reply, a `packages/add` or `packages/remove` of the wish SHALL count as a change of the target of its `side`.

#### Scenario: A package of the product

- **WHEN** a wish added `noise` to the product and changed nothing else, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is not an error

#### Scenario: A package with no tag

- **WHEN** a wish added `png` to the workbench, and the agent calls `reply` with no change
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`
