## MODIFIED Requirements

### Requirement: The remote port follows the document of the protocol

The remote port SHALL use protocol version 2 of `nodejs/wishem/hub/LINK.md`. It SHALL send each message as a WebSocket text message. It SHALL accept a `welcome` message of at least 1 MiB.

#### Scenario: The examples of the document

- **WHEN** the remote port gets each message of the full example of `LINK.md` in order
- **THEN** it sends the messages of the client of that example, and its joined state is equal to the state of the example after each message

#### Scenario: A large joined state

- **WHEN** the `welcome` message holds a joined state of 1 MiB
- **THEN** the remote port gives the link to its subsystems with that joined state

#### Scenario: The Godot application and a hub of version 2

- **WHEN** the Godot application opens a link to the sample construct, and the construct applies ticks
- **THEN** the application draws the color and the count of each tick, as it does with whole parts

### Requirement: The remote port keeps the joined state

For each `applied` message, the remote port SHALL replace each part that `parts` holds, SHALL apply each patch that `patches` holds as the document of the protocol says, and SHALL keep each other part as the same object. A patch SHALL NOT change a dictionary or an array that a reader got before the message. Then the remote port SHALL give the event `applied` with the recorded input to each listener of each port, in the order of registration. It SHALL give the events `started` and `stopping`.

#### Scenario: A part that did not change

- **WHEN** an `applied` message holds the part `time` and not the part `store`
- **THEN** `read()` after the event gives a new part `time` and the same object for the part `store`

#### Scenario: A rewind

- **WHEN** the remote port gets an `applied` message with the input `hub/rewind` and the parts that the rewind changed
- **THEN** `read()` gives the state after the target of the rewind, and each listener gets one event `applied`

#### Scenario: The patch examples of the document

- **WHEN** the remote port applies each patch example of `LINK.md` to its state before
- **THEN** the JSON text of the result is equal to the JSON text of the state after of that example

#### Scenario: An index that the parser gives as a floating-point number

- **WHEN** a patch holds `n` as `3.0`
- **THEN** the remote port uses the length 3

#### Scenario: A reader keeps an old state

- **WHEN** a view holds the part `store` of the input 4, and the remote port applies a patch of `store` for the input 5
- **THEN** the dictionary that the view holds has the values of the input 4

## ADDED Requirements

### Requirement: The Godot remote port closes the connection for a patch that it cannot apply

The remote port SHALL close the connection, SHALL keep its state, and SHALL treat the link as ended for each `applied` message and each patch that the document of the protocol names as malformed. It SHALL obey the same rule as the reference client of `hub`. It SHALL then connect again as after each other end of a link.

#### Scenario: The malformed patch examples of the document

- **WHEN** the remote port gets each malformed patch example of `LINK.md`
- **THEN** for each one the remote port closes the socket, `down` comes one time, and `read()` gives the state before the message

#### Scenario: An applied message with no patches

- **WHEN** the remote port gets an `applied` message with `parts` and no key `patches`
- **THEN** the remote port closes the socket and `down` comes one time
