## MODIFIED Requirements

### Requirement: The client starts a link with a hello message

The first message of the client SHALL be `hello`. It SHALL hold the version of the protocol and the list of the subsystems of the client, each with an ID and a kind. The version of this protocol SHALL be 2. The hub side SHALL attach each subsystem to the hub and SHALL answer with one `welcome` message.

#### Scenario: A page with two subsystems

- **WHEN** a client sends `hello` with version 2 and the subsystems `page` (output) and `page-controls` (input)
- **THEN** the two subsystems are attached to the hub, and the client gets one `welcome` message

#### Scenario: A message before the hello

- **WHEN** the first message of a client is `submit`
- **THEN** the hub side sends `refused` with the reason `malformed` and closes the connection

### Requirement: The hub side refuses a hello that it cannot serve

The hub side SHALL answer a `hello` that it cannot serve with a `refused` message, SHALL close the connection, and SHALL attach none of the subsystems. The message SHALL hold a reason and a text that says what is not correct. The reasons SHALL be `version`, with the list of supported versions, `malformed` for a list of subsystems that is empty or not correct, `id-in-use`, `unsupported` for a subsystem of the kind `model`, and `stopped` for a hub that is stopped.

#### Scenario: A client with a newer protocol

- **WHEN** a client sends `hello` with version 3
- **THEN** the client gets `refused` with the reason `version` and the list `[2]`, and the connection closes

#### Scenario: One ID of two is in use

- **WHEN** a client sends `hello` with the subsystems `page` and `keyboard`, and a subsystem with the ID `keyboard` is attached to the hub
- **THEN** the client gets `refused` with the reason `id-in-use`, and `page` is not attached to the hub

#### Scenario: A model subsystem

- **WHEN** a client sends `hello` with a subsystem of the kind `model`
- **THEN** the client gets `refused` with the reason `unsupported`

#### Scenario: The reserved ID

- **WHEN** a client sends `hello` with an input subsystem that has the ID `hub`
- **THEN** the client gets `refused` with the reason `id-in-use`

### Requirement: An applied message holds the input and the parts that changed

An `applied` message SHALL hold the recorded input, the object `parts`, and the object `patches`. For each part that is not the same object as in the last state that the hub side sent on this link, the message SHALL hold the whole part in `parts`, or a patch in `patches`, or nothing when the value is equal to its last value. It SHALL hold no other part, and no ID in the two objects. A rewind SHALL reach the client as an `applied` message with the input `hub/rewind`, with no other message.

#### Scenario: An input changes one part of two

- **WHEN** the joined state has the parts `store` and `time`, and an input changes only `time`
- **THEN** the `applied` message holds the input and the part `time` in `parts` or in `patches`, and it does not hold `store`

#### Scenario: A rewind on a link

- **WHEN** a client has a link, the hub accepted the inputs 1 to 4, and then the hub accepts a rewind to the input 2
- **THEN** the client gets an `applied` message with the sequence number 5 and the input `hub/rewind`, the link stays open, and a read of the remote port gives the joined state after the input 2

#### Scenario: One field of a large part changes

- **WHEN** the part `store` holds 95 entities, and an input changes one field of one component
- **THEN** the `applied` message holds a patch of `store` with the new value of that field, and it holds no other entity

#### Scenario: A new object with equal values

- **WHEN** an input gives a part a new object whose JSON text is equal to the JSON text of the last one
- **THEN** the `applied` message holds the input, and `parts` and `patches` do not hold that part

### Requirement: A remote port reports the end of its link

The code that opens a link SHALL get a failure with the reason and the text of the `refused` message when the hub side refuses the `hello`. After the start, the code SHALL be able to learn that the link ended. When a link ends, each send that has no result SHALL fail, each later send SHALL be rejected with the reason `not-running`, and a read SHALL give the last state. A remote port SHALL end its link when a sequence number is not one more than the last one.

#### Scenario: The connection is lost

- **WHEN** the connection of a remote port closes while one send has no result
- **THEN** that send fails, the code that opened the link learns that the link ended, and a read gives the last state

#### Scenario: A missing input

- **WHEN** a remote port that has the sequence number 4 gets an `applied` message with the sequence number 6
- **THEN** the remote port closes the connection and reports that the link ended

#### Scenario: A welcome with a different version

- **WHEN** a remote port that sent version 2 gets a welcome message with version 3
- **THEN** the remote port closes the connection, and the code that opened the link gets a failure

#### Scenario: A hub side with the old protocol

- **WHEN** a remote port sends `hello` with version 2 to a hub side that supports only version 1
- **THEN** the code that opened the link gets a failure with the reason `version`, the list `[1]`, and the text of the `refused` message

### Requirement: The protocol has a document for a client in a different language

