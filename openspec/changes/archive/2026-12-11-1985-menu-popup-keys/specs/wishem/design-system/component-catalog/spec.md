# Spec Delta

## MODIFIED Requirements

### Requirement: The menu with a keyboard and a screen reader

A person SHALL be able to use the menu with a keyboard only: open it with Shift+F10 or the menu key, move the highlight with the Up and Down arrow keys, Home, and End, go to an item by typing its first letters, choose with Enter, and close with Escape. The arrow keys and type-ahead SHALL skip a disabled item. A screen reader SHALL announce the menu as a menu with its name, and each item as a menu item with its label.

#### Scenario: Choose with the keyboard

- **WHEN** the target has the focus, and a person presses Shift+F10, then the Down Arrow key, then Enter
- **THEN** the menu closes, and the caller is told the ID of the second item that is not disabled

#### Scenario: Close with Escape

- **WHEN** the menu is open, and a person presses Escape
- **THEN** the menu closes, the caller is told nothing, and the focus is on the target

#### Scenario: Type-ahead

- **WHEN** the menu with the items `Rename`, `Replace`, `Duplicate` (disabled), and `Remove` is open with the highlight on `Rename`, and a person types `rem`
- **THEN** the highlight and the focus are on `Remove`

#### Scenario: Type-ahead skips a disabled item

- **WHEN** the menu with the items `Rename`, `Replace`, `Duplicate` (disabled), and `Remove` is open with the highlight on `Rename`, and a person types `d`
- **THEN** the highlight and the focus stay on `Rename`

## ADDED Requirements

### Requirement: The menu keeps its keys

A key event in the open menu, except Tab, SHALL NOT reach a key handler of an element that contains the target of the menu. Tab SHALL go on to these handlers. Escape SHALL still close the menu and move the focus back to the target.

#### Scenario: Enter in the menu

- **WHEN** the target is in a list that runs an action on Enter, the menu is open with the focus on `Rename`, and a person presses Enter
- **THEN** the caller of the menu is told the ID of `Rename`, and the list does not run its action

#### Scenario: Arrow keys and type-ahead in the menu

- **WHEN** the target is in a list that moves its selection on the Down Arrow key, the menu is open, and a person presses the Down Arrow key or types `r`
- **THEN** the highlight in the menu moves, and the selection of the list does not change

#### Scenario: Escape in the menu

- **WHEN** the target is in a list that clears its selection on Escape, the menu is open, and a person presses Escape
- **THEN** the menu closes, the focus is on the target, and the selection of the list does not change

#### Scenario: Tab in the menu

- **WHEN** the target is in a list with a key handler for Tab, the menu is open, and a person presses Tab
- **THEN** the key handler of the list receives the Tab key
