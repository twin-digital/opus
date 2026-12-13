# Spec Delta

## ADDED Requirements

### Requirement: The tabs fill their container

With the fill mode, the tabs component SHALL take the height of its container. The tab list SHALL keep its height, and the panel of the selected tab SHALL take the rest of the height and SHALL scroll by itself in both directions. Each panel SHALL stay mounted, as with kept panels.

#### Scenario: A tall panel

- **WHEN** the specimen "Tabs, fill" is 320 pixels high, and its selected panel is 900 pixels high
- **THEN** the tab list shows at the top, the panel scrolls, and the specimen stays 320 pixels high

### Requirement: The menu More of the tabs

With a label for the menu, the tabs that do not fit in the width of the tab list SHALL go into a menu button with that label at the end of the tab list, from the last tab back. A tab that the caller marks to keep, and the selected tab, SHALL stay in the tab list. The menu SHALL list the other tabs in their order, with the look of the menu (see "The menu"). A choice SHALL select that tab, put it in the tab list, and move the focus to it. When every tab fits, the button SHALL NOT show.

#### Scenario: The states of More

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Tabs, more", "Tabs, more open", and "Tabs, more with the selected tab from the menu"

#### Scenario: A choice in the menu

- **WHEN** the specimen "Tabs, more" has the tabs `Game`, `One` to `Six`, and `Settings` (kept) in 360 pixels, and a person clicks `More` and then `Six`
- **THEN** `Six` is selected and is in the tab list, `Settings` stays in the tab list, and the menu lists the tabs that do not fit

### Requirement: The look of the button More

The button of the menu More SHALL have the look of a tab that is not selected (`text-ui` in `fg-muted`, in `fg` under the pointer), a down arrow after its label, the focus ring of a button, and `aria-haspopup` `menu` with `aria-expanded`.

#### Scenario: The button for a screen reader

- **WHEN** a screen reader reads the button of the specimen "Tabs, more" with the menu closed
- **THEN** it reads the name `More`, the role `button`, a popup of the type `menu`, and `aria-expanded` false

### Requirement: The menu More with a keyboard and a screen reader

The button of the menu SHALL be in the focus order after the selected tab. Enter, Space, and ArrowDown SHALL open the menu with the highlight on its first item. ArrowDown and ArrowUp SHALL move the highlight, Enter SHALL choose, and Escape SHALL close the menu and give the focus back to the button. Left, Right, Home, and End in the tab list SHALL move only among the tabs in the tab list.

#### Scenario: Escape

- **WHEN** the menu of the specimen "Tabs, more" is open, and a person presses Escape
- **THEN** the menu closes, the focus is on the button, and the selected tab does not change

#### Scenario: Axe

- **WHEN** the axe check runs on the components section with the specimens of the menu More
- **THEN** it finds no violation
