# Spec Delta

## ADDED Requirements

### Requirement: The rows of the time record hold the tokens, the tools, and the code bytes

A turn row of the time record SHALL hold the output tokens and the input tokens that the last `turn` event with these values gave, and the tool names of all `turn` events of the turn in their order. A call row SHALL hold the code bytes of the call when the tool server gave them. The record SHALL stay version 1.

#### Scenario: A turn in two events

- **WHEN** the adapter reports `turn` `msg_1` with the tools `readScript` and then `turn` `msg_1` with 300 input tokens and the tools `readView`
- **THEN** the record has one turn row `msg_1` with 300 input tokens and the tools `readScript` and `readView`

#### Scenario: A read call row

- **WHEN** the tool server gives a `readView` row with 5120 code bytes
- **THEN** the call row of the record holds 5120 code bytes, and a `writeView` row holds no code bytes
