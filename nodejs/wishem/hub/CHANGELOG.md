# @thrashplay/wishem-hub

## 0.5.0

### Minor Changes

- 975c5b6: Add an optional mark to `hub/rewind`: `step: 'undo'` with a `redo` target, or `step: 'redo'`. `hubInputs.rewind(seq, mark?)` and the type `RewindMark` give it.

## 0.4.0

### Minor Changes

- 0691377: `ServeLinkOptions.end` ends a link with `stopping` and does not stop the hub.

## 0.3.0

### Minor Changes

- 6576e6c: Add the option `refusedInputs` of `serveLink`. A client of the link gets the rejection `not-permitted` for an input with a named type.
- b6f51f9: The subpath `link/patch` holds the patch of a part (`Patch`, `diffValue`, `applyPatch`, and `PatchError`), and `link/examples` holds the patch examples.
- b6f51f9: The joined state of a remote port is frozen at each depth, and each object that an `applied` message does not change stays the same object.
- b6f51f9: The link protocol has version 2, in which an `applied` message holds the changes of the parts as whole parts or as patches. The hub side and a remote port support no other version.

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 95a7702: The link refuses `tasks/result`, `tasks/progress`, and `tasks/interrupt` from each client. The names module of the hub uses literal patterns.
- b77d1d2: Give the type-check tests a limit of 30 s so that a slow CI runner does not time them out.

## 0.2.0

### Minor Changes

- 277a081: A remote port has `bytesUrl(hash)`, which gives the URL of the bytes of a content hash. `openLink` takes the option `url`, and `connectLink` gives the address of its link to the ports.

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).

## 0.1.0

### Minor Changes

- 5ea9a44: `connectLink` now uses the same subsystem IDs for each link, and makes new IDs only after a refusal with `id-in-use`.
- d823333: The option `rewindSources` of `createHub` limits which subsystems can send `hub/rewind`.
- ced6862: `connectLink` is a client of the link that opens a new link after each end.
- 52d739c: New package: the hub of a construct. `createHub` connects model subsystems and I/O subsystems in one process.
- b7d80d7: Add the link: `serveLink` and `openLink` carry the ports of the subsystems of one process to a hub in a different process, with a versioned protocol of JSON messages.
- 86b2e37: The hub keeps checkpoints and limits the length of the record with the options `checkpointInterval` and `recordLimit`. `Hub.recordStart()` gives the start of the record.
- 86b2e37: Add the option `record` of `createHub`, which applies a record in a new hub. A `ReplayError` names the input that does not apply.
- 86b2e37: The hub reserves the subsystem ID `hub` and the input types `hub/<name>`. A subsystem that uses one of them is refused.
- 86b2e37: Add the input `hub/rewind`, which returns a construct to its state after an earlier input. The rewind is one more input of the record, and its hub event is `applied`.
- 86b2e37: Add `Hub.seq`, the sequence number of the last accepted input.

### Patch Changes

- d107430: `LINK.md` gives the full protocol of the link: a malformed message closes the connection, and each gap that a second client found is closed.
- ea8b458: `webSocketChannel` rejects at once for a socket that is closing or closed.
- ea8b458: The link client ends the link for a `result` message with a `result` that is not a valid submit result: `ok: true` needs a `seq` that is an integer from 0 to 2^53 - 1, and `ok: false` needs a known `reason` and a list `problems`. `LINK.md` lists these rules as malformed messages. A new rejection reason needs a new protocol version.
- ea8b458: `webSocketChannel` closes the socket one time when the socket sends an `error` event after the open.
- ea8b458: A channel gives all waiting messages to a new listener, also when the listener throws for one of them. The first error goes to the caller of `onMessage`.
- 7a9e129: `createHub` refuses a record from outside the process when an input of the record does not have the form of an input.
- 7a9e129: A `ReplayError` keeps the error of the model subsystem as its `cause`.
- b36bb42: The hub side of the link answers a binary message with `refused` and the reason `malformed`, and closes the connection.
- 68b689d: The reference client and the GDScript client close the link for malformed messages. `LINK.md` states the rules.
- 3adc5a1: The hub uses no type of Node.js, so a package with no Node.js types can import it.
- 64efce8: The hub side refuses a `hello` or a `submit` as malformed when `protocol` or `request` is not an integer from 0 to 2^53 - 1. The client side does not accept a `refused` message when a number of `supported` is not such an integer: it closes the link with the error "The hub side sent no welcome message."
- a6b3ba2: The tests of the link are stronger. The behavior does not change.
- 96c1755: Add a test for the accepted bounds of a supported version in a `refused` message.
- b19239f: Test every rejection reason and the type of `ok` in a hub `result` message.
- 24b02f3: The tests of the hub for the record limit, checkpoints, rewind, replay, and link are stronger. The package has no change of behavior.
- cbbd4e9: The tests of `connectLink` are stronger. The package has no change of behavior.
- 24fbcff: The tests of the option `rewindSources` are stronger. The package has no change of behavior.
- 3197928: The tests of the message reader of the link are stronger. The package has no change of behavior.
- b655a01: Strengthen the tests of the hub after a break-test with two passes. The package has no change of behavior.
