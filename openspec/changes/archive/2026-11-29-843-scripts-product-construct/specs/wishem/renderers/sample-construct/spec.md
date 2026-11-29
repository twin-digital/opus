## MODIFIED Requirements

### Requirement: The sample construct starts from the model folder of the sample product

The process SHALL read the model folder of the sample product at each start, and the store SHALL start from that model at tick 0. The store SHALL run the scripts of the folder `scripts/` of the sample product. The process SHALL write no file.

#### Scenario: The first state

- **WHEN** the process starts
- **THEN** the part `time` has `ticks` 0, the color of the sample entity is `#1d4ed8`, and its count is `0`

#### Scenario: One tick

- **WHEN** the process runs at tick 0 and a client of the link sends `time/advance` with 500
- **THEN** the color of the sample entity is `#b91c1c`, and its count is `1`

#### Scenario: A start after a stop

- **WHEN** the construct applied ticks, the process stops, and the process starts again
- **THEN** the part `time` has `ticks` 0, and the color is `#1d4ed8`

#### Scenario: No file changes

- **WHEN** the construct runs and applies ticks
- **THEN** the `state.json` of the model folder of the sample product does not change

### Requirement: One table of color cases

The package `@thrashplay/wishem-sample-product` SHALL export a table of color cases and the fallback color from its subpath `color-cases`. Each case SHALL hold a name, a value or no value, and the color in lower case that a view draws for it. The table SHALL hold each value of the scenarios of "A color of the sample construct is #rrggbb", no value, and each color of the script `Color`. The tests of each of the three `ClearColor` views SHALL check each case.

#### Scenario: The colors of the color behavior

- **WHEN** a test reads the table
- **THEN** each color of the script `Color` is a case that gives the same color

#### Scenario: A renderer that does not follow the rule

- **WHEN** the view of one renderer draws a different color for one case of the table
- **THEN** a unit test of the package of that view fails

#### Scenario: The copy of the table for Godot

- **WHEN** the JSON copy of the table in `renderer-godot` differs from the table of the sample product
- **THEN** a unit test of `renderer-godot` fails
