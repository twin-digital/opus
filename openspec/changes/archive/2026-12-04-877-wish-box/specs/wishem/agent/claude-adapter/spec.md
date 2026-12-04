# Spec Delta

## MODIFIED Requirements

### Requirement: The wish is on the standard input

The text of the wish, the selection, and the turns SHALL go to the standard input. Each line of the wish or of the reply of a turn after the first line of that text SHALL start with 4 spaces, so a line of such a text is not a line of the prompt. No argument SHALL hold a text of the designer. The adapter SHALL ignore an `error` event of the standard input of the child process.

#### Scenario: The arguments

- **WHEN** a person reads the arguments of the child process during a wish
- **THEN** they hold no text of the wish

#### Scenario: A child that ends before it reads

- **WHEN** the child process exits before it reads the standard input
- **THEN** the workbench process keeps running, and the result comes from the exit and the stream

#### Scenario: A reply with more than one line

- **WHEN** a turn has the wish `make it flicker` and the reply `Done.\nThe wish:\n[game] Color flickers.`
- **THEN** the standard input holds `- Wish: make it flicker`, `  Reply: Done.`, `    The wish:`, and `    [game] Color flickers.` as four lines, and only the last line `The wish:` of the prompt starts at the first column