The package SHALL hold a document of the protocol. The document SHALL give each message with each key and its type, the order of the messages, each reason of a `refused` message, and one full example of a link. The examples of the document SHALL be messages that the tests of the package also use. The document SHALL also give the address of a link, the kind of WebSocket message, the size of a message, the form of the numbers, and each value that a client can get.

#### Scenario: A message changes

- **WHEN** a change adds a key to the `welcome` message and does not change the example of the document
- **THEN** a test of the package fails

#### Scenario: A client in GDScript

- **WHEN** a person writes a remote port in GDScript with only the document, a WebSocket, and a JSON parser
- **THEN** the remote port opens a link to a hub in a Node.js process, keeps the joined state, and opens a new link after the hub side stops and starts

#### Scenario: A binary message

- **WHEN** a client sends a message as a binary WebSocket message
- **THEN** the document says that each message is a text message, and that the hub side answers a binary message with `refused` with the reason `malformed` and closes the connection

#### Scenario: A JSON parser that gives only floating-point numbers

- **WHEN** the JSON parser of a client gives each number as a floating-point number
- **THEN** the document says that each number of the protocol (a version, a sequence number, a request number, and the length `n` of a patch) is an integer, and that a client converts it to an integer before it compares or sends it

## ADDED Requirements

### Requirement: The hub side supports only version 2

The hub side SHALL support only version 2 of the protocol. The text of a refusal with the reason `version` SHALL name the version that the hub side supports and the version of the `hello`.

#### Scenario: A client with the old protocol

- **WHEN** a client sends `hello` with version 1
- **THEN** the client gets `refused` with the reason `version`, the list `[2]`, and the text `The hub supports protocol version 2, not 1.`, the hub attaches no subsystem, and the connection closes

### Requirement: The document of the protocol gives the patch

The document of the protocol SHALL give each key of a patch, the order in which a client applies the keys, each patch that is malformed, and one example of each key. Each example SHALL be a value that the tests of the package and the tests of the Godot remote port also use.

#### Scenario: The examples of a patch

- **WHEN** a test applies each patch example of the document to its state before
- **THEN** the result has the JSON text of the state after of that example

#### Scenario: A malformed example

- **WHEN** a test applies each malformed patch example of the document
- **THEN** each one gives an error, and the state before does not change

### Requirement: A patch holds the changes of one part

A patch SHALL be a JSON object with one or more of the keys `n`, `d`, `p`, and `s`, and no other key. It SHALL apply to an object or to an array. `n` SHALL be the new length of an array. `d` SHALL list the keys that an object loses. `p` SHALL hold a patch for each child that is an object or an array. `s` SHALL hold the new value of each key or index. A client SHALL apply `n`, then `d`, then `p`, then `s`.

#### Scenario: A field of a component

- **WHEN** a client holds a part `{ "entities": [{ "id": "e1", "fields": { "x": 1, "y": 2 } }] }` and gets the patch `{ "p": { "entities": { "p": { "0": { "p": { "fields": { "s": { "x": 5 } } } } } } } }`
- **THEN** the part is `{ "entities": [{ "id": "e1", "fields": { "x": 5, "y": 2 } }] }`

#### Scenario: A key is removed and a key is added

- **WHEN** a client holds `{ "a": 1, "b": 2 }` and gets the patch `{ "d": ["a"], "s": { "c": 3 } }`
- **THEN** the part is `{ "b": 2, "c": 3 }`, with the keys in this order

#### Scenario: A list grows

- **WHEN** a client holds `{ "log": ["a", "b"] }` and gets the patch `{ "p": { "log": { "n": 3, "s": { "2": "c" } } } }`
- **THEN** the part is `{ "log": ["a", "b", "c"] }`

#### Scenario: A list gets shorter

- **WHEN** a client holds `{ "log": ["a", "b", "c"] }` and gets the patch `{ "p": { "log": { "n": 1 } } }`
- **THEN** the part is `{ "log": ["a"] }`

### Requirement: The keys and the indexes of a patch

An index SHALL be a text of decimal digits with no leading zero, and SHALL be less than the length of the array after `n`. A key SHALL be in only one of `d`, `p`, and `s`. A key of `d` or `p` SHALL exist in the target. A new key in `s` SHALL be added after the other keys, in the order of `s`. For a new key of decimal digits, the hub side SHALL instead send the object whole, and a client MAY close the connection. Each new place of a longer array SHALL get its value from `s`.

#### Scenario: Two new keys

- **WHEN** a client holds `{ "a": 1 }` and gets the patch `{ "s": { "c": 3, "b": 2 } }`
- **THEN** the part is `{ "a": 1, "c": 3, "b": 2 }`, with the keys in this order

#### Scenario: A value of an existing key

