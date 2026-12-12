## ADDED Requirements

### Requirement: The entity diagram of the wish times

The architecture document SHALL hold an entity diagram of the wish times, in `nodejs/wishem/docs/architecture/entities-wish-times-light.svg` and `entities-wish-times-dark.svg`. It SHALL show `WishTimes` with the primary key `wish`, `TurnTime` and `CallTime` each with the keys `WishTimes.wish` and its index, and the relationship "Holds" from `WishTimes` ("exactly one") to each of them ("zero or more").

#### Scenario: The wish times

- **WHEN** a person reads the entity diagram of the wish times
- **THEN** it shows `WishTimes`, `TurnTime`, and `CallTime`, and the text says that the folder is `.wishem/wish-times` of the workbench model folder, that one file holds the record of one wish, that only the workbench writes it, that it is local, that it holds no code and no argument of a tool, and that the folder keeps at most 200 files

#### Scenario: A change adds an entity to the wish times

- **WHEN** a change adds a kind of record to a wish times file
- **THEN** the entity diagram of the wish times shows the new entity, its keys, and its relationships

### Requirement: The diagrams show the write of the wish times

The component diagram of the workbench process SHALL show a relationship from the agent subsystem to the model folder with the label "Writes .wishem/wish-times/<wish>.json [file system]". The table of the components SHALL say that the agent subsystem gives the time record of each wish to the start script, which writes the file.

#### Scenario: The component diagram

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** it shows the relationship from the agent subsystem to the model folder with the label "Writes .wishem/wish-times/<wish>.json [file system]", and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

### Requirement: The description and the container table name the write of the wish times

The description of the component diagram of the workbench process (in `render.mjs`) and its alt text in the architecture README SHALL say that the agent subsystem gives the time record of each wish to the start script, which writes `.wishem/wish-times/<wish>.json` of the model folder. The row "Model folder" of the container table SHALL name `.wishem/wish-times/`, with one file of the time record for each wish.

#### Scenario: The description and the row

- **WHEN** a person reads the description of the component diagram of the workbench process, its alt text, and the row "Model folder"
- **THEN** the description and the alt text name the write of `.wishem/wish-times/<wish>.json`, and the row names `.wishem/wish-times/`
