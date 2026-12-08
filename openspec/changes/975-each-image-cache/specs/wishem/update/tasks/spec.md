## ADDED Requirements

### Requirement: The context of a task gives eachImage

The context of a task SHALL hold `eachImage(items, fn, options?)`. `items` SHALL be a list of image items or no value, which is the same as `[]`. `eachImage` SHALL work on the items one at a time, in order, and SHALL give a new list in the same order. For an item with the note `dropped`, it SHALL NOT call `fn` and SHALL put the item in the result as it is. For each other item, it SHALL get the bytes of `image` with `bytes.get`, call `fn` with them, and make the new item from the result of `fn`: `candidate` of the input, the notes of the input with the notes of the result over them, the note `dropped` with the text of `drop` when the result has `drop`, and the hash that `bytes.put(image, mediaType)` gives when the result has `image`. `mediaType` SHALL be `options.mediaType`, with the default `image/png`. `eachImage` SHALL reject with a `TypeError` for a result of `fn` that is not correct: `The function of eachImage gave a value that is not an object.`, `The image of a result of eachImage is not a Uint8Array.`, `The drop of a result of eachImage is not a text.` (not a string of at least one character), `A result of eachImage gives image or drop, not both.`, `The note "dropped" is reserved. Give drop to drop an image.`, and `The note "<name>" of a result of eachImage is not a string, a number, or a boolean.` (also for a number that is not finite). It SHALL reject with `The bytes of the image <hash> are not in the store.` when `bytes.get` gives no bytes, with the error of `fn` or of `bytes.put` when one of them fails, and with `The task was stopped.` before the next item when the signal of the task is aborted. A pure handler SHALL have no `eachImage`.

#### Scenario: A repair of two images

- **WHEN** a task calls `eachImage([{ image: H1, candidate: A1, notes: { round: 1 } }, { image: H2, notes: {} }], fn)`, and `fn` gives `{ image: png, notes: { snapped: 3 } }` for the bytes of `H1` and `{ notes: { snapped: 0 } }` for the bytes of `H2`
- **THEN** the result is `[{ image: <hash of png>, candidate: A1, notes: { round: 1, snapped: 3 } }, { image: H2, notes: { snapped: 0 } }]`, and `bytes.put` was called one time, with `png` and `image/png`

#### Scenario: A drop

- **WHEN** `fn` gives `{ drop: 'fill 25 % is below 60 %', notes: { fill: 25 } }` for the item `{ image: H1, notes: {} }`
- **THEN** the item of the result is `{ image: H1, notes: { fill: 25, dropped: 'fill 25 % is below 60 %' } }`, and `bytes.put` was not called

#### Scenario: A dropped item passes

- **WHEN** an item of the input has the note `dropped`
- **THEN** `fn` is not called for it, `bytes.get` is not called for its hash, and the result holds the same item at the same place

#### Scenario: A reserved note

- **WHEN** `fn` gives `{ notes: { dropped: 'x' } }`
- **THEN** `eachImage` rejects with the `TypeError` `The note "dropped" is reserved. Give drop to drop an image.`, and the task is `failed` with that text and writes nothing

#### Scenario: Bytes that are not in the store

- **WHEN** `bytes.get` gives no bytes for `H9`
- **THEN** `eachImage` rejects with `The bytes of the image H9 are not in the store.`

#### Scenario: A stop between two items

- **WHEN** the signal of the task is aborted while `fn` works on the first of two items
- **THEN** `eachImage` rejects with `The task was stopped.`, and `fn` is not called for the second item

### Requirement: eachImage keeps a cache of results

When the services of a run hold `images` (a cache and the digest of the script), `eachImage` SHALL look up each item that it does not pass in the cache. The key SHALL be the exact JSON text of the script name, the digest, the event type of the mark, the index of the call of `eachImage` in the run, the media type, the hash of the input image, and the pairs of a prop name and its value, sorted by name, of each prop of the mark whose field is not of the type `image-list` and not of the type `component`. A hit SHALL NOT call `bytes.get` and SHALL NOT call `fn`. A hit with a new image SHALL call `bytes.put` with the cached bytes, and a hit with no new image SHALL call nothing. A miss SHALL call `fn` and SHALL store the result after the item is done. A call that rejects SHALL store nothing for the item that failed. With no `images` service, `eachImage` SHALL call `fn` for each item and keep nothing. `createImageCache` SHALL keep at most 4096 values and 64 MiB of bytes by default, SHALL make a value the most recent at each hit, SHALL remove the least recent values when a limit is passed, and SHALL NOT keep a value whose bytes are larger than the byte limit.

#### Scenario: A second run with more images

- **WHEN** a run of `Snap` called `fn` for `H1` and `H2`, and a later run of `Snap` with the same props, except a list `[H1, H2, H3, H4]` and a different `target`, calls `eachImage`
- **THEN** `fn` and `bytes.get` are called only for `H3` and `H4`, and the result for `H1` and `H2` is the same as in the first run

#### Scenario: A change of an option field

- **WHEN** `palette` of the mark differs from the run that filled the cache
- **THEN** each item misses, and `fn` is called for each item

#### Scenario: Two calls in one run

- **WHEN** one run calls `eachImage` two times on the same list with two different functions
- **THEN** the second call does not get the results of the first call

#### Scenario: A hit that puts the cached bytes

- **WHEN** an item hits a value with a new image
- **THEN** `bytes.put` is called with the cached bytes and the media type, and the item gets the hash that the put gives

#### Scenario: No digest

- **WHEN** the services of a run hold no `images`
- **THEN** `fn` is called for each item that is not dropped, in each run

#### Scenario: The limits

- **WHEN** a cache with the limit of 2 values gets the values `K1`, `K2`, a hit of `K1`, and then `K3`
- **THEN** the cache holds `K1` and `K3`, and not `K2`

### Requirement: A replay never uses the cache of eachImage

A rewind and a replay SHALL run no task, so they SHALL NOT call `fn` and SHALL NOT read or fill a cache of `eachImage`. They SHALL apply the recorded task results.

#### Scenario: A rewind and a replay of a chain

- **WHEN** a task of `Snap` that called `eachImage` ended, and a person rewinds the construct to before its mark and replays it to the input after its result
- **THEN** no task starts, `fn` is not called, and the fields of the target are the fields after the recorded result

### Requirement: The line of a run gives the counts of eachImage

`runTask` SHALL count, over all calls of `eachImage` of a run, the calls of `fn` (`run`) and the hits (`cached`). A successful outcome of a run that called `eachImage` SHALL hold `images: { run, cached }`. For such a run, the task runner SHALL print `the task <event> of <component> ended (eachImage: <run> run, <cached> from the cache)` in place of `the task <event> of <component> ended`. A run that did not call `eachImage`, and a run that failed, SHALL print the line with no counts. The counts SHALL NOT be in the record or in the part `tasks`.

#### Scenario: A run with hits

- **WHEN** a task of `Snap` calls `eachImage` on 4 items, 2 of them hit, and its result applies
- **THEN** the runner prints `the task changed of <Snap> ended (eachImage: 2 run, 2 from the cache)`, and the payload of `tasks/result` has no key `images`

#### Scenario: A run with no eachImage

- **WHEN** a task that does not call `eachImage` ends
- **THEN** the runner prints `the task <event> of <component> ended`
