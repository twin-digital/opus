# Spec Delta

## ADDED Requirements

### Requirement: A turn event holds the input tokens and the tools of its line

Each `turn` event SHALL also hold the input tokens of its line and the names of the tools that the line calls, with no `mcp__wishem__` prefix. The input tokens are the sum of `usage.input_tokens`, `usage.cache_creation_input_tokens`, and `usage.cache_read_input_tokens`. A missing part counts as 0. A line with none of the three gives no input tokens. A line with no tool call gives no tool names.

#### Scenario: The input tokens of a line

- **WHEN** an `assistant` line with the message ID `msg_3` has `usage.input_tokens` 4, `usage.cache_creation_input_tokens` 1200, and `usage.cache_read_input_tokens` 18000
- **THEN** the adapter reports `turn` `msg_3` with 19204 input tokens

#### Scenario: The tools of a line

- **WHEN** an `assistant` line with the message ID `msg_2` calls `mcp__wishem__readScript` and `mcp__wishem__readView`
- **THEN** the adapter reports `turn` `msg_2` with the tools `readScript` and `readView`, then `tool` `readScript` and `tool` `readView`

#### Scenario: A line with no usage

- **WHEN** an `assistant` line with the message ID `msg_4` has no `usage`
- **THEN** the adapter reports `turn` `msg_4` with no input tokens
