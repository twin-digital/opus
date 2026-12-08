# The link protocol

This document defines the protocol of a link. A link connects a hub to the subsystems of a process that has no hub. The process can use any language. A client needs only this document, a WebSocket, and a JSON parser.

The current protocol version is 2.

## Terms

- **Hub side**: the program that holds the hub. It accepts the connection.
- **Client**: the program that holds the subsystems. It opens the connection.
- **Input subsystem**: a client subsystem that sends inputs.
- **Output subsystem**: a client subsystem that reads the joined state and listens to events. It sends no inputs.
- **Joined state**: a JSON object with one part for each model subsystem of the hub. The key of a part is the ID of its model subsystem.
- **Part**: the value of one key of the joined state. A part can be any JSON value.
- **Input**: a JSON object `{ "type": text, "payload": any JSON value }`. The key `payload` is optional.
- **Record**: the list of the inputs that the hub accepted. Each recorded input has a sequence number. The first number is 1.

## The connection

A link uses one connection. The connection carries text messages in order in each direction. The connection is a WebSocket.

Each message is one JSON object. The key `t` holds the type of the message. The value of `t` is text.

### The address

The program that holds the hub gives the address of the link. The package `host-nodejs` serves the link at `ws://127.0.0.1:<port>/link`.

A request with no `Origin` header is accepted. A client that is not a web browser, for example a game engine, usually sends no `Origin` header. A request that has an `Origin` header with a host other than `127.0.0.1`, `localhost`, or `[::1]` gets the HTTP status 403 before the WebSocket opens. The hub side sends no `refused` message in this case. A client that is not a web browser can send no `Origin` header, or an `Origin` header with one of these hosts.

### The bytes

A hub side that serves bytes serves them over HTTP at the same address as the link, with the path `bytes/<hash>` in place of the last segment of the path of the link. `<hash>` is a content hash, in percent-encoding (`encodeURIComponent`).

To make the URL of the bytes of a hash from the address of the link:

1. The address must start with `ws://` or `wss://`, in any case. Otherwise the client has no URL of bytes.
2. `ws` becomes `http`, and `wss` becomes `https`. The scheme is in lowercase.
3. Keep the host and the port. Remove the query and the fragment.
4. Remove the last segment of the path. A path with no `/` gives `/`.
5. Add `bytes/` and the hash in percent-encoding.

| Address of the link                       | URL of the bytes of `sha256-ab`                 |
| ----------------------------------------- | ----------------------------------------------- |
| `ws://127.0.0.1:4749/link`                | `http://127.0.0.1:4749/bytes/sha256-ab`         |
| `WSS://example.com`                       | `https://example.com/bytes/sha256-ab`           |
| `ws://h:1/constructs/pl%20ay/link?x=/a#b` | `http://h:1/constructs/pl%20ay/bytes/sha256-ab` |
| `http://h/link`                           | no URL                                          |

The hash `a/b c` gives the segment `a%2Fb%20c`. The derivation sends no request, and it does not check the hash.

A request for the URL uses `GET` or `HEAD`. The hub side checks the `Origin` header with the rule of the link. Each response has `Vary: Origin`.

| Status | Body                                       | More headers                                  |
| ------ | ------------------------------------------ | --------------------------------------------- |
| 200    | the bytes                                  | the headers of the list below                 |
| 403    | `{"error":"This origin is not allowed"}`   | `Cache-Control: no-store`                     |
| 404    | `{"error":"No bytes for this hash"}`       | `Cache-Control: no-store`                     |
| 405    | `{"error":"Use GET or HEAD"}`              | `Cache-Control: no-store`, `Allow: GET, HEAD` |
| 503    | `{"error":"The bytes cannot be read now"}` | `Cache-Control: no-store`                     |

A response with an error has `Content-Type: application/json`. A `HEAD` response has no body.

A 200 response has these headers:

- `Content-Type` of the bytes, and `Content-Length`
- `Cache-Control: public, max-age=31536000, immutable`: the bytes of a hash never change, so a client keeps them with no limit
- `X-Content-Type-Options: nosniff`
- `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox`
- `Access-Control-Allow-Origin: *`

