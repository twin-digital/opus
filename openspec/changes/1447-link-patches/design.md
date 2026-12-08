# Design

## Context

- `serveLink` (`hub/src/link/serve-link.ts`) keeps `lastSent`, the last joined state that it sent on the link. For each `applied` event, `changedParts` puts each part whose object differs into `parts`. `openLink` (`hub/src/link/open-link.ts`) replaces each part of `parts` (`onApplied`).
- The parts are immutable. The store shares the objects that an input does not change (`withFields` in `core/src/store.ts`), so a compare by identity finds the changed values fast.
- `LINK_PROTOCOL_VERSION` is 1 (`hub/src/link/messages.ts`). `handleHello` refuses each other version with `The hub supports protocol version 1, not <n>.` and the list `[1]`.
- The Godot remote port is GDScript: `renderer-godot/godot/wishem/link_messages.gd` (`PROTOCOL := 1`) and `link_client.gd` (`_apply` copies the state dictionary and sets each part). `scripts/link-examples.ts` writes the examples of `hub/src/link/examples.ts` to `godot/tests/fixtures/link-examples.json` for the GDScript tests.
- `hub/LINK.md` is the document of the protocol. `hub/src/link/examples.test.ts` ties each JSON block of the document to `examples.ts`.
- Raw clients that send `hello` with the literal version 1: `docs/milestones/a1-construct/raw-link.mjs`, `workbench-app/tests/import-support.ts`, `workbench-app/src/test/start-bytes-guide.ts`, `command/src/test/bytes-guide.ts`, and tests of `hub`, `host-nodejs`, `construct-manager`, `three-renderers`, `product-build`, and `workbench-app` (find each with `grep -rn "protocol: 1\|\"protocol\": 1\|protocol version 1"` in `nodejs/wishem`).

### The measurement before the change

The sizes of the `applied` message of version 1 for the model of the full size, measured on `main` (commit `a4727105`, 2026-12-07):

| Message                                            | Version 1                                               |
| -------------------------------------------------- | ------------------------------------------------------- |
| `welcome`                                          | 51.6 KB                                                 |
| A tick that moves 9 movers (18 fields), step 50 ms | 54.7 KB (`store` 47.5 KB, `update` 7.0 KB, `time` 40 B) |
| The same, step 16 ms                               | 55.2 KB                                                 |
| A tick that changes 3 fields of one mover          | 52.2 KB                                                 |

## Goals / Non-Goals

**Goals:**

- A tick of the model of the full size sends less than 8,000 bytes, and less than 1,000 bytes for 3 fields.
- The state of each remote port has the JSON text of the state of the hub after each input, also after a rewind.
- No renderer and no model subsystem changes.
- One patch form for each part, so `store`, `update`, `tasks`, `code`, `agent`, and each later part get it with no code of their own.

**Non-Goals:**

