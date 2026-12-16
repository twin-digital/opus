# Spec Delta

## ADDED Requirements

### Requirement: Each command goes to the command log

The driver SHALL add one JSON line to `<project>/.wishem/driver/commands.jsonl` for each command that it runs: the time, the command name (`open`, `wish`, `wait-reply`, `click`, `key`, `shot`, `state`, `close`, or another command of the driver), the label of a `click` or the key of a `key`, the count of words of a `wish`, and the exit code. The line SHALL NOT hold the text of a wish or a token.

#### Scenario: A click and a wish

- **WHEN** an agent runs `wishem-driver click Run` and then `wishem-driver wish "make the ship red"`
- **THEN** `commands.jsonl` has a line `click` with the label `Run` and a line `wish` with 4 words, and no line holds `make the ship red`