### The kind of message

Send each message as a WebSocket text message. The hub side answers a binary message with `refused` with the reason `malformed`, and closes the connection. Example: in Godot, use `send_text`. Do not use `send` or `put_packet`.

### The size of a message

The protocol has no maximum size for a message. The message `welcome` holds the full joined state, so it can be large. Make the receive buffer of the WebSocket library large enough for the joined state. Example: `WebSocketPeer.inbound_buffer_size` of Godot has a default of 64 KiB.

### The numbers

Each number of the protocol is an integer from 0 to 2^53 - 1. This applies to `protocol`, `seq`, `request`, each version of `supported`, the target of `hub/rewind`, and the length `n` of a patch. A JSON parser that gives each number as a floating-point number (for example the parser of GDScript) can give `3.0` for `3`. Convert each such number to an integer before you compare it or send it.

A message of the hub side is malformed when `protocol` or `seq` of `welcome`, `seq` of the input of `applied`, `request` of `result`, `seq` of an accepted `result`, or `n` of a patch is not an integer from 0 to 2^53 - 1.

### No keepalive

The hub side sends no WebSocket ping. The hub side has no time limit for `hello`. A client that must find a lost connection uses the ping of its WebSocket library.

## The messages

### Messages from the client to the hub side

#### `hello`

The client sends `hello` as the first message. It sends no other message before `welcome` arrives.

| Key          | JSON type | Meaning                                                     |
| ------------ | --------- | ----------------------------------------------------------- |
| `t`          | text      | `"hello"`                                                   |
| `protocol`   | number    | The protocol version of the client. Use 2.                  |
| `subsystems` | list      | The subsystems of the client. The list has 1 or more items. |

The ID of a subsystem has the form `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`. A hyphen is never first, never last, and never next to another hyphen. The form has no maximum length.

Each item of `subsystems` is an object with two keys:

