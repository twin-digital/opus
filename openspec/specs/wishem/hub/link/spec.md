# wishem/hub/link Specification

## Purpose

Defines the link between a hub and the subsystems of a process that has no hub: the messages of the protocol, its version, the start and the end of a link, and the behavior of a remote port. The hub itself belongs to `wishem/hub/construct`. The server that accepts a connection belongs to the process that holds the hub.

## Requirements

### Requirement: A link is a sequence of JSON messages on one connection

A link SHALL use one connection that carries text messages in order in each direction. Each message SHALL be one JSON object with a key `t` that holds the type of the message. The side that holds the subsystems is the client. The side that holds the hub is the hub side.

#### Scenario: A message that is not a JSON object

- **WHEN** the hub side gets a message that is not a JSON object with a string `t`
- **THEN** the hub side sends a `refused` message with the reason `malformed` and closes the connection

### Requirement: The client starts a link with a hello message

The first message of the client SHALL be `hello`. It SHALL hold the version of the protocol and the list of the subsystems of the client, each with an ID and a kind. The version of this protocol SHALL be 2. The hub side SHALL attach each subsystem to the hub and SHALL answer with one `welcome` message.

#### Scenario: A page with two subsystems

- **WHEN** a client sends `hello` with version 2 and the subsystems `page` (output) and `page-controls` (input)
- **THEN** the two subsystems are attached to the hub, and the client gets one `welcome` message

#### Scenario: A message before the hello

- **WHEN** the first message of a client is `submit`
- **THEN** the hub side sends `refused` with the reason `malformed` and closes the connection

### Requirement: The welcome message holds the joined state

The `welcome` message SHALL hold the version of the protocol of this link, which is the version of the `hello`, the status of the hub, the sequence number of the last accepted input (0 when no input was accepted), and the full joined state. Each event that the hub sends after it made the `welcome` message SHALL follow on the link, and the client SHALL miss no event.

#### Scenario: A link starts after three inputs

- **WHEN** a hub accepted three inputs, and then a client starts a link
- **THEN** the `welcome` message has the sequence number 3 and the joined state after the third input, and the next `applied` message has the sequence number 4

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

### Requirement: The hub side sends each event one time for each link

The hub side SHALL send one `event` message for the `started` event and for the `stopping` event of the hub, and one `applied` message for each accepted input. A link SHALL get each event one time, also when the link carries more than one subsystem. After the `stopping` event, the hub side SHALL close the connection. The hub side SHALL close the connection only for the `stopping` event, and not for a different event.

#### Scenario: A link with two subsystems

- **WHEN** a link carries two subsystems, and the hub accepts one input
- **THEN** the client gets one `applied` message

#### Scenario: The hub stops

- **WHEN** the hub stops
- **THEN** the client gets one `event` message with `stopping`, and then the connection closes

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

### Requirement: The client sends inputs with a request number

A `submit` message SHALL hold a request number, the ID of the sending subsystem, and the input. The hub side SHALL give the input to the port of that subsystem and SHALL answer with one `result` message that holds the same request number and the result of the hub. For an ID that is not a subsystem of this link, the result SHALL be a rejection with the reason `not-permitted`. When the hub fails with an error, the `result` message SHALL hold the text of the error in place of a result.

#### Scenario: The hub fails with an error

- **WHEN** a model subsystem throws an error while it applies an input of a client
- **THEN** the client gets `result` with the request number and the text of the error, and the link stays open

#### Scenario: An accepted input

- **WHEN** a client sends `submit` with the request number 7 for its input subsystem `keyboard`
- **THEN** the record of the hub holds the input with the source `keyboard`, and the client gets `result` with the request number 7 and the sequence number of the input

#### Scenario: The applied message comes before the result

- **WHEN** a client sends an input that the hub accepts
- **THEN** the client gets the `applied` message of that input before the `result` message

#### Scenario: A subsystem of a different link

- **WHEN** a client sends `submit` with the ID of a subsystem that its `hello` did not name
- **THEN** the client gets `result` with a rejection that has the reason `not-permitted`

### Requirement: The end of a connection detaches the subsystems

When a connection closes, for each cause, the hub side SHALL close the port of each subsystem of that link. The IDs SHALL be free for a new link. The hub SHALL continue.

#### Scenario: A page closes

- **WHEN** a client with the subsystem `page` closes its connection, and then a new client sends `hello` with the subsystem `page`
- **THEN** the new client gets a `welcome` message

### Requirement: A side ignores a message type that it does not know

After the start of a link, a side that gets a message with a type that it does not know SHALL ignore the message and SHALL keep the link open. The types `apply` and `part` are reserved for a model subsystem in the process of the client.

#### Scenario: An unknown message from the hub side

- **WHEN** a client gets a message with the type `future-thing` after the `welcome` message
- **THEN** the client keeps the link open, and the next `applied` message changes its state as usual

