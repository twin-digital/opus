# Spec Delta

## ADDED Requirements

### Requirement: The turn of a wish

The turn of a wish SHALL show the text of the wish as a maker line, and below it the state of the wish: the working state (the tool names in the mono typeface in `fg-muted`, the last one in `spirit-text`), the reply as spirit lines, the changes with a neutral badge `game` or `workbench`, the label `Assumptions` with each assumption, the badges `Stopped` (warning) and `Undone` (neutral), and a danger callout for a failure. It SHALL take all its content as props.

#### Scenario: A turn with a reply

- **WHEN** a turn gets the wish `make the color fill flicker`, the answer text `The color fill flickers.`, one change of the target `product`, and one assumption
- **THEN** it shows `> make the color fill flicker` in `maker-text`, the answer text in `spirit-text`, the badge `GAME` before the change, and `Assumptions` with the assumption

#### Scenario: A working turn

- **WHEN** a turn gets the status `running` and the tools `query` and `writeScript`
- **THEN** it shows `query` in `fg-muted` and `writeScript` in `spirit-text`, in a list with the name `Tool calls`

### Requirement: The undo check

The undo check SHALL be a warning callout with the title `The undo also removes later changes`, the list of the items (each item one time), the notes of the copies, the danger button `Undo all`, and the neutral button `Cancel`. The items and the notes SHALL scroll when the height is short, and the title and the buttons SHALL stay in view. The undo check SHALL NOT move focus at its first draw.

#### Scenario: Focus at the first draw

- **WHEN** the undo check shows at the first draw of a page
- **THEN** focus stays where it was

#### Scenario: A hand edit and a model change

- **WHEN** the undo check gets the items `product: scripts/Count.ts` and `the model of the product`
- **THEN** it shows both items, both notes, `Undo all`, and `Cancel`

#### Scenario: A code item of the workbench and a repeated path

- **WHEN** the undo check gets the items `the code of the workbench`, `product: scripts/Count.ts`, and `product: scripts/Count.ts`
- **THEN** it shows `product: scripts/Count.ts` one time, and shows both notes

#### Scenario: Only the product constructs

- **WHEN** the undo check gets the item `the product constructs`
- **THEN** it shows that item and no note

### Requirement: The notes of the undo check

A path item starts with `workbench: ` or `product: `. The note SHALL be `A copy of each code file stays in .wishem/replaced/.` when an item is a path, and `The model changes get no copy.` when an item is not a path and is not `the product constructs`. One function SHALL give these notes to the undo check and to the refusal text of the agent subsystem.

#### Scenario: Notes of the items

- **WHEN** the undo check gets the items `the code of the workbench` and `the product constructs`
- **THEN** it shows the note `The model changes get no copy.` and not the note of the copies

### Requirement: The wish dock

The wish dock SHALL have a header with the label `Wishes` and the neutral button `Undo last wish`, the conversation below it with its own scroll, an optional undo check, and the prompt box at the bottom with 2 to 6 lines (1 to 6 lines in a narrow dock). The header and the prompt box SHALL keep their size. While the undo check is open, it SHALL replace the conversation, the conversation SHALL stay mounted and hidden, and the items of the check SHALL scroll with the title and the buttons in view. With no turn, the conversation SHALL show `No wishes yet. Type a wish below.` in `fg-muted`. It SHALL take all its content as props.

#### Scenario: An empty dock

- **WHEN** the wish dock gets no turn
- **THEN** it shows `No wishes yet. Type a wish below.`, the disabled button `Undo last wish`, and the empty prompt box

#### Scenario: A tall conversation

- **WHEN** the wish dock gets 30 turns and an undo check with 30 items, in a viewport 720 pixels high
- **THEN** the dock is at most 360 pixels high, and the conversation scrolls inside it; with the check open, the check list scrolls and the title, `Cancel`, `Undo all`, and the prompt box are in view

### Requirement: The wish dock has a maximum height

The wish dock SHALL have the maximum height of the token `--dock-max-height` (`min(26rem, 50vh)`), and the style guide SHALL show that token in the tokens section.

#### Scenario: The token

- **WHEN** a person opens the tokens section
- **THEN** it shows `--dock-max-height` with its value

### Requirement: The style guide shows the wish box

The components section SHALL show, in light mode and in dark mode, the specimens "Wish turn, working", "Wish turn, no tool yet", "Wish turn, reply", "Wish turn, reply with no tags", "Wish turn, stopped", "Wish turn, failed", "Wish turn, undone", "Wish turn, text with HTML", "Undo check", "Wish dock, empty", "Wish dock, working", "Wish dock, undo pending", "Wish dock, not connected", and "Wish dock, narrow".

#### Scenario: The specimens of the wish box

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the wish box in light mode and in dark mode, and the axe check of the section finds no violation
