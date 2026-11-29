## ADDED Requirements

### Requirement: The update subsystem can read a byte index

The code that makes the update subsystem (`createUpdate` or `createUpdateSubsystem`) MAY give the ID of a byte index that is earlier in the order of the hub. The update subsystem SHALL then give the part of that byte index of the same input to the lookup `bytes` of each handler. The update subsystem SHALL give the `context` of its input to the store for each write of a handler, so that a store with a byte index checks each write.

#### Scenario: A handler reads the size of an image

- **WHEN** a hub has `time`, the byte index `bytes` with the entry of `H1` (`width` `2`), and the update subsystem with `byteIndex` `bytes`, and a script sets a `number` prop to `context.bytes(props.image)?.width`
- **THEN** after a tick, the prop holds `2`

#### Scenario: A handler writes a hash with no entry

- **WHEN** the store of the update subsystem has the byte index `bytes`, and a handler writes a hash that `bytes` does not hold to a `bytes` field
- **THEN** the input of the event is accepted, the write of the handler is not applied, and the update subsystem holds a fault of the handler whose message names the hash and the byte index `bytes`