### Requirement: A remote port has the behavior of a port

The remote port SHALL give, for each subsystem of the client, a port with the same operations as a port in the process of the hub: send an input, read the joined state, and register a listener. A read SHALL give the state of the last message that the client got, with no wait. A part that an `applied` message did not hold SHALL be the same object as before. When a listener gets an `applied` event, a read SHALL give the state after that input.

#### Scenario: A read after an applied message

- **WHEN** a remote port gets an `applied` message that holds the part `time`
- **THEN** a read gives the new part `time`, and the part `store` is the same object as before the message

#### Scenario: An input through a remote port

- **WHEN** a subsystem sends an input through the remote port of an input subsystem, and the hub accepts it
- **THEN** the send gives the same result that a port in the process of the hub gives

#### Scenario: An input through the remote port of an output subsystem

- **WHEN** a subsystem sends an input through the remote port of an output subsystem
- **THEN** the send gives a rejection with the reason `not-permitted`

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

### Requirement: The link runs on a WebSocket and in memory

The package SHALL give a channel for a WebSocket that has the interface of the web platform, and a pair of connected channels in memory. The code of the link SHALL use no API of Node.js and no type of a web browser.

#### Scenario: A hub and a remote port in one test

- **WHEN** a test connects the hub side and a remote port with the pair of channels in memory
- **THEN** the remote port gets the `welcome` message and each later event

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

### Requirement: A client connects again after a link ends

The package `@thrashplay/wishem-hub` SHALL give a client that opens a link with a list of subsystems and, after each end of a link, opens a new link until the client is closed. Each subsystem SHALL keep one ID for the life of the client. The client SHALL make new IDs only after the hub side refuses a `hello` with `id-in-use`. The client SHALL wait 500 milliseconds before the first new attempt, double the wait after each failed attempt up to 5 seconds, and wait 500 milliseconds again after a `welcome`. It SHALL send no input again after a link ends. The client SHALL give each attempt 10 seconds to open the socket and to receive the `welcome`. When the limit ends, the client SHALL close the socket and treat the attempt as failed.

#### Scenario: The hub side stops and starts

- **WHEN** a client has a link, the hub side stops, and a new hub side starts at the same address
- **THEN** the client opens a new link and gives the remote ports of the new link

#### Scenario: The same IDs after a new link

- **WHEN** a link ends and the client opens a new link
- **THEN** the `hello` of the new link holds the same subsystem IDs as the `hello` of the link before

#### Scenario: New IDs after id-in-use

- **WHEN** the hub side refuses a `hello` with `id-in-use`
- **THEN** the client makes new subsystem IDs for the next link, and keeps them for the links after it

#### Scenario: The waits

- **WHEN** the hub side is not reachable
- **THEN** the client tries again after 500 milliseconds, 1 second, 2 seconds, 4 seconds, and then each 5 seconds

#### Scenario: The handshake stalls

- **WHEN** a socket does not open, or opens and gets no `welcome`, for 10 seconds
- **THEN** the client closes the socket, reports the loss, and tries again after the normal wait

#### Scenario: One report for each loss

- **WHEN** the link ends and three attempts fail
- **THEN** the client reports the loss one time

#### Scenario: The client is closed

- **WHEN** the client is closed during a wait, while a socket opens, or before the `welcome`
- **THEN** the client closes each open socket, opens no new link, and gives no port and no report of a loss

### Requirement: A remote port closes the connection for a malformed message

A remote port SHALL close the connection and treat the link as ended when a message of the hub side is malformed. A `welcome` is malformed when its status is not `created` or `running`. A `result` is malformed when it has both keys `result` and `error` or neither, or when its `result` is not an object with a boolean `ok`. A number of `welcome`, of the input of `applied`, or `request` of `result` that is not an integer from 0 to 2^53 - 1 makes its message malformed.

#### Scenario: A result with two keys

- **WHEN** a remote port gets a `result` message with the key `result` `{ "ok": true, "seq": 4 }` and the key `error` `"It broke."`
- **THEN** the remote port closes the connection, the send of that request fails, and the code that opened the link learns that the link ended

#### Scenario: A welcome with a fractional sequence number

- **WHEN** a remote port gets a `welcome` message with the `seq` 3.5
- **THEN** the remote port closes the connection at once, and the code that opened the link gets a failure

#### Scenario: A welcome with a negative sequence number

- **WHEN** a remote port gets a `welcome` message with the `seq` -1
- **THEN** the remote port closes the connection, and the code that opened the link gets a failure

#### Scenario: A welcome with the status stopped

- **WHEN** a remote port gets a `welcome` message with the status `stopped`
- **THEN** the remote port closes the connection, and the code that opened the link gets a failure

#### Scenario: A result with a fractional request number

- **WHEN** a remote port gets a `result` message with the `request` 1.5
- **THEN** the remote port closes the connection and reports that the link ended

