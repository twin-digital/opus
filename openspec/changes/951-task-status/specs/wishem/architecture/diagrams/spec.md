## ADDED Requirements

### Requirement: The entity diagram of the task facts

The architecture document SHALL hold an entity diagram of the task facts, in `nodejs/wishem/docs/architecture/entities-task-facts-light.svg` and `entities-task-facts-dark.svg`. The diagram SHALL show each entity of the file `.wishem/tasks.json` of the model folder of the workbench, its keys, and each relationship with its cardinality.

#### Scenario: The facts of the task results

- **WHEN** the task storage keeps, in `.wishem/tasks.json`, one fact for each component with the field IDs and the hash of its last successful task result
- **THEN** the entity diagram shows `TaskFact` with the primary key `Component.id` and the keys `fields` and `hash`, and a relationship from `Component` to `TaskFact` with the label "Has the result facts of", with the mark "zero or one" at `TaskFact` and the mark "one" at `Component`, and the text of the document says that only the workbench writes the file, that it is local (`.wishem/` is in the `.gitignore` of a project), and that it holds no value of a field

#### Scenario: A change adds an entity to the file

- **WHEN** a change adds a kind of record to `.wishem/tasks.json`
- **THEN** the entity diagram of the task facts shows the new entity, its keys, and its relationships

### Requirement: The diagrams show the task storage

The component diagram of the workbench process SHALL show the task storage. The table of the components SHALL say that the storage sends `tasks/restore` at the start, writes `.wishem/tasks.json` when the facts of the part `tasks` change, and writes no other file.

#### Scenario: The component diagram

- **WHEN** the workbench runs with its scripts
- **THEN** the component diagram of the workbench process shows the task storage, a relationship from it to the workbench construct with the label "Restores the result facts, reads the part tasks", and a relationship from it to the model folder with the label "Reads and writes .wishem/tasks.json [file system]"
