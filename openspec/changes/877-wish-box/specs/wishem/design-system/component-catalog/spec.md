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

The undo check SHALL be a warning callout with the title `The undo also removes later changes`, the list of the items, the note of the copies, the danger button `Undo all`, and the neutral button `Cancel`. The note SHALL be `A copy of each code file stays in .wishem/replaced/.` when an item is a path, and `The model changes get no copy.` when an item is a model or the asset bytes.

#### Scenario: A hand edit and a model change

- **WHEN** the undo check gets the items `product: scripts/Count.ts` and `the model of the product`
- **THEN** it shows both items, both notes, `Undo all`, and `Cancel`

### Requirement: The wish dock

The wish dock SHALL have a header with the label `Wishes` and the neutral button `Undo last wish`, the conversation below it with a maximum height and its own scroll, an optional undo check, and the prompt box at the bottom with 2 to 6 lines. With no turn, the conversation SHALL show `No wishes yet. Type a wish below.` in `fg-muted`. It SHALL take all its content as props.

#### Scenario: An empty dock

- **WHEN** the wish dock gets no turn
- **THEN** it shows `No wishes yet. Type a wish below.`, the disabled button `Undo last wish`, and the empty prompt box

### Requirement: The style guide shows the wish box

The components section SHALL show, in light mode and in dark mode, the specimens "Wish turn, working", "Wish turn, no tool yet", "Wish turn, reply", "Wish turn, reply with no tags", "Wish turn, stopped", "Wish turn, failed", "Wish turn, undone", "Wish turn, text with HTML", "Undo check", "Wish dock, empty", "Wish dock, working", "Wish dock, undo pending", "Wish dock, not connected", and "Wish dock, narrow".

#### Scenario: The specimens of the wish box

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the wish box in light mode and in dark mode, and the axe check of the section finds no violation