- A hub side that serves version 1 and version 2. Reason: each client of the repository changes in this change, and the issue asks for a refusal.
- A smaller `welcome` message.
- A patch of a text (the tiles of a room are one text, and a change of one tile sends the text of that room).
- Fewer writes of the update subsystem (#676), and the draw between two ticks.

## Decisions

### D1: Version 2, and only version 2

`LINK_PROTOCOL_VERSION` is 2. `hello` and `welcome` keep their keys. The hub side refuses each other version with the reason `version`, the list `[2]`, and the text `The hub supports protocol version 2, not <n>.` (the text of today with the new number). The text names the two versions, as the issue asks. `connectLink` does not change: it reports the refusal one time (`onRefused`) and tries again with its normal waits.

Rejected: a hub side that also serves version 1. It keeps the old cost for an old client and doubles the tests.

### D2: The patch is a tree with four keys

```ts
export interface Patch {
  /**
   * Array only: the new length.
   */
  n?: number
  /**
   * Object only: the keys to remove.
   */
  d?: string[]
  /**
   * A patch for each child that is an object or an array.
   */
  p?: Record<string, Patch>
  /**
   * The new value of each key or index.
   */
  s?: Record<string, unknown>
}
```

A client applies `n`, then `d`, then `p`, then `s`. An index is a text of decimal digits (`0`, or no leading zero). A key of `s` that an object does not have is added at the end, in the order of `s`. A new key of decimal digits is the exception (D3). A longer array gets each new place from `s`.

Reasons: a tree holds the path to a component one time for all its fields. One recursive function applies it, in TypeScript and in GDScript. `n` makes a list that grows (the conversation of the wish list, a list of writes) a small message.

Rejected: a list of paths with values (the prototype): larger, and a client walks each path from the root. Rejected: a patch of the part `store` by components only: the part `update` is 7 KB of each tick and needs the same work. Rejected: JSON Patch (RFC 6902): its `move` and `test` are not needed, and its paths are texts that a client must parse.

### D3: The compare on the hub side

`diffValue(before, after)` gives `undefined` (equal), `'whole'`, or a `Patch`.

1. The same object, or two equal primitives: `undefined`. Two numbers that are not finite are equal, because JSON holds each as `null`.
2. Two arrays: `n` when the lengths differ. For each index that the two have: the result of the compare goes to `p` (a patch) or to `s` (`'whole'`). Each new index goes to `s`.
3. Two objects that are not arrays: the keys are the own keys whose value is not `undefined`, as JSON sees them. When the keys of `after` are not "the kept keys in their old order, then the added keys", the result is `'whole'`. The result is also `'whole'` when `after` adds a key of decimal digits, because a JavaScript object puts such a key first. A client may close the connection for a patch whose `s` adds such a key. Else the removed keys go to `d`, the kept keys go to `p` or `s` as for an array, and the added keys go to `s` in the order of `after`.
4. Each other pair: `'whole'`.
5. A patch with no key is `undefined`.

`serveLink` calls it for each part whose object differs from `lastSent`. `'whole'`, and a part that `lastSent` does not hold, go to `parts`. A patch goes to `patches`. `undefined` sends nothing for the part. Rule 3 keeps the order of the keys, so the JSON text of the two sides is equal (the requirement "The state of a remote port has the JSON text of the state of the hub").

The compare reads only own keys (`Object.keys`). It makes no JSON text of a part.

**The form of a part.** A part is JSON data: objects, arrays, texts, finite numbers, booleans, and `null`. The `welcome` message already sends it as JSON. A part with a function, a symbol, a `bigint`, or an object with `toJSON` was never correct on a link. The compare does not check for them.

### D4: The remote port applies a patch with no change of an old object

`applyPatch(value, patch)` gives a new frozen value, or throws `PatchError` for each case of the requirement "A remote port closes the connection for a patch that it cannot apply". It checks the full patch of a message before `openLink` changes its state: `onApplied` builds the next state in a local variable, and sets `state` only when each part and each patch applied. For an error it calls `end()`.

The malformed cases. `LINK.md` gives the same list, and the two remote ports check each case:

- an `applied` message with no object `parts` or no object `patches`, or with one ID in the two;
- a patch for a part that the client does not have;
- a patch that is not an object, an empty patch `{}`, or an unknown key;
- `n` on an object, or an `n` that is not an integer from 0 to 2^53 - 1;
- `d` on an array, `d` that is not a list of texts, or a repeated key in `d`;
- a key in two of `d`, `p`, and `s`;
- a key of `d` or `p` that the target does not have;
- a `p` child that is not an object or an array;
- an index that is not a text of decimal digits (a leading zero or a sign), or that is not below the length after `n`;
- a hole after a larger `n`.

- An object is built from its entries with `Object.fromEntries`, never with an assignment by key. Reason: an assignment to the key `__proto__` sets the prototype. An example of the document has the key `__proto__`.
- Each object and array on the way to a changed value is new. Each other value stays the same object. A value of `s` and a part of `parts` are frozen with `deepFreeze`.
- A renderer can compare by identity: an entity that did not change is the same object. With version 1, each object of a changed part was new at each message.

### D5: The messages

`applied` gets the key `patches`. `parts` and `patches` are objects in each `applied` message (`{}` when empty). `isApplied` of `messages.ts` checks the two keys. The type:

```ts
| { t: 'applied'; input: RecordedInput; parts: Record<string, unknown>; patches: Record<string, Patch> }
```

`hub/src/index.ts` exports the type `Patch`. `applyPatch`, `diffValue`, and `PatchError` are exports of the subpath `@thrashplay/wishem-hub/link/patch` (as `link/examples` today). No other package needs them.

### D6: The Godot remote port

- `link_messages.gd`: `PROTOCOL := 2`.
- `link_patch.gd` (new): `static func apply(value: Variant, patch: Variant) -> Dictionary`. It gives `{ "ok": true, "value": ... }` or `{ "ok": false }`. It copies each dictionary and array on the way to a change (`duplicate()` with no deep copy), and changes only the copies. It checks the same cases as D4. It converts `n` and each index with `Messages.as_int`, because the JSON parser of Godot gives each number as a float.
- `link_client.gd` `_apply`: it checks `parts` and `patches`, builds the next state, and sets `_link.state` only when each patch applied. Else `_end_link(true)`.
- `scripts/link-examples.ts` also writes the patch examples of D7 to `godot/tests/fixtures/`. `test_link_patch.gd` (new) applies each one.
- A dictionary of Godot keeps the order of its keys, so the order rule of D3 holds.

### D7: The document and the examples

`hub/src/link/examples.ts` gets `patchExamples`: a list of `{ name, before, patch, after }`, and `malformedPatches`: a list of `{ name, before, patch }`. They hold one example for each key, the scenarios of the delta spec, an empty array and an empty object, a key that looks like an index in an object (the patch changes or removes an existing key of decimal digits, and adds none), the key `__proto__`, a nested array in an array, and each malformed case. `examples.applied` gets `patches`, and a second example `appliedPatch` holds a patch. `LINK.md` gets the section "A patch" with the keys, the order, the rules of D3 that a client can rely on (the hub side can send a whole part at each time; it sends an object whole when the object adds a key of decimal digits; a client may close the connection for a patch whose `s` adds such a key), the list of the malformed cases of D4, and each example as a JSON block. The text "version 1" of the document becomes the text of version 2. `examples.test.ts` ties each block to `examples.ts`, as today.

### D8: The model of the full size is one package

The new private package `@thrashplay/wishem-bench` (`nodejs/wishem/bench`) holds the model of the full size and the script `Mover` (`src/full-size.ts`), as the spec `wishem/bench/full-size-model` says. It depends on `core`, `hub`, `clock`, `update`, and `scripts`. Its root entry uses no Node.js API. Its tests measure the link message. #1441 adds the bench of the tick time and the frame time to the same package and uses the same model.

Reason: the issue asks for the model in this change (acceptance tests 1 and 2), and #1441 asks for the same model. One model in one place gives numbers that a person can compare. No existing package depends on all of `core`, `hub`, `clock`, and `update` and is the right owner of a measurement.

`bench` is not in the release. `@thrashplay/wishem` does not depend on it, and `docs-check/src/wishem-dependencies.test.ts` has an exception for it.

The position of a mover is a function of the time (a triangle wave of `now` with a phase for each mover), so a mover turns at a side of the room and the script writes only `x` and `y`. Each room has the field `shown`, and only the largest room has `true`: #1441 draws the shown room and the 9 movers in it.

The IDs of the model come from a counter in the form of a UUID (for example `e_00000003-0000-4000-8000-000000000007`), because the size of a message depends on the length of the IDs.

## The plan set

- **Order.** #1447 is first. #1441 starts after #1447 is merged and uses the package `bench` of D8. #1446 does not depend on the two others.
- **One model.** Only `bench/src/full-size.ts` defines the model of the full size.

## Failure Modes

| Failure                                                                         | Behavior                                                                           | Recovery                                                                                                           |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| A client with version 1 (an old page in a browser cache, an old Godot build)    | `refused` with `version`, the connection closes, the hub attaches nothing          | The person loads the page again or uses the new build. `connectLink` reports the refusal one time and tries again. |
| A patch that the client cannot apply (a fault of the hub side or of the client) | The client keeps its state, closes the connection, and reports the end of the link | `connectLink` and the Godot client open a new link. `welcome` gives the full state.                                |
| The connection closes in the middle of a message                                | As today: the link ends                                                            | The client opens a new link.                                                                                       |
| Two links of one hub                                                            | Each link has its own `lastSent`, so each gets the patches from its own last state | None needed.                                                                                                       |

An `applied` message is not idempotent: a client applies each one time, in the order of the sequence numbers. The check of the sequence number (as today) finds a lost or repeated message, and the client opens a new link.

## Examples

An `applied` message of version 2 for a tick that moves one component (the IDs are short here):

```json
{
  "t": "applied",
  "input": { "seq": 12, "source": "clock", "type": "time/advance", "payload": { "ms": 50 } },
  "parts": {},
  "patches": {
    "time": { "s": { "now": 550, "ticks": 11 } },
    "store": {
      "p": {
        "entities": {
          "p": {
            "19": {
              "p": { "components": { "p": { "0": { "p": { "fields": { "s": { "fld_x": 38.5, "fld_y": 19.25 } } } } } } }
            }
          }
        }
      }
    }
  }
}
```

A client of version 1:

```json
{ "t": "hello", "protocol": 1, "subsystems": [{ "id": "page", "kind": "output" }] }
```

```json
{ "t": "refused", "reason": "version", "message": "The hub supports protocol version 2, not 1.", "supported": [2] }
```

## Package Impact

| Package                                                                                                                                                                                                                                             | Published or private | Bump  | Why                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ----- | --------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-hub`                                                                                                                                                                                                                            | private              | minor | **Breaking** for a client of the link: version 2, `patches` in `applied`, the subpath `link/patch`. |
| `@thrashplay/wishem-renderer-godot`                                                                                                                                                                                                                 | private              | minor | The remote port uses version 2.                                                                     |
| `@thrashplay/wishem-bench`                                                                                                                                                                                                                          | private (new)        | minor | The model of the full size and the size tests.                                                      |
| `@thrashplay/wishem`                                                                                                                                                                                                                                | private              | patch | The text of the README on the dependencies.                                                         |
| `@thrashplay/wishem-three-renderers`                                                                                                                                                                                                                | private              | patch | A test of the guide with a raw client.                                                              |
| `@thrashplay/wishem-workbench-app`, `@thrashplay/wishem-command`                                                                                                                                                                                    | private              | patch | Test helpers send version 2. Dependents of `hub`.                                                   |
| Each other package that depends on `hub`: `agent`, `clock`, `construct-manager`, `core`, `host-nodejs`, `docs-check`, `product-build`, `pixi-page`, `renderer-pixi`, `renderer-react`, `sample-product`, `update`, `workbench`, `workbench-archive` | private              | patch | Dependents: they get the new protocol.                                                              |

No published package changes.

## Tests and fixtures

- `hub/src/link/patch.test.ts`: each example of D7 through `applyPatch`; `diffValue` for each rule of D3; for each pair of 2,000 random JSON values (a seeded generator in the test, no new dependency): `applyPatch(before, diffValue(before, after))` has the JSON text of `after`, and `before` does not change. The seed is in the name of the test.
- `hub/src/link/serve-link.patch.test.ts`: the scenarios of the delta spec with a channel pair. "1,000 random inputs": a hub with two model subsystems. The first one replaces its part with the payload (a new object for each value). The second one changes its part with shared objects. A seeded generator makes the inputs: set, add at the end, add in the middle, remove, grow and shorten a list, change the kind, and `hub/rewind` for about 5 % of the inputs. After each input the test compares `JSON.stringify` of each part of the two sides.
- `bench/src/link-size.ts` measures the cases of the requirement "The link message of a tick of the full size is small" with `new TextEncoder().encode(text).length`, and gives the largest message of each case. `bench/src/link-size.test.ts` compares each number with its limit. The package script `link-size` (`scripts/link-size.ts`) prints one line for each case, and ends with exit code 1 when a number is not below its limit.
- The script `Mover` has the handler `ping` of a custom name, which writes no prop. The size cases use it for the tick after an `update/send`.
- `bench/src/link-state.test.ts`: 1,000 seeded inputs on the model of the full size with the real store and update subsystem (ticks, `store/set-field`, add and remove an entity, an enabled flag, `hub/rewind`), with the compare of the JSON text after each input. Its timeout is 60 seconds (expected: 15 seconds).
- Break checks: the implementer of Task 4 makes `serveLink` send each part whole for a moment, and shows that the size tests fail (the scenario "A whole part"). The implementer of Task 1 removes rule 3 of D3 for a moment, and shows that the test "A key in the middle" fails.
- The tests with real sockets and with Godot follow the margin rule: each wait has its own limit of at least 3 times the expected time, the limit is less than the test timeout, and no process is left on a pass or a failure. The implementer runs each new or changed test with real processes 5 times (3 plain, 2 with `under-load.mjs`) and reports the 5 result lines.
- Lint (`@thrashplay/wishem-lint-rules`): no wait is a fixed timer, and the sum of the wait limits of one test is below its timeout. A task that removes a suppressed fault runs `pnpm exec eslint --prune-suppressions .` in that package.

## The test guide

Each result is the result after the change. Port 4797 is an example: use a free port that the table of `docs/flow/ports.md` does not hold, and no port from 4771 to 4773. Run each build and test command with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`.

1. Terminal 1: `pnpm --filter @thrashplay/wishem-three-renderers construct --hub-port 4797`. Result: the line of the link address `ws://127.0.0.1:4797/link`.
2. Terminal 2: `node nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs --url ws://127.0.0.1:4797/link`. Result: `sent:` with `"protocol":2`, then `received:` with `"t":"welcome","protocol":2`, then one `received:` line each 500 ms with `"t":"applied"`, `"parts":{}`, and `"patches":{` with the keys `time` and `store`. No `applied` line holds the text `"definitions"`. Stop it with Ctrl+C.
3. Terminal 2: `node -e "const s=new WebSocket('ws://127.0.0.1:4797/link');s.onopen=()=>s.send(JSON.stringify({t:'hello',protocol:1,subsystems:[{id:'old',kind:'output'}]}));s.onmessage=(m)=>console.log(m.data);s.onclose=()=>console.log('closed')"`. Result: `{"t":"refused","reason":"version","message":"The hub supports protocol version 2, not 1.","supported":[2]}`, then `closed`.
4. Terminal 2: `pnpm --filter @thrashplay/wishem-three-renderers exec vitest run src/sample-construct.test.ts`. Result: the tests pass. They are the steps 2 and 3 as a program.
5. `pnpm exec turbo run build --filter @thrashplay/wishem-bench`, then `pnpm --filter @thrashplay/wishem-bench link-size`. The script reads the other packages from `dist`. Result: one line for each of the 6 cases with the largest message in bytes (for example `nine movers, 50 ms: largest 3104 bytes, limit 8000`), and exit code 0. `link-size.test.ts` is this step as a program.
6. Stop terminal 1. `pnpm exec turbo run test:ui --filter @thrashplay/wishem-three-renderers`. Result: the React page draws the color and the count of the sample construct (the tests pass).
7. `pnpm exec turbo run test:ui --filter @thrashplay/wishem-renderer-godot`. Result: the GDScript tests and the screenshot test pass: the Godot application draws the sample construct through version 2.

Steps 2 and 3 are also the two new tests of `three-renderers/src/sample-construct.test.ts` (a raw WebSocket client of version 2 gets patches for two ticks, and a client of version 1 gets the refusal).

## Open work in the same files

- #1426 (the unit test task of `renderer-godot` runs the Godot UI tests in Docker) and #1305 (the Godot build UI test fails when its build must also build the Godot image): Task 5 changes GDScript tests and does not correct them. The implementer reports a failure with their signature and does not correct it.
- The owner permits Godot in Docker for Task 5 only (#1478). Without Task 5 the Godot application gets `refused`.
- #1439 (play-test) adds a launcher that links a construct over IPC. It uses `serveLink` and `openLink` and no raw message, so it gets version 2 with no change.
- No open issue of the type `Bug` names `serve-link.ts`, `open-link.ts`, or `messages.ts`.

## Risks / Trade-offs

- The compare costs CPU on the hub side for each link. The probe measured 0.1 ms for each tick of the full size. A part that shares no object with its last value costs a full walk.
- A fault of the compare or of a client gives a wrong state with no error. Mitigation: the property tests on the two levels, the examples that TypeScript and GDScript both run, and the order rule.
- The 1,000 byte limit has a small margin for a tick whose list `writes` is new: the first tick, and a tick after a different input. When a measured number is above 1,000 bytes, the implementer stops and reports the number, and the lead agent asks the owner.
- A page in a browser cache with version 1 gets a refusal after an update of the workbench. The page logs the refusal. A reload corrects it.

## Migration Plan

One pull request changes each client of the repository. No data changes: a record and a model folder do not hold the protocol. An installed workbench and a product build hold the two sides of one version.
