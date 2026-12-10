## ADDED Requirements

### Requirement: The menu

The catalog SHALL have a menu of actions for one target, such as a row of a list. Each item SHALL be data: an ID, a label, an optional disabled mark, and an optional shortcut text. The menu SHALL report the ID of the chosen item to the caller. The menu SHALL have the look of the menu of the select. A disabled item SHALL be dimmed, and a person SHALL NOT be able to choose it. An open menu SHALL NOT lock the page. The menu SHALL be drawn in the theme scope of its target.

#### Scenario: The look

- **WHEN** the menu is open, and the pointer or the keyboard is on an item
- **THEN** the menu is a `surface` box with a `line` border, a radius of 8 pixels, the medium shadow, and the control text size, and the item has the highlight of the select menu

#### Scenario: A person chooses an item with the pointer

- **WHEN** the menu of the target `Asset hero` is open, and a person clicks `Rename`
- **THEN** the menu closes, and the caller is told the ID of `Rename` one time

#### Scenario: A disabled item

- **WHEN** a person clicks the disabled item `Duplicate` of an open menu
- **THEN** the caller is told nothing, and the menu stays open

#### Scenario: The shortcut text

- **WHEN** an item has the label `Rename` and the shortcut text `F2`
- **THEN** the item shows `F2` at its end in `fg-muted`, and the item has `aria-keyshortcuts="F2"`

#### Scenario: A menu in a dark scope of a light page

- **WHEN** the target of a menu is in a part of the page that forces dark mode, the page is in light mode, and the menu is open
- **THEN** the menu has the dark value of `surface`, and it is a descendant of the element that forces dark mode

### Requirement: The menu opens at its target

A right click on the target SHALL open the menu at the pointer, in place of the menu of the web browser. Shift+F10 or the menu key, while the focus is on the target or in it, SHALL open the menu below the target, at its start edge. In some cases the menu SHALL NOT open, and the menu of the web browser SHALL stay: the scenarios name them. While the menu is open, a second right click or key event on the target SHALL change nothing.

#### Scenario: A right click

- **WHEN** a person right-clicks the target at a point
- **THEN** the menu opens with its top-left corner at that point, and the menu of the web browser does not show

#### Scenario: Shift+F10

- **WHEN** the target has the focus, and a person presses Shift+F10
- **THEN** the menu opens below the target, and the first item that is not disabled is highlighted and has the focus

#### Scenario: The menu key

- **WHEN** the target has the focus, and a person presses the menu key
- **THEN** the menu opens below the target, as with Shift+F10

#### Scenario: A text control in the target

- **WHEN** a text control in the target (an `input`, a `textarea`, or an element that a person can edit) has the focus, and a person presses Shift+F10 or right-clicks the input
- **THEN** the menu does not open, and the web browser can show its own menu

#### Scenario: A menu with no items

- **WHEN** a person right-clicks the target of a menu that has no items
- **THEN** the menu does not open, and the web browser can show its own menu

#### Scenario: A disabled menu

- **WHEN** a person right-clicks the target of a disabled menu, or presses Shift+F10 on it
- **THEN** the menu does not open, and the web browser can show its own menu

#### Scenario: A second right click on an open menu

- **WHEN** the menu is open, and a person right-clicks the target again
- **THEN** the menu stays where it is, and the web browser does not show its menu

### Requirement: The menu with a keyboard and a screen reader

A person SHALL be able to use the menu with a keyboard only: open it with Shift+F10 or the menu key, move the highlight with the Up and Down arrow keys, Home, and End, go to an item by typing its first letters, choose with Enter, and close with Escape. The arrow keys SHALL skip a disabled item. A screen reader SHALL announce the menu as a menu with its name, and each item as a menu item with its label.

#### Scenario: Choose with the keyboard

- **WHEN** the target has the focus, and a person presses Shift+F10, then the Down Arrow key, then Enter
- **THEN** the menu closes, and the caller is told the ID of the second item that is not disabled

#### Scenario: Close with Escape

- **WHEN** the menu is open, and a person presses Escape
- **THEN** the menu closes, the caller is told nothing, and the focus is on the target

### Requirement: The menu returns the focus before it reports a choice

When a person closes the menu with Escape or chooses an item, the focus SHALL go back to the element that had the focus when the menu opened. The menu SHALL tell the caller about a chosen item only after the menu is closed and the focus is back, so that an action can move the focus. When a person clicks outside the menu, the menu SHALL close and SHALL NOT move the focus back.

#### Scenario: An action moves the focus

- **WHEN** the caller moves the focus to a text input when it is told about `Rename`, and a person chooses `Rename`
- **THEN** the text input has the focus after the menu closes

#### Scenario: A click outside the menu

- **WHEN** the menu is open, and a person clicks a button outside the menu
- **THEN** the menu closes, and the focus does not go back to the target

### Requirement: The menu is in view

The whole menu SHALL be in the visible area of the page when it opens. When the menu does not fit below its point or its target, it SHALL open above. The menu SHALL be at most 320 pixels wide and at most the width of the window less 16 pixels, and a long label SHALL wrap.

#### Scenario: A target near the bottom of the window

- **WHEN** a person presses Shift+F10 on a target whose bottom edge is nearer to the bottom edge of the window than the height of the menu
- **THEN** the menu opens above the target, and the whole menu is in the visible area

#### Scenario: A narrow window

- **WHEN** the window is 390 pixels wide, and a person opens a menu with a label that is longer than the window
- **THEN** the label wraps, and the whole menu is in the visible area

### Requirement: The style guide shows the menu

The style guide SHALL have the group `menu` with the specimens "Menu, open", "Menu, highlighted item", "Menu, narrow", and "Menu, try it", in light mode and in dark mode. "Menu, open" SHALL show an open menu with an item that has a shortcut text, an item with no shortcut text, and a disabled item, with no interaction. "Menu, highlighted item" SHALL show the forced highlight. "Menu, try it" SHALL have a target that a person can focus, and a line that names the last chosen item.

#### Scenario: The specimens with no interaction

- **WHEN** a person opens the style guide and does not touch the page
- **THEN** the group `menu` shows its four specimens in light and in dark, the two menus of "Menu, open" are open at the same time, and a person can scroll the page

#### Scenario: Try the menu

- **WHEN** a person focuses the target of "Menu, try it", presses Shift+F10, and chooses `Remove`
- **THEN** the line of the specimen shows `Last choice: Remove`, and the target has the focus