#### Scenario: A result with no ok

- **WHEN** a remote port gets a `result` message with the key `result` `{ "seq": 4 }`
- **THEN** the remote port closes the connection and reports that the link ended

#### Scenario: A whole number that a parser gives as a floating-point number

- **WHEN** a remote port gets a `welcome` message with the `seq` `3.0`
- **THEN** the link starts, and the next `applied` message has the sequence number 4

### Requirement: The hub side refuses a binary message

The hub side SHALL answer a binary WebSocket message from a client with a `refused` message with the reason `malformed` and a text that says that the message is binary. Then the hub side SHALL close the connection. This SHALL apply before and after `welcome`. After `welcome`, the hub side SHALL detach each subsystem of the link, and the hub SHALL continue.

#### Scenario: A binary message before the hello

- **WHEN** the first message of a client is a binary WebSocket message
- **THEN** the hub side sends `refused` with the reason `malformed`, attaches no subsystem, and closes the connection

#### Scenario: A binary message after the welcome

- **WHEN** a client got `welcome` for the subsystem `page`, and then sends a binary WebSocket message
- **THEN** the hub side sends `refused` with the reason `malformed` and closes the connection, and a new link can attach the ID `page` again

#### Scenario: A text message after a binary message

- **WHEN** a client sends a binary WebSocket message and then a `hello` text message on the same connection
- **THEN** the client gets only the `refused` message, and the hub side attaches no subsystem

### Requirement: A remote port gives the URL of bytes

Each remote port SHALL have `bytesUrl(hash)`, which gives the URL of the bytes of a content hash for the reader of that port. The URL SHALL come only from the address of the link and the hash: `ws` becomes `http`, `wss` becomes `https`, the query and the fragment go away, and the last segment of the path becomes `bytes/<hash>` with the hash in percent-encoding.

#### Scenario: The link of a construct

- **WHEN** a client opens `ws://127.0.0.1:4747/link` and calls `bytesUrl('sha256-ab')` on a port
- **THEN** the URL is `http://127.0.0.1:4747/bytes/sha256-ab`

#### Scenario: The link of a product construct through the workbench

- **WHEN** a client opens `ws://127.0.0.1:5173/constructs/pl%20ay/link?x=/a#b`
- **THEN** `bytesUrl('sha256-ab')` is `http://127.0.0.1:5173/constructs/pl%20ay/bytes/sha256-ab`

#### Scenario: A secure address with no path

- **WHEN** the address of the link is `WSS://example.com`
- **THEN** `bytesUrl('sha256-ab')` is `https://example.com/bytes/sha256-ab`

#### Scenario: A hash with other characters

- **WHEN** a client calls `bytesUrl('a/b c')` on a port of `ws://127.0.0.1:4747/link`
- **THEN** the URL is `http://127.0.0.1:4747/bytes/a%2Fb%20c`

### Requirement: The URL of bytes needs no open link

`bytesUrl` SHALL send no request and SHALL not check the hash. It SHALL give the same URL after the link ends. When the link has no WebSocket address, the call SHALL throw an error. A port in the process of the hub has no `bytesUrl`.

#### Scenario: A link with no address

- **WHEN** a client opens a link in memory or over an IPC channel with no address, and calls `bytesUrl`
- **THEN** the call throws an error, and the port still reads and sends

#### Scenario: A new link

- **WHEN** the link ends and `connectLink` opens a new link
- **THEN** the ports of the new link and of the old link give the same URL for a hash

### Requirement: The document of the protocol gives the path of the bytes

The document of the protocol SHALL give the rule that makes the URL of bytes from the address of the link, with one example for each scenario that has an address, the responses of the request, and the rule of the cache. The examples of the document SHALL be the values that the tests of the package use.

#### Scenario: A client in a different language

- **WHEN** a person writes a client with only the document
- **THEN** the client makes the same URL as the TypeScript remote port for each example of the document

### Requirement: The hub side refuses the input types that its server names

A program that serves a link SHALL be able to name input types that the link refuses. For a `submit` with such a type, the hub side SHALL answer with a rejection that has the reason `not-permitted` and a problem that names the type, and SHALL NOT give the input to the hub. The link SHALL stay open. The check SHALL use the type only, and not the ID of the subsystem.

#### Scenario: A refused type

- **WHEN** a server names `code/set-files`, and a client sends it for its input subsystem
- **THEN** the client gets `result` with the reason `not-permitted` and the problem `The link does not permit the input code/set-files.`, the record does not change, and a next input of a different type is accepted

#### Scenario: A subsystem in the process of the hub

- **WHEN** a server names `code/set-files`, and an input subsystem in the process of the hub sends it
- **THEN** the hub accepts it, and each client gets the `applied` message

#### Scenario: No named type

- **WHEN** a server names no type
- **THEN** a client can send each input as before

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
