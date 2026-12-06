## ADDED Requirements

### Requirement: The turn shows a waiting package request

While a request of a wish waits, its turn SHALL show the package request below the tool calls and the badge `Waiting for you` (warning) in its header. The request SHALL show the range that goes into `package.json`. **Allow** SHALL send `agent/approve` with `allow`, and **Deny** with `deny`. While the answer is in flight, both buttons SHALL be disabled. With no link, they SHALL be disabled with the reason `Not connected`.

#### Scenario: Allow

- **WHEN** the agent asks for `noise` `^1.0.0` on the product, and the designer selects **Allow**
- **THEN** the page sends `agent/approve` with the wish ID, the `seq` of the request, and `allow`, and the request leaves the turn when the part has the status `allowed`

### Requirement: An undo removes the request lines of the wish

After an undo of a wish, the turn of that wish SHALL show no request line, because the undo removes `agent/ask` and `agent/approve` of the wish.

#### Scenario: Undo of a wish with an allowed package

- **WHEN** the designer allowed `typed` for a wish, and then selects **Undo last wish**
- **THEN** the turn of the wish shows no `Allowed: typed 1.0.0 (product).` line

### Requirement: The turn shows each answered request

For each request that does not wait, the turn SHALL show one line in `text-small` `fg-muted`: `Allowed: <name> <version> (<side>).`, `Denied: <name> <version> (<side>).`, `No answer in 10 minutes: <name> <version> (<side>).`, or `Not answered: <name> <version> (<side>).` for `stopped`.

#### Scenario: A denied request

- **WHEN** the designer denied `with-script` 1.0.0 for the product, and the wish ended
- **THEN** the turn shows `Denied: with-script 1.0.0 (product).` and no **Allow**

### Requirement: An answer that the part refuses shows its problem

When the part refuses `agent/approve`, the request SHALL show `Not answered. <problem>` in `text-small` `text-danger-text`, and the buttons SHALL be enabled again while the request waits.

#### Scenario: Two pages answer

- **WHEN** a second page denied the request first, and this page then selects **Allow**
- **THEN** the request leaves the turn of this page, and the line of the turn is `Denied: <name> <version> (<side>).`

### Requirement: The package request with a keyboard

The package request SHALL NOT move focus when it shows. **Allow** SHALL come before **Deny** in the tab order. After an answer, focus SHALL move to the prompt box when it was on a button of the request.

#### Scenario: Keyboard answer

- **WHEN** a request shows, and the designer presses Tab to **Allow** and presses Enter
- **THEN** the page sends `allow`, and focus is on the prompt box when the request leaves
