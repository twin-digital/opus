## ADDED Requirements

### Requirement: The guide gives the status of a task in a view

The topic `view-api` SHALL give `wishem.task` with the fields of a `TaskView`, `wishem.stopTask()` with its outcomes, and `wishem.taskOf(component)`, with a view that shows the status and a button `Stop`. The topic `renderers` SHALL give the same three members in the tools of a PixiJS view, and SHALL say that a Godot view gets no status of a task. Each code example SHALL pass the type check of the guide.

#### Scenario: The topic view-api

- **WHEN** the agent calls `guide` with `view-api`
- **THEN** the text names `task`, `stopTask`, `taskOf`, `IDLE_TASK`, the four statuses, and `outOfDate`, and its example passes the type check

#### Scenario: The topic renderers

- **WHEN** the agent calls `guide` with `renderers`
- **THEN** the row of `pixi` names the tools of a task, and the section of Godot says that a Godot view gets no status of a task
