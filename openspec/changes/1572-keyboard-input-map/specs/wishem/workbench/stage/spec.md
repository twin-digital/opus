## ADDED Requirements

### Requirement: The stage takes the keys of the input maps while it has the focus

The stage SHALL read the input maps from the files `views/<Name>.input.json` of the part `product-code`, and run the keyboard input subsystem on the stage frame while it draws the product. The stage frame SHALL take the focus with a click and with the Tab key when the product has an input map. The subsystem SHALL send each `update/send` through the input port of the stage. A change of an input map SHALL apply with no reload of the page.

#### Scenario: A held key on the stage

- **WHEN** the fixture `input-map` runs on the stage, the time is paused, the stage has the focus, the right key is held, and 18 inputs `time/advance` of 50 ms come
- **THEN** the field `x` grows by 63

#### Scenario: The wish box

- **WHEN** the designer types text that holds the keys of the input map into the wish box
- **THEN** the stage sends no event

#### Scenario: A new input map while the product runs

- **WHEN** the agent writes a new input map while the stage shows the product
- **THEN** the stage uses the new keys with no reload of the page

### Requirement: The stage shows an input map that is not correct

When an input map of the part `product-code` is not correct, the stage SHALL NOT use it, and SHALL show the note `The input map <Name> is not correct: <first problem>` below the picture. The other input maps SHALL work.

#### Scenario: A wrong key name

- **WHEN** a person edits `Runner.input.json` and puts the key `Tab` into it
- **THEN** the stage shows the note, and the keys of `Runner` send nothing

### Requirement: A product with no input map works as before

With no input map, the stage SHALL NOT change the focus behavior of the stage frame, and a view that reads the keys itself SHALL work as before.

#### Scenario: The sample product

- **WHEN** the sample product, which has no input map, runs on the stage
- **THEN** the stage frame has no `tabIndex` unless its picture overflows, and the stage sends no event for a key