| Key    | JSON type | Meaning                                                                                                                                       |
| ------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`   | text      | The ID of the subsystem. It starts with a lowercase letter. It has lowercase letters, digits, and single hyphens. No other subsystem uses it. |
| `kind` | text      | `"input"` or `"output"`.                                                                                                                      |

```json
{
  "t": "hello",
  "protocol": 2,
  "subsystems": [
    { "id": "page", "kind": "output" },
    { "id": "page-controls", "kind": "input" }
  ]
}
```

#### `submit`

The client sends `submit` to give an input to the hub. Only the ID of an input subsystem of this link is allowed.

| Key         | JSON type | Meaning                                                                    |
| ----------- | --------- | -------------------------------------------------------------------------- |
| `t`         | text      | `"submit"`                                                                 |
| `request`   | number    | The number of the request. The first number is 1. Add 1 for each `submit`. |
| `subsystem` | text      | The ID of the input subsystem that sends the input.                        |
| `input`     | object    | The input: `type` (text) and `payload` (any JSON value, optional).         |

```json
{
  "t": "submit",
  "request": 1,
  "subsystem": "page-controls",
  "input": { "type": "counter/add", "payload": { "by": 2 } }
}
```

### Messages from the hub side to the client

#### `welcome`

The hub side sends `welcome` as the first message after it accepts `hello`.

| Key        | JSON type | Meaning                                                                      |
| ---------- | --------- | ---------------------------------------------------------------------------- |
| `t`        | text      | `"welcome"`                                                                  |
| `protocol` | number    | The protocol version of this link. It is equal to `protocol` of the `hello`. |
| `status`   | text      | The status of the hub: `"created"` or `"running"`.                           |
| `seq`      | number    | The sequence number of the last accepted input. The value is 0 for no input. |
| `state`    | object    | The full joined state.                                                       |

The status `created` means that the hub did not start. The client then gets the `started` event later. A stopped hub sends `refused` with the reason `stopped`, and not `welcome`.

The client keeps `seq` and `state` of `welcome`. The number `seq` is the sequence number of the first state of the client. The first `applied` message has the number `seq` plus 1. A client that tells its program about the state gives `seq` to its program.

A `welcome` message is malformed when `status` is not `created` or `running`, `state` is not an object, or `seq` is not an integer from 0 to 2^53 - 1. Close the connection, wait, and open a new link. See "A client that connects again".

```json
{ "t": "welcome", "protocol": 2, "status": "running", "seq": 3, "state": { "counter": { "count": 6 } } }
```

#### `refused`

The hub side sends `refused` when it cannot serve the `hello`. It also sends `refused` when a message of the client is malformed. It then closes the connection. Before `welcome`, the hub side attaches none of the subsystems. After `welcome`, the hub side detaches each subsystem of the link.

| Key         | JSON type | Meaning                                                                                               |
| ----------- | --------- | ----------------------------------------------------------------------------------------------------- |
| `t`         | text      | `"refused"`                                                                                           |
| `reason`    | text      | The reason. See the table below.                                                                      |
| `message`   | text      | A text for a person. It says what is not correct.                                                     |
| `supported` | list      | The supported protocol versions. Only for `"version"`. Each version is an integer from 0 to 2^53 - 1. |

| Reason        | When it occurs                                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `malformed`   | The first message is not `hello`. A message is not JSON. The list of subsystems is empty or not correct. A second `hello` arrives. A message is binary. A number is not an integer from 0 to 2^53 - 1. |
| `version`     | The version of the client is not supported. Use a version of the list `supported`.                                                                                                                     |
| `id-in-use`   | A subsystem ID is in use by an other link or by the hub. The ID `hub` is always in use.                                                                                                                |
| `unsupported` | A subsystem has the kind `"model"`. Version 2 does not support it.                                                                                                                                     |
| `stopped`     | The hub is stopped.                                                                                                                                                                                    |

```json
{
  "t": "refused",
  "reason": "version",
  "message": "The hub supports protocol version 2, not 1.",
  "supported": [2]
}
```

A client that gets `refused` counts it as a failed attempt. The attempt gets the wait of "A client that connects again". The reasons `version`, `unsupported`, and `malformed` show a defect in the client, and a new attempt gets the same answer. The reasons `id-in-use` and `stopped` can end later.

#### `event`

The hub side sends `event` for a change of the hub that has no input.

| Key     | JSON type | Meaning                      |
| ------- | --------- | ---------------------------- |
| `t`     | text      | `"event"`                    |
| `event` | text      | `"started"` or `"stopping"`. |

An `event` message with a value of `event` that is not `started` or `stopping` is malformed.

The event `started` means that the hub now accepts inputs. The event `stopping` means that the hub stops. The hub side closes the connection after it sends `stopping`.

```json
{ "t": "event", "event": "started" }
```

```json
{ "t": "event", "event": "stopping" }
```

#### `applied`

The hub side sends `applied` for each input that the hub accepts. It sends this message to all clients, also for the inputs of other clients.

| Key       | JSON type | Meaning                                                                                  |
| --------- | --------- | ---------------------------------------------------------------------------------------- |
| `t`       | text      | `"applied"`                                                                              |
| `input`   | object    | The recorded input. See the keys below.                                                  |
| `parts`   | object    | The new value of each part that the message holds whole. A key is the ID of a part.      |
| `patches` | object    | The patch of each part that the message changes with a patch. A key is the ID of a part. |

Each `applied` message has the two objects. An object with no part is `{}`. One ID is never in the two. The ID of a part is the ID of its model subsystem.

The keys of `input`:

| Key       | JSON type | Meaning                                                       |
| --------- | --------- | ------------------------------------------------------------- |
| `seq`     | number    | The sequence number of the input.                             |
| `source`  | text      | The ID of the subsystem that sent the input.                  |
| `type`    | text      | The type of the input.                                        |
| `payload` | any       | The payload of the input. The value is `null` for no payload. |

An `applied` message is malformed when one of these is true:

- `input`, `parts`, or `patches` is not an object.
- `seq` is not an integer from 0 to 2^53 - 1.
- One ID is in `parts` and in `patches`.
- `patches` has a patch for a part that the client does not have.
- A patch is malformed. See "A patch".

Do not change the joined state for a malformed message. Close the connection and open a new link.

To update the joined state, replace each part that `parts` holds, and apply each patch of `patches` to its part. See "A patch". Keep each other part. The message holds nothing for a part that did not change.

A message with a whole part:

```json
{
  "t": "applied",
  "input": { "seq": 4, "source": "page-controls", "type": "counter/add", "payload": { "by": 2 } },
  "parts": { "counter": { "count": 8 } },
  "patches": {}
}
```

A message with a patch:

```json
{
  "t": "applied",
  "input": { "seq": 4, "source": "page-controls", "type": "counter/add", "payload": { "by": 2 } },
  "parts": {},
  "patches": { "counter": { "s": { "count": 8 } } }
}
```

#### `result`

The hub side sends `result` as the answer to one `submit`. The message has the key `result` or the key `error`, and not both.

| Key       | JSON type | Meaning                                                  |
| --------- | --------- | -------------------------------------------------------- |
| `t`       | text      | `"result"`                                               |
| `request` | number    | The number of the request of the `submit`.               |
| `result`  | object    | The result of the hub. See below.                        |
| `error`   | text      | The text of an error. The hub failed to apply the input. |

A `result` message is malformed when one of these is true:

- `request` is not an integer from 0 to 2^53 - 1.
- It has both keys `result` and `error`, or neither of them. A key with the value `null` is present.
- `result` is present and is not an object with a boolean `ok`.
- `result` has `ok: true`, and `seq` is not an integer from 0 to 2^53 - 1.
- `result` has `ok: false`, and `reason` is not one of the reasons in the table below.
- `result` has `ok: false`, and `problems` is not a list.
- `error` is present and is not text.

The hub side sends one of the two keys. A `result` message whose `request` matches no `submit` is not malformed. Ignore it and keep the link open.

The key `result` has one of two forms:

- `{ "ok": true, "seq": number }`. The hub accepted the input. `seq` is its sequence number.
- `{ "ok": false, "reason": text, "problems": list }`. The hub rejected the input. The input changed nothing.

The reasons of a rejection:

| Reason          | Meaning                                                    |
| --------------- | ---------------------------------------------------------- |
| `not-permitted` | The subsystem is not an input subsystem of this link.      |
| `not-running`   | The hub is not running.                                    |
| `unknown-type`  | No model subsystem applies this input type.                |
| `invalid`       | A model subsystem refused the input. `problems` tells why. |

A client that gets a malformed `result` closes the connection and opens a new link, as for each other malformed message. A new reason needs a new protocol version, because a client of an older version ends the link for a reason that it does not know.

Each item of `problems` is an object with a `message` (text) and an optional `path` (list of texts and numbers).

```json
{ "t": "result", "request": 1, "result": { "ok": true, "seq": 4 } }
```

```json
{
  "t": "result",
  "request": 2,
  "result": {
    "ok": false,
    "reason": "invalid",
    "problems": [{ "message": "The number is negative.", "path": ["payload", "by"] }]
  }
}
```

```json
{ "t": "result", "request": 3, "error": "The model subsystem failed." }
```

## A patch

A patch holds the changes of one part. The key `patches` of an `applied` message is an object. A key of it is the ID of a part, and the value is the patch of that part. A patch is a JSON object with one or more of these keys, and no other key. It applies to an object or to an array.

| Key | JSON type | Applies to      | Meaning                                                                               |
| --- | --------- | --------------- | ------------------------------------------------------------------------------------- |
| `n` | number    | an array        | The new length.                                                                       |
| `d` | list      | an object       | The keys to remove. Each item is a text.                                              |
| `p` | object    | object or array | A patch for each child that changes with a patch. The child is an object or an array. |
| `s` | object    | object or array | The new value of each key or index that the patch sets.                               |

Apply `n`, then `d`, then `p`, then `s`.

- An index is a text of decimal digits with no leading zero. It is less than the length of the array after `n`.
- Add a key of `s` that the object does not have after the other keys, in the order of `s`.
- Each new place of a longer array gets its value from `s`.
- A JSON parser that gives each number as a floating-point number can give `3.0` for the `n` 3. Convert `n` to an integer.

A client can rely on these rules of the hub side:

- The hub side can send a whole part in `parts` at each time.
- The hub side sends an object whole when the object adds a key of decimal digits. A client may close the connection for a patch whose `s` adds such a key.

A patch changes only the values that it names. A client can keep each other object and array as it is.

### A malformed patch

Each of these cases is malformed. Do not change the joined state for the message. Close the connection and open a new link.

- An `applied` message with no object `parts` or no object `patches`, or with one ID in the two.
- A patch for a part that the client does not have.
- A patch that is not an object, an empty patch `{}`, or an unknown key.
- A target that is not an object or an array.
- `n` on an object, or an `n` that is not an integer from 0 to 2^53 - 1.
- `d` on an array, a `d` that is not a list of texts, or a repeated key in `d`.
- A `p` or an `s` that is not an object.
- A key in two of `d`, `p`, and `s`.
- A key of `d` or `p` that the target does not have.
- A child of `p` that is not an object or an array.
- An index that is not a text of decimal digits (a leading zero or a sign), or that is not below the length after `n`.
- A hole after a larger `n`.

### The examples of a patch

Each example gives the value before, the patch, and the value after.

```json
{
  "name": "A field of a component",
  "before": {
    "entities": [
      {
        "id": "e1",
        "fields": {
          "x": 1,
          "y": 2
        }
      }
    ]
  },
  "patch": {
    "p": {
      "entities": {
        "p": {
          "0": {
            "p": {
              "fields": {
                "s": {
                  "x": 5
                }
              }
            }
          }
        }
      }
    }
  },
  "after": {
    "entities": [
      {
        "id": "e1",
        "fields": {
          "x": 5,
          "y": 2
        }
      }
    ]
  }
}
```

```json
{
  "name": "A key is removed and a key is added",
  "before": {
    "a": 1,
    "b": 2
  },
  "patch": {
    "d": ["a"],
    "s": {
      "c": 3
    }
  },
  "after": {
    "b": 2,
    "c": 3
  }
}
```

```json
{
  "name": "A list grows",
  "before": {
    "log": ["a", "b"]
  },
  "patch": {
    "p": {
      "log": {
        "n": 3,
        "s": {
          "2": "c"
        }
      }
    }
  },
  "after": {
    "log": ["a", "b", "c"]
  }
}
```

```json
{
  "name": "A list gets shorter",
  "before": {
    "log": ["a", "b", "c"]
  },
  "patch": {
    "p": {
      "log": {
        "n": 1
      }
    }
  },
  "after": {
    "log": ["a"]
  }
}
```

```json
{
  "name": "Two new keys",
  "before": {
    "a": 1
  },
  "patch": {
    "s": {
      "c": 3,
      "b": 2
    }
  },
  "after": {
    "a": 1,
    "c": 3,
    "b": 2
  }
}
```

```json
{
  "name": "A value of an existing key",
  "before": {
    "a": 1,
    "b": 2
  },
  "patch": {
    "s": {
      "a": 9
    }
  },
  "after": {
    "a": 9,
    "b": 2
  }
}
```

```json
{
  "name": "A list in a list",
  "before": {
    "grid": [
      [1, 2],
      [3, 4]
    ]
  },
  "patch": {
    "p": {
      "grid": {
        "p": {
          "1": {
            "s": {
              "0": 7
            }
          }
        }
      }
    }
  },
  "after": {
    "grid": [
      [1, 2],
      [7, 4]
    ]
  }
}
```

```json
{
  "name": "A list and an object become empty",
  "before": {
    "list": [1],
    "map": {
      "a": 1
    }
  },
  "patch": {
    "p": {
      "list": {
        "n": 0
      },
      "map": {
        "d": ["a"]
      }
    }
  },
  "after": {
    "list": [],
    "map": {}
  }
}
```

```json
{
  "name": "An empty list and an empty object get a value",
  "before": {
    "list": [],
    "map": {}
  },
  "patch": {
    "p": {
      "list": {
        "n": 1,
        "s": {
          "0": []
        }
      },
      "map": {
        "s": {
          "a": {}
        }
      }
    }
  },
  "after": {
    "list": [[]],
    "map": {
      "a": {}
    }
  }
}
```

```json
{
  "name": "A key of an object that looks like an index",
  "before": {
    "1": "a",
    "2": "b",
    "name": "c"
  },
  "patch": {
    "d": ["2"],
    "s": {
      "1": "d"
    }
  },
  "after": {
    "1": "d",
    "name": "c"
  }
}
```

```json
{
  "name": "The key __proto__",
  "before": {
    "a": 1
  },
  "patch": {
    "s": {
      "__proto__": {
        "x": 1
      }
    }
  },
  "after": {
    "a": 1,
    "__proto__": {
      "x": 1
    }
  }
}
```

### The examples of a malformed patch

Each patch is malformed for its value before.

```json
{
  "name": "A patch that is not an object",
  "before": {
    "a": 1
  },
  "patch": 1
}
```

```json
{
  "name": "An empty patch",
  "before": {
    "a": 1
  },
  "patch": {}
}
```

```json
{
  "name": "An unknown key of a patch",
  "before": {
    "a": 1
  },
  "patch": {
    "x": 1
  }
}
```

```json
{
  "name": "A target that is not an object or an array",
  "before": 1,
  "patch": {
    "s": {
      "a": 2
    }
  }
}
```

```json
{
  "name": "A length for an object",
  "before": {
    "a": 1
  },
  "patch": {
    "n": 0
  }
}
```

```json
{
  "name": "A length that is negative",
  "before": [1],
  "patch": {
    "n": -1
  }
}
```

```json
{
  "name": "A length that is not an integer",
  "before": [1],
  "patch": {
    "n": 0.5
  }
}
```

```json
{
  "name": "A length above 2^53 - 1",
  "before": [1],
  "patch": {
    "n": 9007199254740992
  }
}
```

```json
{
  "name": "A removed key of an array",
  "before": [1],
  "patch": {
    "d": ["0"]
  }
}
```

```json
{
  "name": "A list of removed keys that is not a list",
  "before": {
    "a": 1
  },
  "patch": {
    "d": "a"
  }
}
```

```json
{
  "name": "A removed key that is not a text",
  "before": {
    "1": 1
  },
  "patch": {
    "d": [1]
  }
}
```

```json
{
  "name": "A repeated removed key",
  "before": {
    "a": 1
  },
  "patch": {
    "d": ["a", "a"]
  }
}
```

```json
{
  "name": "A key p that is not an object",
  "before": [[1]],
  "patch": {
    "p": [
      {
        "n": 0
      }
    ]
  }
}
```

```json
{
  "name": "A key s that is not an object",
  "before": [1],
  "patch": {
    "s": [2]
  }
}
```

```json
{
  "name": "A key in d and s",
  "before": {
    "a": 1
  },
  "patch": {
    "d": ["a"],
    "s": {
      "a": 2
    }
  }
}
```

```json
{
  "name": "A key in d and p",
  "before": {
    "a": [1]
  },
  "patch": {
    "d": ["a"],
    "p": {
      "a": {
        "n": 0
      }
    }
  }
}
```

```json
{
  "name": "A key in p and s",
  "before": {
    "a": [1]
  },
  "patch": {
    "p": {
      "a": {
        "n": 0
      }
    },
    "s": {
      "a": 2
    }
  }
}
```

```json
{
  "name": "A removed key that does not exist",
  "before": {
    "a": 1
  },
  "patch": {
    "d": ["b"]
  }
}
```

```json
{
  "name": "A patch for a key that does not exist",
  "before": {
    "a": {
      "x": 1
    }
  },
  "patch": {
    "p": {
      "b": {
        "s": {
          "x": 2
        }
      }
    }
  }
}
```

```json
{
  "name": "A patch for a child that is not an object",
  "before": {
    "a": 1
  },
  "patch": {
    "p": {
      "a": {
        "s": {
          "x": 2
        }
      }
    }
  }
}
```

```json
{
  "name": "An index with a leading zero",
  "before": [1, 2],
  "patch": {
    "s": {
      "01": 3
    }
  }
}
```

```json
{
  "name": "An index with a sign",
  "before": [1, 2],
  "patch": {
    "s": {
      "+1": 3
    }
  }
}
```

```json
{
  "name": "An index past the end",
  "before": {
    "list": [1, 2]
  },
  "patch": {
    "p": {
      "list": {
        "s": {
          "2": 3
        }
      }
    }
  }
}
```

```json
{
  "name": "An index past the new length",
  "before": [1, 2],
  "patch": {
    "n": 1,
    "s": {
      "1": 3
    }
  }
}
```

```json
{
  "name": "A longer list with a hole",
  "before": {
    "list": [1]
  },
  "patch": {
    "p": {
      "list": {
        "n": 3,
        "s": {
          "2": 3
        }
      }
    }
  }
}
```

## The reserved ID and the input `hub/rewind`

The ID `hub` belongs to the hub. A subsystem of a client cannot use it. A `hello` with the ID `hub` gets `refused` with the reason `id-in-use`.

```json
{ "t": "refused", "reason": "id-in-use", "message": "A subsystem ID is in use." }
```

The input types that start with `hub/` belong to the hub. The hub applies them itself. No model subsystem gets them. The hub rejects an unknown type of this form with the reason `unknown-type`.

The input `hub/rewind` returns the joined state to the state after an earlier input. An input subsystem sends it with `submit`, as it sends each other input.

| Key       | JSON type | Meaning                                                                                               |
| --------- | --------- | ----------------------------------------------------------------------------------------------------- |
| `type`    | text      | `"hub/rewind"`                                                                                        |
| `payload` | object    | `{ "seq": number }`. The target. The joined state becomes the state after the input with this number. |

The target is an integer. It is not before the first number that the hub keeps, and not after the last accepted input. The target 0 is the first state, when the hub still keeps it. A rewind to the last accepted input changes no part.

A rewind is an input. The hub records it with the next sequence number. The hub side sends it to each client as an `applied` message that holds the input `hub/rewind`. The keys `parts` and `patches` hold the changes of the parts, as for each other input. The sequence numbers go up by 1, as for each other input. The client uses the rules of `applied` and needs no other code. The link stays open.

When the target is not correct, the hub rejects the input. The `result` has the reason `invalid`, and `problems` names the path `["payload", "seq"]`. The hub accepts no input, so the sequence numbers do not change.

```json
{
  "t": "result",
  "request": 6,
  "result": {
    "ok": false,
    "reason": "invalid",
    "problems": [{ "message": "The target must be an integer from 0 to 5.", "path": ["payload", "seq"] }]
  }
}
```

## The rules of order

1. The client sends `hello` first. The hub side answers with `welcome` or `refused`.
2. After `welcome`, the hub side sends each event on the link one time. The client misses no event.
3. The `applied` messages have sequence numbers that go up by 1. The first `applied` message has the number `seq` of `welcome` plus 1.
4. When the client gets a sequence number that is not the last number plus 1, the client closes the connection and opens a new link.
5. The `applied` message of an input comes before the `result` message of the same input.
6. Each `submit` gets one `result`. Use the key `request` to find the matching `submit`. The results of different requests can arrive in a different order than the requests.

## Unknown messages and reserved types

After `welcome`, ignore each message that has an unknown type. Keep the link open. Do not send an error. A later version of the protocol can add types, and an older client still works. A later version does not send a new message type that changes the joined state or the sequence numbers to a client of an older version.

The types `apply` (hub side to client) and `part` (client to hub side) are reserved. A later version uses them for a model subsystem in the client. Version 2 does not send them. Ignore them.

Ignore unknown keys in a known message.

Before `welcome`, the first message from the hub side is `welcome` or `refused`. Close the connection for each other first message.

## The end of a link

A link ends when the connection closes. The hub side then detaches each subsystem of the link. Their IDs are free again. The hub continues.

When the connection closes, do this:

1. Keep the last joined state for reading. Do not change it.
2. Treat each `submit` that has no `result` as unknown. The hub can have accepted the input or not.
3. Open a new connection and send a new `hello`. The `welcome` message gives the full joined state.
4. Read the new joined state before you send an input again. Do not send an input again blindly. An input is not idempotent, and a second send can apply it two times.

A client that gets a malformed message or a wrong sequence number closes the connection and opens a new link. The hub side sends `refused` with the reason `malformed` for a malformed message, and closes the connection. That case is a defect in the client. Correct the client.

## A client that connects again

A client opens a new link after each end of a link. Do this:

1. Use the same subsystem IDs for each link, for the life of the client. After a `refused` message with the reason `id-in-use`, make new IDs. The hub side can still hold a subsystem of an old link while it detaches it.
2. Wait 500 ms before the first new attempt. Double the wait after each failed attempt, up to 5 s. Wait 500 ms again after a `welcome`.
3. Send no input again after a link ends. See "The end of a link".

`connectLink` of `@thrashplay/wishem-hub` does these steps.

### The start of the wait

Start the first wait when the client finds that the connection is closed. A client that polls its connection starts the wait at the poll that finds the close. Count a `refused` message, and a malformed `welcome`, as a failed attempt.

## A full example

The hub has a model subsystem `counter` with one part: `{ "count": number }`. The hub accepted three inputs before the link starts. The count is 6.

1. The client sends `hello`.

```json
{
  "t": "hello",
  "protocol": 2,
  "subsystems": [
    { "id": "page", "kind": "output" },
    { "id": "page-controls", "kind": "input" }
  ]
}
```

2. The hub side answers with `welcome`. The last accepted input has the number 3.

```json
{ "t": "welcome", "protocol": 2, "status": "running", "seq": 3, "state": { "counter": { "count": 6 } } }
```

3. The subsystem `page-controls` sends an input that adds 2.

```json
{
  "t": "submit",
  "request": 1,
  "subsystem": "page-controls",
  "input": { "type": "counter/add", "payload": { "by": 2 } }
}
```

4. The hub side sends `applied` with the sequence number 4 and the patch of the part `counter`.

```json
{
  "t": "applied",
  "input": { "seq": 4, "source": "page-controls", "type": "counter/add", "payload": { "by": 2 } },
  "parts": {},
  "patches": { "counter": { "s": { "count": 8 } } }
}
```

5. The hub side sends `result` for the request.

```json
{ "t": "result", "request": 1, "result": { "ok": true, "seq": 4 } }
```

The sections above show the other messages: `event`, `refused`, a rejected `result`, and a failed `result`.

### A rewind

The hub accepted four inputs of `counter/add`, and the count is 8. The sequence number of the last input is 4. The subsystem `page-controls` rewinds to the input 2. The count was 4 after that input.

1. The subsystem `page-controls` sends the rewind.

```json
{
  "t": "submit",
  "request": 5,
  "subsystem": "page-controls",
  "input": { "type": "hub/rewind", "payload": { "seq": 2 } }
}
```

2. The hub side sends `applied` with the sequence number 5 and the patch of the part `counter`.

```json
{
  "t": "applied",
  "input": { "seq": 5, "source": "page-controls", "type": "hub/rewind", "payload": { "seq": 2 } },
  "parts": {},
  "patches": { "counter": { "s": { "count": 4 } } }
}
```

3. The hub side sends `result` for the request.

```json
{ "t": "result", "request": 5, "result": { "ok": true, "seq": 5 } }
```
