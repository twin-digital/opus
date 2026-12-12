## MODIFIED Requirements

### Requirement: The adapter reads the stream

The adapter SHALL read one JSON object on each line of the standard output. It SHALL give a tool event for each `tool_use` block of an `assistant` message whose name starts with `mcp__wishem__` (with no prefix), and SHALL give the `result` text of a `result` message with `is_error` false as the reply. It SHALL skip a line that is not JSON, and each type that it does not know.

#### Scenario: A recorded stream of a wish

- **WHEN** the child process writes the fixture `success.ndjson`
- **THEN** the tool events are the tools `query` and `writeScript`, the other events are only `turn` and `usage` events (see the next requirements), and the reply is the `result` text of the fixture

## ADDED Requirements

### Requirement: The adapter reports the turns of the model

The Claude adapter SHALL report one `turn` event for each `assistant` line of the stream that has a message ID, with that ID and the output tokens of the line when the line gives them. Lines with the same message ID are parts of one turn. A `turn` event SHALL NOT count as a tool call.

#### Scenario: Two lines of one message and one line of a second message

- **WHEN** the stream gives two `assistant` lines with the message ID `msg_1` (the second with `usage.output_tokens` 120) and one `assistant` line with the message ID `msg_2` and a call of `mcp__wishem__readScript`
- **THEN** the adapter reports `turn` `msg_1`, `turn` `msg_1` with 120 output tokens, `turn` `msg_2`, and `tool` `readScript`, in the order of the lines, and the tools of the wish are only `readScript`

#### Scenario: A line with no message ID

- **WHEN** an `assistant` line has no `message.id`
- **THEN** the adapter reports no `turn` event for that line, and reports each tool call of the line

### Requirement: The adapter reports the totals of the result line

When the stream gives a `result` line after the `init` line, the Claude adapter SHALL report one `usage` event with the API time (`duration_api_ms`), the number of turns (`num_turns`), and the output tokens (`usage.output_tokens`) that the line gives. A value that is not a whole number of 0 or more SHALL be left out.

#### Scenario: A result line with totals

- **WHEN** the `result` line has `duration_api_ms` 301200, `num_turns` 31, and `usage.output_tokens` 48210
- **THEN** the adapter reports `usage` with the API time 301200 ms, 31 turns, and 48210 output tokens, and the end of the run is the same as with no totals

#### Scenario: A result line with a value that is not correct

- **WHEN** the `result` line has `duration_api_ms` `"fast"` and `num_turns` 2
- **THEN** the `usage` event has 2 turns and no API time
