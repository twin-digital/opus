# wishem/core/byte-index Specification

## Purpose

Defines the byte index: the model subsystem that holds, for each content hash, the media type, the size, and, for an image, the width and the height of its bytes. A script, a view, and the agent read it in the joined state without the bytes.

## Requirements

### Requirement: The byte index is a model subsystem that holds one entry for each hash

The byte index SHALL be a model subsystem of a hub. Its part SHALL be an object with one key for each content hash, and the value of a key SHALL be the entry of those bytes: `mediaType`, `size`, and, only for bytes with a known picture size, `width` and `height`. The part SHALL hold no address, no path, and no bytes. The code that makes a byte index SHALL give its ID and MAY give its first entries.

#### Scenario: A byte index with one first entry

- **WHEN** a hub is made with a byte index with the ID `bytes` and the first entry `sha256-e10544b4…dd228` with `mediaType` `image/png`, `size` `75`, `width` `2`, and `height` `2`
- **THEN** the joined state has the key `bytes`, and its part holds that entry under that hash, with only the keys `mediaType`, `size`, `width`, and `height`

#### Scenario: No first entries

- **WHEN** a hub is made with a byte index with the ID `product-bytes` and no first entries
- **THEN** the part `product-bytes` is an empty object

#### Scenario: A first entry that is not correct

- **WHEN** a byte index is made with a first entry whose hash is in uppercase
- **THEN** the byte index is not made, and the error holds the problem of the hash

### Requirement: An input adds an entry to the byte index

The input `<id>/add` SHALL hold `hash`, `mediaType`, `size`, and, for bytes with a known picture size, `width` and `height`. When the byte index has no entry for the hash, the new part SHALL hold the new entry, and each other entry SHALL be the same object as before.

#### Scenario: A new hash

- **WHEN** the byte index `bytes` holds one entry, and an input subsystem sends `bytes/add` for a second hash with `mediaType` `image/png`, `size` `70`, `width` `3`, and `height` `1`
- **THEN** the part holds two entries, and the first entry is the same object as before

#### Scenario: Bytes with no picture size

- **WHEN** an input subsystem sends `bytes/add` with `mediaType` `audio/wav`, `size` `44`, and no `width` and no `height`
- **THEN** the entry holds only `mediaType` and `size`

### Requirement: An entry of a hash does not change

The bytes of a hash do not change, so the entry of a hash SHALL NOT change. An `add` of a hash that the byte index has, with an equal entry, SHALL give the same part. An `add` of a hash that the byte index has, with an entry that is different, SHALL be refused.

#### Scenario: The same entry again

- **WHEN** the byte index holds an entry, and an input subsystem sends `bytes/add` with the same hash and an equal entry
- **THEN** the input is accepted, and the part is the same object as before

#### Scenario: A different entry for a hash

- **WHEN** the byte index holds the hash `sha256-e10544b4…dd228` with the size `75`, and an input subsystem sends `bytes/add` with that hash and the size `76`
- **THEN** the input is refused with the reason `invalid`, a problem names the hash, and the part does not change

### Requirement: The byte index refuses an entry that is not correct

The byte index SHALL refuse an `add` input whose `hash` is not a content hash, whose `mediaType` is not `<type>/<subtype>` in lowercase with no parameters, whose `size` is not an integer of 0 or more, or that has only one of `width` and `height`, or a `width` or a `height` that is not a positive integer. Each problem SHALL have the path of its key in the payload.

#### Scenario: A media type with a parameter

- **WHEN** an input subsystem sends `bytes/add` with the `mediaType` `image/png; x=1`
- **THEN** the input is refused, and the problem has the path `["payload", "mediaType"]`

#### Scenario: A width with no height

- **WHEN** an input subsystem sends `bytes/add` with `width` `2` and no `height`
- **THEN** the input is refused, and the problem has the path `["payload", "height"]`

#### Scenario: A size that is not an integer

- **WHEN** an input subsystem sends `bytes/add` with the `size` `1.5`
- **THEN** the input is refused, and the problem has the path `["payload", "size"]`

### Requirement: A media type is normalized before a check

`core` SHALL give a function that normalizes a media type: it SHALL remove each parameter, remove the spaces at the two ends, and change the text to lowercase. It SHALL give no value for text that does not give `<type>/<subtype>` after these steps. Each writer of an entry SHALL normalize the media type before the `add` input.

#### Scenario: A media type in uppercase with a parameter

- **WHEN** the function gets `Image/PNG; x=1`
- **THEN** it gives `image/png`

#### Scenario: Text that is not a media type

- **WHEN** the function gets `png`
- **THEN** it gives no value

### Requirement: The entries of the byte index are in the record

Each `add` input SHALL be in the record of the hub, with its source. A rewind SHALL return the part of the byte index to its value at the target, and a replay of the record SHALL give the same part.

#### Scenario: A rewind before an add

- **WHEN** the byte index holds one entry `H1`, an input subsystem sends `bytes/add` for `H2`, and then sends `hub/rewind` with the sequence number before that input
- **THEN** the part holds `H1` and does not hold `H2`

#### Scenario: A replay

- **WHEN** a second hub replays the record of a hub whose byte index got two `add` inputs
- **THEN** the parts of the two byte indexes are equal

### Requirement: The byte index runs with no Node.js API

The byte index and its functions SHALL run in a web browser and in Node.js. They SHALL NOT read a file or use an API that only Node.js has.

#### Scenario: The byte index in a process with no file system

- **WHEN** a hub with a byte index is made in an environment that has no file system
- **THEN** the byte index gives its part and applies `add` inputs
