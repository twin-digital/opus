## MODIFIED Requirements

### Requirement: A tick adds 1 to each count

The package SHALL give the script `Count`: `scripts/Count.ts` and `scripts/Count.script.json`, for the component type `Counter`. Its handler of `time/advance` SHALL add 1 to the `count` value of each `Counter` component when the value is a number. It SHALL NOT change a value that is not a number. It SHALL NOT refuse a tick.

#### Scenario: Three ticks

- **WHEN** a hub has the time subsystem first, the two subsystems of the update of the sample store with the scripts of the sample product after it, and it gets `update/start` and three ticks
- **THEN** the count of the sample entity is the number `3`

#### Scenario: A count that a person set

- **WHEN** the count is `41`, and the hub gets one tick
- **THEN** the count is `42`

#### Scenario: A count that is not an integer

- **WHEN** the count is `1.5`, and the hub gets one tick
- **THEN** the count is `2.5`

#### Scenario: A count that is not a number

- **WHEN** the definition of `Counter` gives `count` the type `string`, the count is `many`, and the hub gets one tick
- **THEN** the hub accepts the tick, the count stays `many`, and the part `time` has one more tick

#### Scenario: A tick with no counter

- **WHEN** no entity has a `Counter` component, and the hub gets one tick
- **THEN** the part of the store is the same object as before

#### Scenario: An input of the store

- **WHEN** the update subsystem with the scripts of the sample product gets `store/set-field` that sets the color to `#15803d`
- **THEN** the part holds `#15803d`, as with the store alone

### Requirement: The count follows the record

The count SHALL depend only on the inputs of the record. A rewind and a replay SHALL give the same counts as the first run.

#### Scenario: A replay

- **WHEN** a hub with the time subsystem and the two subsystems of the update with the scripts of the sample product gets `update/start` and five ticks, and a new hub replays its record
- **THEN** the new hub has the same count

#### Scenario: A rewind

- **WHEN** a hub gets five ticks, and then `hub/rewind` returns to the state after the second tick
- **THEN** the count is `2`

#### Scenario: The clock advances the count

- **WHEN** a clock with a step length of 100 milliseconds starts on a hub with the time subsystem and the two subsystems of the update with the scripts of the sample product, the scripts started, and 500 milliseconds of real time pass
- **THEN** the count is `5`

### Requirement: A tick sets each color

The package SHALL give the script `Color`: `scripts/Color.ts` and `scripts/Color.script.json`, for the component type `Color`. Its handler of `time/advance` SHALL set the `color` field of each `Color` component to the color at the position `ticks` modulo 4 of the list `#1d4ed8`, `#b91c1c`, `#15803d`, `#a16207`. The first color of the list SHALL be the color of the model folder. The handler SHALL be a pure function of the props and the event.

#### Scenario: One tick

- **WHEN** a hub has the time subsystem first, the two subsystems of the update of the sample store with the scripts of the sample product after it, and it gets `update/start` and one tick
- **THEN** the color of the sample entity is `#b91c1c`

#### Scenario: Four ticks

- **WHEN** the hub gets four ticks from tick 0
- **THEN** the color of the sample entity is `#1d4ed8`

#### Scenario: A color that a person set

- **WHEN** an input `store/set-field` sets the color to `#000000` at tick 1, and the hub gets one tick
- **THEN** the color is `#15803d`

#### Scenario: A rewind

- **WHEN** a hub gets three ticks, and then `hub/rewind` returns to the state after the first tick
- **THEN** the color is `#b91c1c`, and the count is `1`

## REMOVED Requirements

### Requirement: The root entry exports the behaviors of the product

**Reason**: The scripts of the sample product are files of the folder `scripts/`, not an export of the root entry. A product construct loads that folder.
**Migration**: Give `--product-scripts nodejs/wishem/sample-product/scripts` in place of `--product-code @thrashplay/wishem-sample-product`, or call `loadScripts` of `@thrashplay/wishem-scripts/node` with that folder.

## ADDED Requirements

### Requirement: The sample product has scripts

The folder `scripts/` of the sample product SHALL hold the scripts `Color` and `Count`, each with a sidecar that has a prop map, and the generated files `Color.script.gen.ts` and `Count.script.gen.ts`. The sidecar of `Color` SHALL map `color` to `fld_694d6cb2-97e8-444e-961e-aa76744837fb`. The sidecar of `Count` SHALL map `count` to `fld_ef085a2e-22ef-4409-bac4-9cd5648d0705`. The root entry SHALL NOT import a script.

#### Scenario: The sidecars

- **WHEN** a test reads `scripts/Color.script.json` and `scripts/Count.script.json`
- **THEN** the first has the component type `ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512` and the prop map `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`, and the second has the component type `ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d` and the prop map `{ "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }`

#### Scenario: The generated files are current

- **WHEN** a test runs the generator of the script types with `check: true` on `scripts/` and the definitions of `model/`
- **THEN** each file has the status `current`

#### Scenario: The product construct runs the scripts

- **WHEN** the workbench names `nodejs/wishem/sample-product/scripts` as the product scripts, and a product construct gets three ticks
- **THEN** the count of the sample entity is three more than the count at the start, and the color is `#a16207`