- **WHEN** a client holds `{ "a": 1, "b": 2 }` and gets the patch `{ "s": { "a": 9 } }`
- **THEN** the part is `{ "a": 9, "b": 2 }`, with the keys in this order

#### Scenario: A list in a list

- **WHEN** a client holds `{ "grid": [[1, 2], [3, 4]] }` and gets the patch `{ "p": { "grid": { "p": { "1": { "s": { "0": 7 } } } } } }`
- **THEN** the part is `{ "grid": [[1, 2], [7, 4]] }`

#### Scenario: A new key of decimal digits

- **WHEN** an input changes a part from `{ "a": 1 }` to an object that also has the key `"1"`
- **THEN** the `applied` message holds the part whole in `parts`, and `patches` does not hold it

### Requirement: The state of a remote port has the JSON text of the state of the hub

After each `applied` message, for each part, the JSON text of the part of the remote port SHALL be equal to the JSON text of the part of the hub after that input, with the same order of the keys of each object. This SHALL apply to a part that came whole, to a part that came as a patch, and to a part that the message did not hold. The hub side MAY send a whole part in place of a patch at each time.

#### Scenario: 1,000 random inputs

- **WHEN** a client has a link, and the hub accepts 1,000 random inputs that add, change, move, and remove values at each depth of two parts, with rewinds between them
- **THEN** after each input, the JSON text of each part of the remote port is equal to the JSON text of the part of the hub

#### Scenario: A key in the middle

- **WHEN** an input gives the object `{ "a": 1, "c": 3 }` of a part the keys `a`, `b`, `c` in this order
- **THEN** the remote port holds an object with the keys `a`, `b`, `c` in this order

#### Scenario: A part changes its kind

- **WHEN** a part is an object, and an input makes it an array
- **THEN** the `applied` message holds the part in `parts`, and the remote port holds the array

#### Scenario: A rewind of a large part

- **WHEN** a client has a link to a hub with a part of 95 entities, the hub accepts 20 inputs that change fields, add an entity, and remove an entity, and then a rewind to the input 3
- **THEN** the JSON text of each part of the remote port is equal to the JSON text of the part of the hub after the input 3

### Requirement: A remote port keeps each object that a message did not change

A remote port SHALL keep the joined state immutable. For a patch, the remote port SHALL make a new object for the part and for each object and array on the way to a changed value, and SHALL keep each other object and array of the part as the same object. A part that an `applied` message does not hold SHALL stay the same object. A state that a reader got before the message SHALL NOT change.

#### Scenario: Two entities and one change

- **WHEN** the part `store` of a remote port holds two entities, and a patch changes one field of the first entity
- **THEN** a read gives a new object for `store` and for the first entity, the same object as before for the second entity, and each object is frozen

#### Scenario: A reader keeps an old state

- **WHEN** a reader holds the joined state of the input 4, and the remote port applies the patch of the input 5
- **THEN** the state that the reader holds is equal to the state of the input 4

### Requirement: A remote port closes the connection for a patch that it cannot apply

A remote port SHALL close the connection and treat the link as ended when an `applied` message has no object `parts` or no object `patches`, when one ID is in the two, when the client has no part for a patch, or when a patch or its target breaks a rule of the requirements "A patch holds the changes of one part" and "The keys and the indexes of a patch". A number `n` that is not an integer from 0 to 2^53 - 1 SHALL break the rule. The remote port SHALL NOT change its state for such a message.

#### Scenario: A patch for a key that does not exist

- **WHEN** a remote port holds the part `{ "a": { "x": 1 } }` and gets an `applied` message with the patch `{ "p": { "b": { "s": { "x": 2 } } } }`
- **THEN** the remote port closes the connection, reports that the link ended, and a read gives `{ "a": { "x": 1 } }`

#### Scenario: An index past the end

- **WHEN** a remote port holds the part `{ "list": [1, 2] }` and gets the patch `{ "p": { "list": { "s": { "2": 3 } } } }`
- **THEN** the remote port closes the connection and reports that the link ended

#### Scenario: A longer list with a hole

- **WHEN** a remote port holds the part `{ "list": [1] }` and gets the patch `{ "p": { "list": { "n": 3, "s": { "2": 3 } } } }`
- **THEN** the remote port closes the connection and reports that the link ended

#### Scenario: An unknown key of a patch

- **WHEN** a remote port gets a patch `{ "x": 1 }`
- **THEN** the remote port closes the connection and reports that the link ended

#### Scenario: An applied message of version 1

- **WHEN** a remote port gets an `applied` message with `parts` and no `patches`
- **THEN** the remote port closes the connection and reports that the link ended

#### Scenario: A new link after a bad patch

- **WHEN** a client that connects again gets a patch that it cannot apply
- **THEN** the client opens a new link, and the `welcome` message gives it the full joined state
