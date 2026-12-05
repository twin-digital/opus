## MODIFIED Requirements

### Requirement: The tool reply checks the targets against the changes of the wish

The check SHALL use the live inputs whose source is the wish and whose type does not start with `agent/`. A `packages/add` or `packages/remove` of the wish SHALL count as a change of the target of its `side`. A tag with no change of its target, and a changed target with no tag, SHALL each give an error. The tag of `product` is `game`, and the tag of `workbench` is `workbench`.

#### Scenario: A tag with no change

- **WHEN** a wish changed only the product, and the agent calls `reply` with a change of the target `workbench`
- **THEN** the result is the error `The reply tags a change "workbench", but the wish made no change of the target workbench.`, and the session keeps no answer

#### Scenario: A change with no tag

- **WHEN** a wish wrote a script of the workbench and set a field of the product, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`

#### Scenario: A wish with no change

- **WHEN** a wish made no change, and the agent calls `reply` with no change
- **THEN** the result is not an error

#### Scenario: A package of the product

- **WHEN** a wish added `noise` to the product and changed nothing else, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is not an error

#### Scenario: A package with no tag

- **WHEN** a wish added `png` to the workbench, and the agent calls `reply` with no change
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`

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
