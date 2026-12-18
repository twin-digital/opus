# wishem/design-system/component-catalog Specification

## Purpose

Defines the look of the Wishem workbench: the design tokens, the typography, the components with their required states, the two themes, and the style guide that shows them. A person or an agent that builds a user interface for the workbench takes its styles from this catalog.

## Requirements

### Requirement: The palette

The palette SHALL hold these colors, with the same value in each theme: `ink` `#17172A`, `wishfire` `#F2A93B`, `wishfire-deep` `#9E5B0C`, `wisp` `#7FD6C6`, `wisp-deep` `#23786B`, `moonlight` `#C2D0EA`, `moonlight-deep` `#3F5682`, `clay` `#C8B9A9`, and `mist` `#F2F2F6`.

#### Scenario: A palette color in the two themes

- **WHEN** the style guide shows the swatch of `wishfire` in light mode and in dark mode
- **THEN** the two swatches have the color `#F2A93B`

### Requirement: A component uses roles

A color token SHALL be a palette color or a role. A role SHALL give the purpose of a color. A component SHALL use roles only, and SHALL NOT use a palette color or a color value directly.

#### Scenario: The source of a component

- **WHEN** a person searches the source of the components for a hexadecimal color value or the name of a palette color
- **THEN** the search finds no match

### Requirement: The neutral roles

The neutral roles SHALL have these values, as light mode then dark mode: `ground` `#F7F7FA` / `#121222`; `surface` `#FFFFFF` / `#1B1B30`; `fg` `#1C1C2E` / `#ECECF3`; `fg-muted` `#5B5B70` / `#A3A3B8`; `line` `#DEDEE7` / `#2D2D46`; `control-border` `#85859A` / `#6B6B88`. `night` SHALL be `ink`, `on-night` SHALL be `mist`, and `on-fill` SHALL be `ink`, in each theme.

#### Scenario: The page background in each theme

- **WHEN** the style guide is shown in light mode, and then in dark mode
- **THEN** the page background is `#F7F7FA`, and then `#121222`

#### Scenario: A role that does not change

- **WHEN** the style guide shows the swatch of `night` in light mode and in dark mode
- **THEN** the two swatches have the color `#17172A`

#### Scenario: The swatch of on-fill

- **WHEN** the style guide shows the tokens section in light mode and in dark mode
- **THEN** each one shows a swatch of `on-fill` next to the swatch of `on-night`, with the color `#17172A`

### Requirement: The maker, spirit, and accent roles

`maker` SHALL be `wishfire`, `spirit` SHALL be `wisp`, and `accent` SHALL be `moonlight`, in each theme. `maker-text`, `spirit-text`, and `accent-text` SHALL be `wishfire-deep`, `wisp-deep`, and `moonlight-deep` in light mode, and `wishfire`, `wisp`, and `moonlight` in dark mode.

#### Scenario: Maker text in each theme

- **WHEN** the style guide shows the sample of `maker-text` in light mode, and then in dark mode
- **THEN** the text color is `#9E5B0C`, and then `#F2A93B`

### Requirement: Who acted decides the role

A thing that the designer did or can do SHALL use the maker roles. A thing that Wishem did or said SHALL use the spirit roles. A decoration or a highlight that comes from neither SHALL use the accent roles or the neutral roles. A status SHALL NOT use the maker roles or the spirit roles.

#### Scenario: The full stop of the app bar

- **WHEN** the app bar is shown
- **THEN** the full stop after the title has the `maker` color

### Requirement: The status roles

The status fills SHALL be `success` `#8FCB3A`, `warning` `#E8D44D`, `danger` `#E8555A`, and `info` `#7C9CF5`, in each theme. The status text roles SHALL be, as light mode then dark mode: `success-text` `#44700C` / `#8FCB3A`; `warning-text` `#735F00` / `#E8D44D`; `danger-text` `#C62828` / `#F47377`; `info-text` `#2F52C4` / `#7C9CF5`.

#### Scenario: The status swatches

- **WHEN** the style guide shows the tokens section
- **THEN** it shows a swatch for each of the four status fills and a sample for each of the four status text roles

### Requirement: The theme follows the system

The workbench SHALL show light mode or dark mode in agreement with the color scheme of the system. The workbench SHALL have no control that changes the theme. It SHALL be possible to force one theme on a part of a page, so that the style guide and a test can show each theme.

#### Scenario: The system uses a dark color scheme

- **WHEN** the color scheme of the system is dark and a person opens a page of the workbench
- **THEN** the page is shown in dark mode

#### Scenario: The color scheme of the system changes

- **WHEN** a page is open and the color scheme of the system changes from dark to light
- **THEN** the page changes to light mode, and the person does not load the page again

### Requirement: Contrast

In each theme, each text role SHALL have a contrast ratio of 4.5 or more on `ground` and on `surface`. `on-fill` SHALL have a contrast ratio of 4.5 or more on each fill. `on-night` SHALL have a contrast ratio of 4.5 or more on `night`. `control-border` SHALL have a contrast ratio of 3 or more on `ground` and on `surface`.

#### Scenario: Maker text on the light ground

- **WHEN** the contrast ratio of `maker-text` on `ground` is calculated for light mode
- **THEN** the ratio is 4.5 or more

#### Scenario: A token value changes

- **WHEN** a person changes the value of a text role so that its contrast ratio on `ground` is less than 4.5
- **THEN** a test of the package fails and names the role

#### Scenario: The value of on-fill changes

- **WHEN** a person changes the value of `on-fill` so that its contrast ratio on `danger` is less than 4.5
- **THEN** a test of the package fails and names `on-fill` and `danger`

### Requirement: The typefaces

The workbench SHALL use three typefaces. Bricolage Grotesque SHALL be the display typeface, for headings 1 to 3 and the title of the app bar. Inter SHALL be the typeface for body text, UI text, control text, and heading 4. JetBrains Mono SHALL be the typeface for prompts, code, logs, and labels.

#### Scenario: The typography section

- **WHEN** the style guide shows the typography section
- **THEN** each heading from 1 to 3 is in Bricolage Grotesque, the body text is in Inter, and the code sample is in JetBrains Mono

### Requirement: The text sizes

The text sizes in pixels SHALL be: heading 1, 39; heading 2, 31; heading 3, 25; heading 4, 22; lead paragraph, 22; body text, 18; UI text, 16; control text, 14; small text, 13; mono label, 12. Body text is for long text that a person reads. UI text is the default text of the workbench.

#### Scenario: The default text of a page

- **WHEN** a page of the workbench shows text that has no other text style
- **THEN** the text is Inter at 16 pixels

### Requirement: Radius, shadow, and spacing

The radius scale SHALL have three steps: 4, 8, and 12 pixels. The shadow scale SHALL have two steps. Spacing SHALL use a scale with a base of 4 pixels.

#### Scenario: The scales in the style guide

- **WHEN** the style guide shows the tokens section
- **THEN** it shows a sample for each of the three radius steps and each of the two shadow steps

### Requirement: The app bar

The app bar SHALL show a title. Its surface SHALL be `night` and its text SHALL be `on-night`, in each theme. It SHALL show the title in lowercase, in the display typeface, with a full stop after it in the `maker` color. When the app bar gets a rename function, the title SHALL be a button that opens a text field for the title.

#### Scenario: A title with a capital letter

- **WHEN** the app bar gets the title `Wishem`
- **THEN** it shows `wishem.`, and the full stop has the color `#F2A93B`

#### Scenario: The app bar in light mode

- **WHEN** the app bar is shown in light mode
- **THEN** its surface is `#17172A`

#### Scenario: An app bar with no rename function

- **WHEN** the app bar gets no rename function
- **THEN** the title is a heading with no button, as in the style guide specimen "App bar"

### Requirement: The zero state

The zero state SHALL show a label and a line of text in the center of the space that it gets. The label SHALL be a mono label. The two texts SHALL use `fg-muted`.

#### Scenario: The zero state of the workbench

- **WHEN** the zero state is shown with the label `Workbench` and the text `Nothing to show yet.`
- **THEN** the two texts are in the center of the space, and the label is in uppercase in JetBrains Mono

### Requirement: The style guide

The workbench SHALL have a style guide page. The page SHALL show these sections in this order: the principles, the tokens, the typography, and the components. It SHALL show each section in light mode and in dark mode. It SHALL get each token value that it shows from the token source of the workbench.

#### Scenario: The tokens section

- **WHEN** a person opens the style guide
- **THEN** the tokens section shows a named swatch or sample for each palette color, each role, each radius step, and each shadow step

#### Scenario: A token value changes

- **WHEN** a person changes the value of `accent` in the token source and loads the style guide again
- **THEN** the swatch of `accent` shows the new value, and no file of the style guide was changed

### Requirement: Each component is in the style guide

Each component of the workbench SHALL be in the components section of the style guide. The style guide SHALL show each component in each of its states, and it SHALL show the real component, not a copy.

#### Scenario: The first components

- **WHEN** a person opens the components section
- **THEN** it shows the app bar with a title, and the zero state

#### Scenario: The states of the button

- **WHEN** a person opens the components section and does not touch the page
- **THEN** it shows each of the four button variants in the default, hover, active, focus, disabled, and loading states

#### Scenario: Each component of the catalog

- **WHEN** a person opens the components section
- **THEN** it shows the panel, the field, the button, the text input, the text area, the select, the checkbox, the prompt box, the quote, the spirit aside, the maker line, the spirit line, the callout, the badge, and the divider

#### Scenario: The states of the app bar

- **WHEN** a person opens the components section
- **THEN** it shows the app bar in the states "App bar", "App bar, long title", "App bar, edit", "App bar, saving", and "App bar, not saved", in light mode and in dark mode

#### Scenario: The states of the components of the product panel

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Entity list", "Entity list, selected", "Entity list, empty", "Field row, string", "Field row, string, many lines", "Field row, number", "Field row, boolean", "Field row, reference", "Field row, reference list", "Field row, reference list, empty", "Field row, reference list, saving", "Field row, reference list, not saved", "Field row, reference list, disabled", "Field row, no value", "Field row, saving", "Field row, not saved", "Field row, disabled", "Inspector, nothing selected", "Inspector, an entity", "Entity list, disabled entity", "Inspector, two components of one type", "Inspector, disabled component", "Inspector, flag saving", "Inspector, flag not saved", and "Product panel"

### Requirement: The style guide is not in the workbench page

The style guide SHALL be a page of its own that a person starts with a command. A build of the workbench page SHALL NOT include the style guide. The style guide SHALL need no core and no host.

#### Scenario: Start the style guide

- **WHEN** no core runs and a person runs the command that starts the style guide
- **THEN** the command prints an address, and the style guide is shown at that address

### Requirement: The style guide forces a state

It SHALL be possible to force the hover, active, and focus look of a component with an attribute, so that the style guide shows these states on a page that no person and no test touches. A forced state and the real state SHALL use the same style rule. A state that comes from a prop (disabled, loading, error, read-only, on, open, working) SHALL need no force.

#### Scenario: The forced hover of a button

- **WHEN** the style guide forces the hover state on a maker button, and the pointer is not on the button
- **THEN** the button has the same style as a maker button that the pointer is on

#### Scenario: An open select with no interaction

- **WHEN** a person opens the style guide and does not touch the page
- **THEN** the specimen of the open select shows its menu in the light scope and in the dark scope at the same time

### Requirement: The look of a component is fixed

A component of the catalog SHALL NOT accept a class name or an inline style from its caller. A control and a button SHALL pass each other native attribute to their element. A component that has variants SHALL select the variant by a `variant` property with a fixed set of names.

#### Scenario: A caller gives a class name

- **WHEN** a person writes code that gives a `className` to a button of the catalog
- **THEN** the type check of the package fails

#### Scenario: A native attribute

- **WHEN** a text input gets `name="speed"` and `aria-describedby="hint"`
- **THEN** the input element has the two attributes

### Requirement: Control text and the fill of a control

The text of a control and of a button SHALL be control text, at 14 pixels. A text input, a text area, a select, a checkbox, and the prompt box SHALL have the `ground` surface. The border of a text input, a text area, a select, a checkbox, the prompt box, and a neutral button SHALL use `control-border`. Text and a mark on a bright fill SHALL use `on-fill`.

#### Scenario: The text of a maker button

- **WHEN** a maker button is shown in light mode, and then in dark mode
- **THEN** its fill is `#F2A93B` and its text is `#17172A` in each theme

#### Scenario: The border of a text input

- **WHEN** a text input in the default state is shown in light mode
- **THEN** its border is `#85859A` and its text is 14 pixels

### Requirement: Focus on a text control

On a text input, a text area, a select, and the prompt box, focus SHALL change the color of the border to `maker-text` and draw a second pixel in the same color inside the border. Focus SHALL draw nothing outside the control and SHALL NOT change the size of the control. The focus look SHALL show for each focus, also after a click. A control that has an error and focus SHALL use `danger-text` for the two.

#### Scenario: Focus by a click

- **WHEN** a person clicks in a text input
- **THEN** the border is `maker-text`, a second pixel in `maker-text` is inside the border, and the input has the same size as before

#### Scenario: Error with focus

- **WHEN** a text input that has an error gets focus
- **THEN** the border and the second pixel are `danger-text`

### Requirement: The focus ring of a button and a checkbox

On a button and a checkbox, keyboard focus SHALL draw a ring of 2 pixels in `maker-text` outside the control, 2 pixels from its edge. The ring SHALL NOT show after a click of the pointer.

#### Scenario: Focus by the Tab key

- **WHEN** a person moves focus to a button with the Tab key
- **THEN** the button shows the ring

#### Scenario: Focus by a click

- **WHEN** a person clicks a button
- **THEN** the button does not show the ring

### Requirement: The panel

The panel SHALL be a `surface` box with a `line` border, a radius of 8 pixels, and the small shadow. It SHALL show a body, an optional header, and an optional footer. The header SHALL show when the panel has a title or content for the end of the header. The title SHALL be a heading 2, drawn as control text with a weight of 600. The footer SHALL put its content at the end of the line.

#### Scenario: A plain panel

- **WHEN** a panel gets a body and no title, no header content, and no footer
- **THEN** it shows the body only, with no header line and no footer line

#### Scenario: A panel with a header and a footer

- **WHEN** a panel gets the title `Replays`, a badge for the end of the header, and two buttons for the footer
- **THEN** the header shows `Replays` as a heading 2 with the badge at its end, and the footer shows the two buttons at the end of the line

### Requirement: The field

The field SHALL show a label above one control, and an optional error message below it in `danger-text` as small text. The field SHALL connect its parts: the label names the control, the error message describes the control, and a field with an error message puts its control in the error state. A control in a field SHALL need no identifier from the caller.

#### Scenario: A field with an error message

- **WHEN** a field has the label `Speed`, a text input, and the error message `Enter a number.`
- **THEN** the input has the error look, a screen reader announces the input as `Speed`, as not valid, with the description `Enter a number.`

#### Scenario: A click on the label

- **WHEN** a person clicks the label of a field that holds a text input
- **THEN** the input gets focus

#### Scenario: A click on the label of a select

- **WHEN** a person clicks the label of a field that holds a select
- **THEN** the trigger of the select gets focus, and the menu stays closed

#### Scenario: A control with no field

- **WHEN** a text input with no field around it is marked as not valid by its caller
- **THEN** the input has the error look and a screen reader announces it as not valid

### Requirement: The button variants

The button SHALL have four variants: `maker`, a `maker` fill with `on-fill` text; `neutral`, a `surface` fill with a `control-border` border and `fg` text; `quiet`, no fill and no border, with `fg-muted` text; and `danger`, a `danger` fill with `on-fill` text. The default variant SHALL be `neutral`. A button SHALL NOT submit a form unless its caller says so.

#### Scenario: A button with no variant

- **WHEN** a button gets no variant
- **THEN** it is drawn as a neutral button

#### Scenario: A button in a form

- **WHEN** a person clicks a button with no stated type in a form
- **THEN** the form is not submitted

### Requirement: The states of a button

A button SHALL show a hover state and an active state that are different from the default state, and the active state SHALL move the button down by 1 pixel. A disabled button SHALL be dimmed and SHALL NOT react. A loading button SHALL show a spinner before its label, SHALL ignore a click, SHALL stay in the focus order, SHALL be announced as busy, and SHALL NOT be dimmed.

#### Scenario: A click on a loading button

- **WHEN** a person clicks a loading button
- **THEN** the click handler of the caller does not run

#### Scenario: The Tab key and a loading button

- **WHEN** a person moves focus with the Tab key through a form that has a loading button
- **THEN** the loading button gets focus

#### Scenario: A loading danger button

- **WHEN** a loading danger button is shown
- **THEN** its fill and its text have the same colors as a danger button in the default state

### Requirement: The text input and the text area

The text input and the text area SHALL have these states: default, hover, focus, error, disabled, and read-only, each with a value and with no value. Hover SHALL change the border to `fg-muted`. A disabled control SHALL be dimmed. A read-only control SHALL have a dashed border, no fill, and `fg-muted` text. A placeholder SHALL use `fg-muted`. A person SHALL be able to drag the height of a text area, and not its width.

#### Scenario: A read-only input

- **WHEN** a text input is read-only and shows `e_c0d5e6f1`
- **THEN** it has a dashed border and `fg-muted` text, and a person can select the text and cannot change it

#### Scenario: An empty input

- **WHEN** a text input has no value and the placeholder `Name`
- **THEN** it shows `Name` in `fg-muted`

### Requirement: A text control does not connect to a model

The text input and the text area SHALL show the value that the caller gives and report each change to the caller, or hold their own text from a first value. They SHALL NOT read or write a model.

#### Scenario: The caller holds the value

- **WHEN** the caller gives the value `Cave bat`, a person types `s`, and the caller does not change the value
- **THEN** the caller is told about the change, and the input still shows `Cave bat`

### Requirement: The select

The select SHALL be drawn by the catalog and SHALL NOT be the native select of the web browser. It SHALL show the label of the option that has the given value, with a chevron at its end. It SHALL hold no value: it reports a selection to the caller, and shows a new value only when the caller gives it. The options SHALL be data: each one has a value, a label, and an optional disabled mark. It SHALL have the states default, hover, focus, error, disabled, and open.

#### Scenario: A person selects an option

- **WHEN** the select shows `Enemy`, a person opens it and selects `Prop`
- **THEN** the caller is told the value of `Prop`, and the menu closes

#### Scenario: No value

- **WHEN** the select gets no value and the placeholder `Select a kind`
- **THEN** the trigger shows `Select a kind` in `fg-muted`

### Requirement: The menu of the select

The menu SHALL be a `surface` box with a `line` border, a radius of 8 pixels, and the medium shadow, next to the trigger and as wide as the trigger. It SHALL mark the selected option with a check mark in `maker-text`, and highlight the option under the pointer or the keyboard. A disabled option SHALL be dimmed, and a person SHALL NOT be able to select it. An open select SHALL NOT lock the page.

#### Scenario: A disabled option

- **WHEN** a person clicks a disabled option of an open select
- **THEN** the caller is not told about a selection, and the menu stays open

#### Scenario: No options

- **WHEN** a person opens a select that has no options
- **THEN** the menu opens and shows no option, and the select is not disabled

#### Scenario: Two open selects

- **WHEN** the style guide shows an open select in the light scope and an open select in the dark scope
- **THEN** the two menus are open at the same time, and a person can scroll the page

### Requirement: The menu of the select is in view

The menu SHALL open below the trigger when it fits there, and above the trigger when the space below is too small. When the menu fits on neither side, it SHALL use the side with more space, and its list SHALL scroll. The whole menu SHALL be in the visible area of the page when it opens.

#### Scenario: A select near the bottom of the window

- **WHEN** a person opens a select whose trigger is nearer to the bottom edge of the window than the height of its menu
- **THEN** the menu opens above the trigger, and the whole menu is in the visible area

#### Scenario: A select near the top of the window

- **WHEN** a person opens a select that has space for its menu below the trigger
- **THEN** the menu opens below the trigger

#### Scenario: A window that is too short for the menu

- **WHEN** a person opens a select in a window that has too little space for the menu above the trigger and below it
- **THEN** the whole menu is in the visible area, and its list scrolls

### Requirement: The select with a keyboard and a screen reader

A person SHALL be able to use the select with a keyboard only: open it, move through the options with the arrow keys, Home, and End, go to an option by typing its first letters, select with Enter, and close with Escape. A screen reader SHALL announce the select as a control that opens a list, with its name, its value, and its open state.

#### Scenario: Select with the keyboard

- **WHEN** the select has focus and shows `Enemy`, and a person presses Enter, then the Down Arrow key, then Enter
- **THEN** the caller is told the value of the option after `Enemy`, the menu closes, and the trigger has focus

#### Scenario: Close with Escape

- **WHEN** the menu is open and a person presses Escape
- **THEN** the menu closes, the caller is not told about a selection, and the trigger has focus

### Requirement: A popup is in the theme scope of its control

The menu of a select SHALL be drawn in the theme scope of that select. A later popup of the catalog SHALL follow the same rule.

#### Scenario: A select in a dark scope of a light page

- **WHEN** a select in a part of the page that forces dark mode is open, and the page is in light mode
- **THEN** the menu has the dark value of `surface`, and it is a descendant of the element that forces dark mode

### Requirement: A select value that is not in the options

When the value of a select is not the value of one of its options, the trigger SHALL show the text of the value, and the menu SHALL NOT list it. The select SHALL NOT show the error look by itself, SHALL NOT change the value, and SHALL NOT report a change until a person selects an option.

#### Scenario: The component type was removed

- **WHEN** a select gets the value `Goat` and the options `Enemy`, `Prop`, and `Pickup`
- **THEN** the trigger shows `Goat` with the default look, the menu lists the three options with no check mark, and the caller is told nothing

### Requirement: The checkbox

The checkbox SHALL be a native checkbox that the catalog draws, 16 pixels square, with its label after it. It SHALL have the states off and on, and no mixed state. It SHALL hold no value: it reports a change to the caller. Off, it has a `control-border` border on `ground`. On, it has a `maker` fill, a `maker-text` border, and a check mark in `on-fill`. Hover SHALL change the look, and a disabled checkbox SHALL be dimmed.

#### Scenario: A click on the label

- **WHEN** a checkbox is off and a person clicks its label
- **THEN** the caller is told `on`, and the checkbox stays off until the caller gives the new value

#### Scenario: The Space key

- **WHEN** a checkbox has focus and a person presses Space
- **THEN** the caller is told the other value

### Requirement: The prompt box

The prompt box SHALL be a `ground` box with a `control-border` border and a radius of 8 pixels. It SHALL hold a text area with no border of its own, in the mono typeface at 16 pixels in `maker-text`, and below it one line with a hint text and one button. It SHALL have a name for a screen reader, which the caller gives. Idle, the hint text is `Enter to send · Shift+Enter for a new line` and the button is the maker button `Make a wish`.

#### Scenario: An empty prompt box

- **WHEN** the prompt box holds no text
- **THEN** it shows its placeholder in `fg-muted`, and the button `Make a wish` is disabled

#### Scenario: Focus with text

- **WHEN** the text of the prompt box has focus and holds `make the bats flee`
- **THEN** the box has the focus look of a text control, and the button `Make a wish` is enabled

### Requirement: The height of the prompt box

The prompt box SHALL grow with its text from a minimum number of lines to a maximum number of lines, and then the text SHALL scroll. The caller SHALL be able to set the two numbers. The defaults SHALL be 3 and 8. When the two numbers are the same, the box SHALL NOT grow. The box SHALL grow in the flow of the layout, and a person SHALL NOT be able to drag its edge.

#### Scenario: Five lines of text

- **WHEN** a prompt box with the default numbers holds five lines of text
- **THEN** the text area is five lines high and has no scroll bar

#### Scenario: Twelve lines of text

- **WHEN** a prompt box with the default numbers holds twelve lines of text
- **THEN** the text area is eight lines high and the text scrolls

### Requirement: The prompt box sends

Enter, or a click on `Make a wish`, SHALL report "send" with the text to the caller. Shift+Enter SHALL make a new line. Enter SHALL do nothing when the text is empty or has only spaces, and while an input method composes a character. The prompt box SHALL hold its text, and the caller SHALL be able to give the text that a new box starts with. The prompt box SHALL NOT know what a wish does.

#### Scenario: Enter with text

- **WHEN** the box holds `make the bats flee` and a person presses Enter
- **THEN** the caller is told "send" with `make the bats flee`, and no new line is added

#### Scenario: Enter with only spaces

- **WHEN** the box holds three spaces and a person presses Enter
- **THEN** the caller is told nothing

#### Scenario: Enter during composition

- **WHEN** an input method composes a character and a person presses Enter to accept it
- **THEN** the caller is told nothing

### Requirement: The working state of the prompt box

While the caller says that work is in progress, the prompt box SHALL be locked: the text stays and is read-only in `fg-muted`, the text is out of the focus order, the border is `spirit`, the hint line shows a spinner and `Wishem is working` in `spirit-text`, and the neutral button `Stop` is the only action. `Stop` SHALL report "stop" to the caller. A box SHALL lock also when it did not send, and it then keeps its draft in view.

#### Scenario: A box that is made while work runs

- **WHEN** a prompt box is made in the working state with the first text `make the bats flee`
- **THEN** it shows that text as read-only, with the `spirit` border and the button `Stop`

#### Scenario: Enter in the working state

- **WHEN** the box is in the working state and a person presses Enter
- **THEN** the caller is told nothing

### Requirement: The prompt box when the work ends

When the work ends, the prompt box SHALL become empty only if it reported "send" for this work and did not report "stop" after it. In each other case, the text SHALL stay, and a person SHALL be able to edit it.

#### Scenario: This box sent, and the work ended

- **WHEN** the box reported "send", the caller started the working state, and the caller then ended it
- **THEN** the box is empty

#### Scenario: This box sent, and the designer stopped

- **WHEN** the box reported "send", then "stop", and the caller ended the working state
- **THEN** the box shows the sent text, and a person can edit it

#### Scenario: The work started while the designer typed

- **WHEN** the box holds a draft that was not sent, the caller starts the working state, and then ends it
- **THEN** the box shows the draft, and a person can edit it and send it

### Requirement: Focus and the working state of the prompt box

When the working state starts and the text has focus, focus SHALL move to `Stop`. When the working state ends and `Stop` has focus, focus SHALL return to the text.

#### Scenario: Send with the keyboard, then stop

- **WHEN** a person presses Enter in the text, the working state starts, the person presses Enter again, and the working state ends
- **THEN** the second Enter reported "stop", and the text has focus

### Requirement: The disabled state of the prompt box

A disabled prompt box SHALL dim its text area and its button, and the two SHALL NOT react. The two SHALL be out of the tab order, and the box SHALL NOT show the focus look. The caller SHALL be able to give a reason, which the hint line shows in the place of the hint text. The reason SHALL NOT be dimmed. When the working state and the disabled state are true together, the box SHALL show the disabled state.

#### Scenario: Not connected

- **WHEN** a prompt box is disabled with the reason `Not connected`
- **THEN** the hint line shows `Not connected` in full `fg-muted`, and the text area and the button are dimmed

#### Scenario: Working and disabled

- **WHEN** a prompt box is in the working state and is disabled
- **THEN** it shows the disabled state, and it does not show `Stop`

### Requirement: The quote and the spirit aside

The quote SHALL show text in italic with a bar of 3 pixels in `accent` at its start, and an optional source below it in `fg-muted`, not in italic. The spirit aside SHALL show text with a bar of 3 pixels in `spirit` at its start and a light `spirit` tint behind it. The spirit aside SHALL start with the fixed signature `Wishem:` in `spirit-text` and in bold.

#### Scenario: A quote with a source

- **WHEN** a quote gets the text `A kit is what the first game leaves behind.` and the source `rules.md, R7`
- **THEN** the text is in italic, and `rules.md, R7` is below it in `fg-muted` and not in italic

#### Scenario: The signature of the aside

- **WHEN** a spirit aside gets the text `This is my favourite trick.`
- **THEN** it shows `Wishem: This is my favourite trick.`, and `Wishem:` has the `spirit-text` color

### Requirement: The maker line and the spirit line

The maker line SHALL show one text of the designer in the mono typeface at 16 pixels in `maker-text`, with `>` and a space before it. The component draws the `>`. The spirit line SHALL show one text of Wishem as UI text in `spirit-text`.

#### Scenario: A maker line

- **WHEN** a maker line gets the text `make the bats flee`
- **THEN** it shows `> make the bats flee` in JetBrains Mono in the `maker-text` color

#### Scenario: A spirit line

- **WHEN** a spirit line gets the text `Done.`
- **THEN** it shows `Done.` in Inter in the `spirit-text` color

### Requirement: The callout

The callout SHALL have four variants: `success`, `warning`, `danger`, and `info`. It SHALL show its content in `fg` in a box with a radius of 8 pixels, a bar of 3 pixels in the status fill at its start, and a light tint of the status fill behind it. An optional title SHALL come before the content, in bold, in the status text role.

#### Scenario: A warning with a title

- **WHEN** a callout gets the variant `warning`, the title `Check this.`, and the text `Two runs got stuck in room 3.`
- **THEN** the bar is `warning`, `Check this.` is in bold in `warning-text`, and the text is in `fg`

### Requirement: The badge

The badge SHALL show one short text on one line as a pill: the mono typeface at 11 pixels, in uppercase, with a border in a lighter tone of the text color and no fill. It SHALL have the variants `neutral`, `maker`, `spirit`, `accent`, `success`, `warning`, `danger`, and `info`. `neutral` SHALL use `fg-muted`, and each other variant SHALL use its text role. The default variant SHALL be `neutral`.

#### Scenario: A status badge

- **WHEN** a badge gets the variant `danger` and the text `Failed`
- **THEN** it shows `FAILED` on one line in `danger-text`

### Requirement: The divider

The divider SHALL have two variants. `plain` SHALL be a line of 1 pixel in `line` that fills the width. `accent` SHALL be a line of 2 pixels in `accent`, 56 pixels wide, at the start. The default variant SHALL be `plain`.

#### Scenario: The two dividers

- **WHEN** the style guide shows a plain divider and an accent divider in a box of 400 pixels
- **THEN** the plain divider is 400 pixels wide and 1 pixel high, and the accent divider is 56 pixels wide and 2 pixels high

### Requirement: Only a control that is not active is dimmed

A component SHALL dim only a control that a person cannot use: a disabled control and a disabled option. Text that a person reads or uses SHALL keep a contrast ratio of 4.5 or more on its background in each theme, in each state. This includes the text of a button in its hover and active states, the reason text of a disabled prompt box, and the text of a loading button.

#### Scenario: The active danger button

- **WHEN** the contrast ratio of the text of a danger button on its fill in the active state is calculated
- **THEN** the ratio is 4.5 or more

#### Scenario: A state gets a look with low contrast

- **WHEN** a person changes the look of a state that a person uses so that its text has a contrast ratio of less than 4.5
- **THEN** a test of the package fails and names the state and the theme

### Requirement: A component follows the width of its container

A component SHALL follow the width of its container and SHALL NOT read the width of the window. In a container of 240 pixels or more, content that does not fit SHALL wrap or be cut with an ellipsis, and SHALL NOT overflow the component. The catalog promises no layout for a narrower container, and has no layout for a phone.

#### Scenario: A panel with a form in a narrow box

- **WHEN** a panel with a long title, a field with a text input, a field with a select, and three footer buttons is shown in a box of 260 pixels
- **THEN** the title is cut with an ellipsis, each control fills the width, the buttons wrap to a second line, and nothing is drawn outside the panel

#### Scenario: A select with a long value

- **WHEN** a select in a box of 260 pixels shows a value that is longer than the trigger
- **THEN** the value is cut with an ellipsis, the menu is as wide as the trigger, and a long option wraps

#### Scenario: A narrow prompt box

- **WHEN** a prompt box is shown in a box of 260 pixels
- **THEN** the hint text and the button are on two lines, and the button is fully visible

### Requirement: Text that does not fit

A button and a badge SHALL keep their text on one line. The label of a checkbox SHALL wrap, and the box SHALL stay at the first line. The error message of a field SHALL wrap. In a quote, a spirit aside, a maker line, a spirit line, and a callout, the text SHALL wrap, and a long word with no space SHALL break.

#### Scenario: An identifier in a callout

- **WHEN** a callout in a box of 260 pixels shows a word of 60 characters with no space
- **THEN** the word breaks at the edge of the callout, and the callout is not wider than the box

#### Scenario: A checkbox with a long label

- **WHEN** a checkbox in a box of 260 pixels has a label of three lines
- **THEN** the box is at the first line of the label

### Requirement: The app bar edits its title

When the designer selects the title, the app bar SHALL show a text field with the title as the designer typed it, not in lowercase, with all its text selected. Enter or a move of the focus out of the field SHALL commit the text one time. Escape SHALL close the field with no input. A commit of an empty text or of the same title SHALL close the field with no input.

#### Scenario: Enter commits

- **WHEN** the designer selects the title `Wishem`, types `Wishem studio`, and presses Enter
- **THEN** the app bar calls the rename function one time with `Wishem studio`

#### Scenario: Enter and then a move of the focus

- **WHEN** the designer presses Enter, and the focus then leaves the field before the outcome
- **THEN** the rename function is called one time

#### Scenario: Escape

- **WHEN** the designer types a new title and presses Escape
- **THEN** the field closes, the title does not change, the rename function is not called, and the focus is on the title button

#### Scenario: An empty title

- **WHEN** the designer removes all the text and presses Enter
- **THEN** the field closes, and the rename function is not called

### Requirement: The app bar shows the state of a rename

While a rename waits for its outcome, the field SHALL be read-only, SHALL have `aria-busy="true"`, and SHALL have the mono label `Saving` beside it in `on-night`. After a rejection, the field SHALL stay open with the text of the designer, and a line below the bar SHALL show `The title is not saved.` and the reason in `danger-text` on `ground`, in an element with the role `alert`. After an accepted rename, the field SHALL close and the focus SHALL go to the title button.

#### Scenario: Saving

- **WHEN** the rename function did not give its outcome yet
- **THEN** the field is read-only, has `aria-busy="true"`, and the label `SAVING` shows beside it, and Escape and Enter do nothing

#### Scenario: Not saved

- **WHEN** the rename function gives a rejection with the reason text `The workbench does not run. Start it, and try again.`
- **THEN** the line below the bar shows `The title is not saved. The workbench does not run. Start it, and try again.`, and the field holds the text of the designer

#### Scenario: A new commit after a rejection

- **WHEN** the app bar shows a rejection, and the designer presses Enter again
- **THEN** the line of the rejection goes away, and the app bar calls the rename function again

#### Scenario: A move of the focus after a rejection

- **WHEN** the app bar shows a rejection, and the focus leaves the field
- **THEN** the app bar does not call the rename function, and the field and the line of the rejection stay

#### Scenario: The app bar is removed while it saves

- **WHEN** the app bar is removed from the page while a rename waits, and then the outcome arrives
- **THEN** no error occurs

### Requirement: The entity list

The entity list SHALL show one button for each entity that it gets, with the name in UI text in `fg` and the short ID as a mono label in `fg-muted`. The selected item SHALL have `aria-current="true"`, a bar in `accent` at its start edge, and its name in `accent-text`. An item of a disabled entity SHALL show the neutral badge `Disabled` after its name. A list with no entity SHALL show the zero state with the label `Entities` and the text `No entities yet.`.

#### Scenario: The selected item

- **WHEN** the entity list shows two entities and the second one is selected
- **THEN** only the second button has `aria-current="true"`, and its name has the color of `accent-text`

#### Scenario: Selection with the keyboard

- **WHEN** the focus is on an item, and the person presses Enter or Space
- **THEN** the list calls its select function one time with the ID of that entity, and the focus stays on the item

#### Scenario: A disabled entity

- **WHEN** the entity list gets an item of a disabled entity
- **THEN** the button shows the name, the badge `Disabled` in the neutral variant, and the short ID, and the accessible name of the button holds the name and `Disabled`

### Requirement: The field row

The field row SHALL show the label of the field in UI text, the type of the field as a mono label in `fg-muted`, the control for the type, and a neutral button with the label `Clear` after the control. The text field and the select SHALL use `surface`, `fg`, `control-border`, a focus ring in `accent`, and, for the text field, a caret in `maker`. The check box SHALL have the label of the field as its accessible name. The text `no value` SHALL be a mono label in `fg-muted`.

#### Scenario: The row of a number field

- **WHEN** the field row gets the field `count` of the type `number` with the value `0`
- **THEN** it shows the label `count`, the mono label `NUMBER`, a text field with the accessible name `count` that holds `0`, and a button with the accessible name `Clear count`

#### Scenario: A row with no input port

- **WHEN** the field row gets no change function
- **THEN** its control is disabled, its button `Clear` is disabled, and the row shows the value

#### Scenario: A row with no value

- **WHEN** the field row gets no value
- **THEN** its button `Clear` is disabled, and the row shows `no value`

#### Scenario: Not cleared

- **WHEN** the clear function gives a rejection with the reason text `The workbench does not run. Start it, and try again.`
- **THEN** the line below the control shows `The value is not cleared. The workbench does not run. Start it, and try again.` in `danger-text`, in an element with the role `alert`, and the control holds the value of the field

#### Scenario: A narrow row

- **WHEN** the field row is shown in a viewport 390 pixels wide
- **THEN** the button `Clear` is on the line of the control, and the row needs no horizontal scroll

### Requirement: The field row shows the state of a change

While a change of a field row waits for its outcome, the control SHALL be read-only or disabled, SHALL have `aria-busy="true"`, and the mono label `Saving` SHALL show beside it in `fg-muted`. After a rejection, a line below the control SHALL show `The value is not saved.` and the reason in `danger-text`, in an element with the role `alert`. The style guide SHALL show each state through the first state that the row gets.

#### Scenario: Not saved

- **WHEN** the change function gives a rejection with the reason text `The workbench does not run. Start it, and try again.`
- **THEN** the line below the control shows `The value is not saved. The workbench does not run. Start it, and try again.`, and the control holds the value of the designer

#### Scenario: The row is removed while it saves

- **WHEN** the field row is removed from the page while a change waits, and then the outcome arrives
- **THEN** no error occurs

### Requirement: The inspector

The inspector SHALL show the name of the entity as a heading, the full ID as a mono label in `fg-muted`, and one group for each component, with the label of the component type and the short ID of the component as the legend of the group and one field row for each field. With no entity and no asset, it SHALL show the zero state with the label `Inspector` and the text `Select an entity or an asset to change it.`. The legend label can be a quiet button that opens the component type.

#### Scenario: The groups of the sample entity

- **WHEN** the inspector gets the sample entity
- **THEN** it shows the heading `Counter, Color`, the checkbox `Enabled` of the entity, the groups `Counter` and `Color` in this order, each with the short ID of its component and its checkbox `Enabled`, and one field row in each group

#### Scenario: Nothing selected

- **WHEN** the inspector gets no entity and no asset
- **THEN** it shows the zero state with the label `Inspector` and the text `Select an entity or an asset to change it.`

### Requirement: The product panel

The product panel SHALL show the entity list, the assets section, and the inspector on `surface`, with lines in `line` between them. At a viewport width of 768 pixels or more, the list and the section SHALL be one column of 288 pixels, and the inspector SHALL take the rest. Else they SHALL be one above the other in this order, and each field row SHALL show its label above its control. The list SHALL be a `nav` with the name `Entities`, and the assets a `section` with the name `Assets`.

#### Scenario: A narrow viewport

- **WHEN** the product panel is shown in a viewport 390 pixels wide
- **THEN** the list is above the assets section, the assets section is above the inspector, and no part of the panel needs a horizontal scroll

#### Scenario: A wide viewport

- **WHEN** the product panel is shown in a viewport 1280 pixels wide
- **THEN** the column of the list and the section is at the start, the list is 288 pixels wide at the left, the assets section is below the list with the same width, and the inspector is at their right

### Requirement: The button

The button SHALL show its label in control text, with the radius of 4 pixels. Its look in each variant and state SHALL follow "The button variants" and "The states of a button". A maker button marks an action of the designer. A disabled button SHALL have the native `disabled` attribute, SHALL be out of the tab order, and SHALL NOT call a handler of its caller. A button that sets `focusableWhenDisabled` SHALL have `aria-disabled` and not the native attribute when it is disabled, SHALL keep the focus and its place in the tab order, and SHALL NOT call a handler of its caller.

#### Scenario: A maker button

- **WHEN** the style guide shows "Button, maker" with the label `Run`
- **THEN** the button has the `maker` fill, and the label has the color of `on-fill`

#### Scenario: A disabled button

- **WHEN** a disabled button gets a click, Enter, or Space
- **THEN** it does not call its function, and it is out of the tab order

#### Scenario: A disabled button that stays focusable

- **WHEN** a disabled button that sets `focusableWhenDisabled` gets a click, Enter, or Space
- **THEN** it does not call its function, it keeps the focus, and it has `aria-disabled`

### Requirement: The run bar

The run bar SHALL be a toolbar with the name `Product controls`. It SHALL hold, in this order, the mono label `Product`, the status as a mono label, the buttons `Run` or `Stop`, `Pause` or `Resume`, `Step`, and `Step back`, and the readout of the tick and the time as mono labels in `fg-muted`. `Run` and `Resume` SHALL be maker buttons.

#### Scenario: Paused

- **WHEN** the run bar gets the status `Paused` and the tick 42 of 50 milliseconds
- **THEN** it shows `PAUSED` in `warning-text`, the buttons `Stop`, `Resume`, `Step`, and `Step back` enabled, and `TICK 42` and `2.10 S`

#### Scenario: Arrow keys in the toolbar

- **WHEN** the focus is on a button of the run bar, and the person presses the right arrow key
- **THEN** the focus moves to the next enabled button

### Requirement: The run bar shows the status in a status role

The status of the run bar SHALL use `success-text` for `Running`, `warning-text` for `Paused`, `danger-text` for `Failed`, and `fg-muted` for each other status. A line of a refusal or of a failure SHALL be UI text in `danger-text` below the toolbar, with the role `alert`.

#### Scenario: Failed

- **WHEN** the run bar gets the status `Failed` and the message `Two behaviors have the ID sample-product/count.`
- **THEN** it shows `FAILED` in `danger-text`, and a line with the role `alert` holds the message

### Requirement: The stage frame

The stage frame SHALL be a region with the name `Stage` on `ground`, with a 1-pixel border in `line` and the radius of 4 pixels. It SHALL hold the picture that it gets, or the zero state with the label `Stage` and the text that it gets. Its picture SHALL NOT get a color, a font, or a size from the frame. The picture keeps its layout size when the frame scales it. With `takesKeys`, it SHALL have `tabIndex` `0`. Else `wishem/workbench/stage` sets its `tabIndex`. Notes form a list.

#### Scenario: No picture

- **WHEN** the stage frame gets the text `Stopped. Press Run to start the product.` and no picture
- **THEN** it shows the zero state with the label `Stage` and that text

#### Scenario: Taking keys

- **WHEN** a person clicks a stage frame that takes the keys
- **THEN** the frame has `tabIndex` `0`, the border is `maker-text`, a second pixel in `maker-text` is inside the border (the focus look, for each focus), and the frame has the same size as before

#### Scenario: Two notes

- **WHEN** the stage frame gets a picture and two notes
- **THEN** it shows the two lines in order, in one element below the picture

### Requirement: The run controls are in the style guide

The components section of the style guide SHALL show the button, the run bar, and the stage frame in each state, in light mode and in dark mode.

#### Scenario: The specimens of the run controls

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Button", "Button, maker", "Button, disabled", "Run bar, stopped", "Run bar, starting", "Run bar, running", "Run bar, paused", "Run bar, paused at the start", "Run bar, failed", "Run bar, not done", "Run bar, no link", "Stage, stopped", "Stage, connecting", "Stage, no views", "Stage, no component type", "Stage, not reachable", "Stage, a picture", "Stage, refused input", "Stage, a picture scaled to fit", "Stage, a picture larger than the stage", "Stage, taking keys", "Stage, an input map that is not correct", "Stage, the game has the keys", "Stage, no part of the game takes the keys", "Stage, the outline of a selected entity", and "Stage, the outline in a scaled picture"

#### Scenario: The stage states with a next step

- **WHEN** a person opens the specimens "Stage, no views" and "Stage, no component type"
- **THEN** "Stage, no views" shows the text of no React views and the button `Go to New view of Player`, "Stage, no component type" shows the text of no component type and the button `Go to New component type`, and axe finds no violation in either

### Requirement: A button can have an accessible name

A button SHALL be able to have an accessible name that is different from its label. That name SHALL start with the label. The look of the button SHALL NOT change.

#### Scenario: An accessible name

- **WHEN** a button has the label `Clear` and the accessible name `Clear count`
- **THEN** it shows `Clear`, and its accessible name is `Clear count`

### Requirement: The field row of a list of references

The list control SHALL show each item as UI text with the short ID as a mono label in `fg-muted`, and each button `Remove` and `Add` as a neutral button. The select SHALL use the colors of the select of a `reference` field. The text `empty list` SHALL be a mono label in `fg-muted`. The items, the select, and the buttons SHALL be in a group whose accessible name is the label of the field.

#### Scenario: The accessible names

- **WHEN** the list control of the field `cards` shows the item `Card · e_2a3b4c5d`
- **THEN** its button has the accessible name `Remove Card · e_2a3b4c5d`, and the select has the accessible name `Add to cards`

#### Scenario: The specimen of a list

- **WHEN** a person opens the specimen "Field row, reference list"
- **THEN** it shows the label of the field, the mono label `REFERENCE-LIST`, two items with a button `Remove` each, a select, and a button `Add`

#### Scenario: A list while a change waits

- **WHEN** a change of the list control waits for its outcome
- **THEN** each button and the select are disabled, the group has `aria-busy="true"`, and the mono label `Saving` shows beside the control

#### Scenario: A row with no input port

- **WHEN** the list control gets no change function
- **THEN** each button and the select are disabled, and the row shows the items

### Requirement: The checkboxes Enabled of the inspector

The inspector SHALL show the catalog checkbox `Enabled` of the entity below its ID, and the catalog checkbox `Enabled` of each component below the legend of its group. The short ID in a legend SHALL be a mono label in `fg-muted`. A disabled component SHALL NOT dim its field rows.

#### Scenario: A disabled component

- **WHEN** the inspector gets an entity whose `Color` component has `enabled: false`
- **THEN** the checkbox `Enabled` of the `Color` group is off, the field rows of the group stay active, and the checkbox of the entity is on

#### Scenario: A flag that is not saved

- **WHEN** the change function of a checkbox `Enabled` gives a rejection with the reason text `The workbench does not run. Start it, and try again.`
- **THEN** the line below the checkbox shows `The change is not saved. The workbench does not run. Start it, and try again.` in `danger-text`, in an element with the role `alert`

### Requirement: The inspector shows a script fault with the callout

The inspector SHALL show the fault of a script in its component group with the catalog callout of the variant `danger` and the title `Script error`, between the checkbox `Enabled` and the first field row. The text SHALL wrap in the width of the inspector. The inspector SHALL add no new token and no new component for it.

#### Scenario: The callout in the group

- **WHEN** the inspector gets a fault for its second component group
- **THEN** that group shows the bar in `danger`, the title `Script error` in bold in `danger-text`, and the text in `fg`, and the other groups show no callout

#### Scenario: A narrow viewport

- **WHEN** the inspector with a fault shows at a width of 390 pixels
- **THEN** the text of the callout wraps, and the page needs no horizontal scroll

### Requirement: The entity list marks the entity of a script fault

An item of the entity list SHALL show the catalog badge of the variant `danger` with the text `Script error` after the name of the entity when the item gets a fault. The badge SHALL stay on one line, and the name SHALL take the rest of the width.

#### Scenario: The badge in the item

- **WHEN** the entity list gets a fault for its first item
- **THEN** the first item shows `SCRIPT ERROR` in `danger-text`, and the other items show no badge

### Requirement: The style guide shows the script fault

The style guide SHALL show the specimens "Inspector, script fault" and "Entity list, script fault", in light and dark mode, at the full width and at a width of 390 pixels. The screenshot tests and the accessibility tests of the components section SHALL cover them.

#### Scenario: The specimens

- **WHEN** a person opens the components section of the style guide
- **THEN** it shows the inspector with the callout `Script error` in the group of one component, and the entity list with the badge `Script error` on one item

### Requirement: The style guide shows a failed reload

The style guide SHALL show the run bar with the line of a failed reload, and the run bar with the line of a fault after a reload, in light and dark mode, at the full width and at a width of 390 pixels. The lines SHALL use the state "a line of a refusal or of a failure" of the run bar, with no new token and no new component. The screenshot tests and the accessibility tests of the components section SHALL cover them.

#### Scenario: The specimens

- **WHEN** a person opens the components section of the style guide
- **THEN** it shows a run bar with the line `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: SyntaxError: Unexpected token. The construct runs the earlier code.`, and a run bar with the line `The script Color failed at the event time/advance: boom. The construct has the new code. Press Resume to continue.`

#### Scenario: A narrow viewport

- **WHEN** the run bar with the line of a failed reload shows at a width of 390 pixels
- **THEN** the line wraps, and the page needs no horizontal scroll

### Requirement: The app bar can send a custom event with a button

When the app bar gets the function `onResetTitle`, it SHALL show the catalog button `Reset title` (variant `quiet`) at the end of the bar, after the title in the tab order. A press SHALL call `onResetTitle` one time, and the button SHALL show its loading state until the outcome. With no `onResetTitle`, the app bar SHALL show no button.

#### Scenario: The button

- **WHEN** the app bar has `onResetTitle`
- **THEN** it shows the title and the button `Reset title` at the end of the bar

#### Scenario: A press

- **WHEN** the designer presses `Reset title`
- **THEN** `onResetTitle` is called one time, and the button shows its loading state until the outcome

#### Scenario: Two presses before the outcome

- **WHEN** the designer presses `Reset title` two times before the outcome
- **THEN** `onResetTitle` is called one time

#### Scenario: No function

- **WHEN** the app bar has no `onResetTitle`
- **THEN** it shows no button

#### Scenario: A narrow viewport

- **WHEN** the viewport is 390 pixels wide
- **THEN** the title truncates, the button stays on one line, and no part of the bar scrolls

### Requirement: The app bar shows a refusal of the button

After a rejection, a line below the bar SHALL show `The title is not reset.` and the reason, in `danger-text` on `ground`, in an element with the role `alert`. The line SHALL go away at the next press and when the designer opens the field of the title.

#### Scenario: A rejection

- **WHEN** `onResetTitle` gives a rejection with the reason text `A fault of the script AppBar holds the construct.`
- **THEN** the line below the bar shows `The title is not reset. A fault of the script AppBar holds the construct.`, and the button is ready again

#### Scenario: A new press

- **WHEN** the line of a rejection shows, and the designer presses `Reset title`
- **THEN** the line goes away, and `onResetTitle` is called again

### Requirement: The callout of a workbench script fault

The page SHALL show a fault of a workbench script in the catalog `Callout` (variant `danger`, title `Script error`) between the pictures of the workbench views and the main area. The callout SHALL hold the line of the fault (`faultLine` of `script-fault.ts`), the name of the component, and the catalog `Button` `Resume` (variant `neutral`). The callout SHALL use no new component and no new token, and SHALL have the role `alert`. A fault of the script process SHALL have no button.

#### Scenario: A fault with a component

- **WHEN** the part `update` holds a fault of `AppBar` at `changed` with the message `boom`
- **THEN** the callout shows `Script error`, the text `The script AppBar failed at the event changed: boom. Correct the script, then press Resume.`, `AppBar C_5D1F8A3E`, and the button `Resume`

#### Scenario: Resume waits

- **WHEN** the designer presses `Resume`, and the outcome did not come
- **THEN** the button shows its loading state, and a second press sends no input

#### Scenario: A narrow viewport

- **WHEN** the viewport is 390 pixels wide
- **THEN** the text of the callout wraps, and the button is below the text

#### Scenario: Light and dark mode

- **WHEN** the callout shows in light mode and in dark mode
- **THEN** it uses only the roles of the catalog, and the text has the contrast that the catalog requires

### Requirement: The style guide shows the workbench script callout and the app bar button

The components section of the style guide SHALL show the specimens "App bar, reset title", "App bar, reset title saving", "App bar, reset title not reset", "Workbench script fault", "Workbench script fault, resuming", and "Workbench script fault, script process stopped", each in light mode and in dark mode, at the full width and in `Narrow.tsx` at 390 pixels. The screenshot tests and the accessibility tests of the style guide SHALL cover them.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows the six specimens, in light mode and in dark mode

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the components section runs
- **THEN** it finds no violation in the six specimens

### Requirement: The select Model of the product panel

The product panel SHALL show the catalog select with the visible label `Model` above the entity list, in the column of the list, with the full width of the column. The select SHALL have the accessible name `Model`. At a viewport width below 768 pixels, the select SHALL be above the list, with the full width of the panel.

#### Scenario: A wide viewport

- **WHEN** the product panel is shown in a viewport 1280 pixels wide
- **THEN** the select `Model` is above the list, in the column of 288 pixels

#### Scenario: A narrow viewport

- **WHEN** the product panel is shown in a viewport 390 pixels wide
- **THEN** the select `Model` is above the list, and no part of the panel needs a horizontal scroll

### Requirement: The field row of a component field

The field row of a `component` field SHALL show the mono label `COMPONENT` and a select with the colors, the border, and the focus ring of the select of a `reference` field. A field of the workbench SHALL group the options under the labels `Workbench` and `Product`. The select SHALL have the label of the field as its accessible name.

#### Scenario: The specimen of a valid reference

- **WHEN** a person opens the specimen "Field row, component"
- **THEN** it shows the label `target`, the mono label `COMPONENT`, a select whose selected option is `Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c`, and a button `Clear`

#### Scenario: A row while a change waits

- **WHEN** a change of the select waits for its outcome
- **THEN** the select is disabled, it has `aria-busy="true"`, and the mono label `Saving` shows beside it

### Requirement: The field row shows a reference that is not valid

A row with a reference that is not valid SHALL give the select `aria-invalid="true"` and a border in `danger-text`, and SHALL show the reason line below the control in UI text in `danger-text`. The select SHALL name the reason line with `aria-describedby`. The reason line SHALL NOT have the role `alert`, because it is a state and not the outcome of an action. A rejected change SHALL show its `alert` line below the reason line.

#### Scenario: The specimen of a missing target

- **WHEN** a person opens the specimen "Field row, component, not valid"
- **THEN** the select shows `c_00000000 (not valid)`, the select has a border in `danger-text`, and the line `The reference is not valid: no component has the ID c_00000000-0000-4000-8000-000000000000. Select a different component.` is below it in `danger-text`

#### Scenario: Contrast in the two themes

- **WHEN** the axe check of the style guide runs in the light theme and in the dark theme
- **THEN** the reason line and the border of the select pass the contrast check

### Requirement: The style guide shows the field row of a component field

The style guide SHALL show the field row of a `component` field in each state: a valid reference, no value, a target that does not exist, a target that does not meet the requirement, a change that waits, a rejected change, and a row with no input port. The screenshot tests and the axe tests of the style guide SHALL cover each specimen in the light theme and in the dark theme. The style guide SHALL show the product panel with the select `Model` at `Workbench (tools)`.

#### Scenario: The specimens

- **WHEN** a person opens the section of the product panel of the style guide
- **THEN** it shows one specimen of the field row of a `component` field for each state of the requirement, and a product panel with the select `Model`

### Requirement: The style guide shows the fault of a write through a reference

The style guide SHALL show the run bar with the line of a fault of a write through a reference, and the inspector with the callout `Script error` of that fault, in light and dark. The specimens SHALL use only the tokens and the components of the catalog, and no new token.

#### Scenario: The run bar

- **WHEN** a person opens the components section of the style guide
- **THEN** the specimen "Run bar, reference fault" shows the status `Paused` and the line that ends with `Select a different component, or repair the target, then press Resume.`

#### Scenario: The inspector

- **WHEN** a person opens the components section of the style guide
- **THEN** the specimen "Inspector, reference fault" shows the callout `Script error` with the text of the fault in the group of the `Painter` component, and the axe check of the section finds no violation in light or dark

### Requirement: The field row of an asset field

The field row of an `asset` field SHALL use the select of the field row of a `component` field, with one option for each asset that it gets and no group label. The states SHALL be those of a select of the field row. The closed select SHALL show the label, cut with an ellipsis, and then the short ID as a mono label in `fg-muted`. The short ID SHALL be cut in no select of 128 pixels or more. A disabled select SHALL show the label in `fg-muted`.

#### Scenario: An asset

- **WHEN** the row gets two assets and the ID of the second
- **THEN** the select shows the text of the second, for example `Image · a_5f0e1d2c`

#### Scenario: A value that is not an option

- **WHEN** the row holds an ID that no option has
- **THEN** the select shows one disabled option that is selected, with the text of the value, or its short ID when the row has no text for it

#### Scenario: A refused change

- **WHEN** the change function gives a refusal
- **THEN** the line below the select shows `The value is not saved.` and the reason in `danger-text`, in an element with the role `alert`

#### Scenario: A long label in the style guide

- **WHEN** the style guide shows the specimen "Field row, asset, long name" in a box of 384 pixels (a select of about 278 pixels), in light mode and in dark mode
- **THEN** the closed select shows the start of the label `Portrait of the old king of the northern ring` (cut with an ellipsis), and the short ID `a_5f0e1d2c` as a mono label inside the select, the native arrow of the select stays visible, and the axe check of the section finds no violation

### Requirement: The asset list

The asset list SHALL show the mono label `Assets` and the number of assets in `fg-muted`, and one list item for each shown asset: the thumbnail, the label of the asset (`wishem/workbench/product-panel`) in `fg` UI text, the badge `Disabled` for a disabled asset, and the short ID and the number of uses as mono labels in `fg-muted`. Each item SHALL be an option of a listbox with the name `Assets`. With no asset, it SHALL show the zero state with the label `Assets` and the text `No assets yet.`

#### Scenario: Two assets

- **WHEN** the list gets an asset with one use and a disabled asset with no use
- **THEN** it shows `Assets` and `2`, `1 use`, `0 uses`, and one badge `Disabled`

#### Scenario: A long name

- **WHEN** the label of an asset is longer than the column
- **THEN** the text wraps, and the list needs no horizontal scroll

#### Scenario: Twenty assets

- **WHEN** the list gets 20 assets
- **THEN** the header shows `Assets` and `20`, the number of all assets, and the list shows 8 items

### Requirement: The thumbnail

The default thumbnail (size `small`) SHALL be a square of 48 pixels on `ground` with a border in `line`. It SHALL show the full image with its aspect ratio, and an image that is smaller than the square SHALL be made larger with no smoothing. Its states SHALL be loading (the empty square), shown, no image, and not shown. The last two SHALL show the mono text `no image` and `not shown` in `fg-muted`. The image SHALL be decorative for a screen reader, and the browser SHALL NOT start a drag of it.

#### Scenario: A wide image

- **WHEN** the thumbnail gets an image of 3 by 1 pixels
- **THEN** the image is 46 pixels wide or more and keeps its ratio in the square

#### Scenario: A drag of the thumbnail

- **WHEN** the designer drags the thumbnail
- **THEN** the browser starts no drag, and the page shows no overlay

### Requirement: The import controls

The menu button `Add image` SHALL be the maker variant, as an action of the designer. Each result SHALL show the name of the file and its state: waiting and importing in `fg-muted`, imported in `success-text`, and a failure in `danger-text`. The list of results SHALL be in an element with the role `status`. The button `Clear results` SHALL be a quiet button. The overlay SHALL cover the viewport, SHALL NOT take pointer events, and SHALL show its text on `surface` with a dashed border in `maker`.

#### Scenario: The overlay in forced states

- **WHEN** a person opens the style guide
- **THEN** it shows the overlay in a frame with no drag, in light mode and in dark mode

#### Scenario: A change of one result

- **WHEN** the state of one of 20 results changes
- **THEN** the element with the role `status` has `aria-atomic` `false`, so a screen reader reads only the changed text

#### Scenario: A long file name

- **WHEN** a result has a name of 255 characters with no space
- **THEN** the name wraps in the column, and no part needs a horizontal scroll

#### Scenario: A narrow viewport

- **WHEN** the section is shown in a viewport 390 pixels wide
- **THEN** the button, the results, and the list have the full width, and no part needs a horizontal scroll

### Requirement: The style guide shows the asset components

The components section SHALL show, in light mode and in dark mode, the specimens "Field row, asset", "Field row, asset, no value", "Field row, asset, not an option", "Field row, asset, not saved", "Thumbnail" in each state, "Asset list", "Asset list, empty", "Import, idle", "Import, disabled", "Import, results", "Import, overlay", and "Product panel" with the assets section. The specimens SHALL use images of `data:` URLs.

#### Scenario: The asset specimens

- **WHEN** a person opens the components section
- **THEN** it shows each specimen, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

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

### Requirement: The type button of the inspector

When the caller gives a function to open a component type, the label in the legend SHALL be a quiet button with the label as its name and the description `Opens the component type panel`, and the name of the group SHALL stay the label and the short ID.

#### Scenario: The type button

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Inspector, type button", "Inspector, type button, hover", and "Inspector, type button, focus", each with the button in the legend of the group `Color`, and the group has the name `Color <short ID>`

### Requirement: The tabs

The tabs component SHALL show a tab list with a name that the caller gives, one tab for each item, and the panel of the selected tab. A tab SHALL be `text-ui` in `fg-muted`; the selected tab SHALL be in `fg` with a bottom line of 2 pixels in `accent-text`; a tab under the pointer SHALL be in `fg`; a disabled tab SHALL be dimmed and SHALL NOT take focus. The focus ring SHALL be the ring of a button. Only the selected tab SHALL be in the focus order.

#### Scenario: The states of the tabs

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Tabs", "Tabs, second selected", "Tabs, hover", "Tabs, focus", "Tabs, disabled tab", "Tabs, narrow", and "Tabs, content after a label"

#### Scenario: The roles of the tabs

- **WHEN** a screen reader reads the specimen "Tabs"
- **THEN** it finds a `tablist` with its name, each `tab` with `aria-selected`, the selected `tab` with `aria-controls` that names the `tabpanel` that shows, and a `tabpanel` named by its tab

### Requirement: The tabs with a keyboard

Left and Right SHALL move the focus to the previous and the next enabled tab and select it, and SHALL wrap at the ends. Home and End SHALL move to the first and the last enabled tab and select it.

#### Scenario: Skip a disabled tab

- **WHEN** the specimen "Tabs, disabled tab" has the focus on the first tab, and the second tab is disabled, and a person presses Right
- **THEN** the third tab has the focus and is selected

### Requirement: The style guide shows the component type panel

The components section SHALL show the script status badge and the component type panel in each state, in light mode and in dark mode. The components SHALL use the tokens and the components of the catalog (`Badge`, `Button`, `Callout`, `PromptBox`, `ZeroState`, `Tabs`) and no raw colour, and SHALL add no token. The status `From wish` SHALL use the spirit role, `Hand-written` the maker role, `No script` the neutral role, and `Error` the danger role.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Script status", "Component type panel, wish", "Component type panel, wish of the agent", "Component type panel, code", "Component type panel, no script", "Component type panel, error", "Component type panel, working", "Component type panel, another wish runs", "Component type panel, not sent", "Component type panel, disabled", "Component type panel, gone", and "Component type panel, narrow"

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots of the components section in both themes match the baselines, and the axe check of the section finds no violation

### Requirement: The style guide shows the components of the Packages panel

The components section SHALL show the package list, the add package form, the remove check, the install status, and the Packages panel, each in light mode and in dark mode. The components SHALL use the tokens and the components of the catalog (`Panel`, `Field`, `TextInput`, `Select`, `Button`, `Badge`, `Callout`, `Spinner`) and no raw colour. They SHALL add no token.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Package list", "Package list, empty", "Package list, not installed", "Package list, not valid", "Package list, disabled", "Add package", "Add package, problems", "Add package, sending", "Add package, not added", "Add package, disabled", "Remove check, scripts", "Remove check, no script", "Remove check, removing", "Install status, installing", "Install status, needs install", "Install status, failed", "Install status, restart", "Install status, disabled", "Packages panel", "Packages panel, installing", "Packages panel, disabled", and "Packages panel, narrow"

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots of the components section in both themes match the baselines, and the axe check of the section finds no violation

#### Scenario: The roles

- **WHEN** a person looks at the specimens
- **THEN** `Add package` uses the maker role (the designer acts), `Remove` of the check uses the danger variant, `Installed` is a success badge, `Installing` an info badge with the spinner, `Needs install` a warning badge, and `Install failed` a danger badge

### Requirement: The field row of a list of assets

The list control of an `asset-list` field SHALL use the list control of a list of references, and each item SHALL also show the thumbnail of its asset before the text. The text of an item and of an option SHALL be the text of the asset (`wishem/workbench/product-panel`): its label, `·`, and the short ID. The mono label of the type SHALL be `ASSET-LIST`. The states SHALL be those of the list control: saving, not saved, empty list, no value, and no change function.

#### Scenario: The accessible names

- **WHEN** the list control of the field `outputs` shows the item `Image, Generation · a_5f0e1d2c`
- **THEN** its button has the accessible name `Remove Image, Generation · a_5f0e1d2c`, the select has the accessible name `Add to outputs`, and the thumbnail is decorative

#### Scenario: A narrow column

- **WHEN** the row is shown in a container 320 pixels wide with an item whose label is longer than the column
- **THEN** the text wraps beside the thumbnail, the button `Remove` stays in view, and no part needs a horizontal scroll

### Requirement: The style guide shows the field row of a list of assets

The components section SHALL show the field row of a list of assets in each state of its list control, in light mode and in dark mode. The specimens SHALL use images of `data:` URLs.

#### Scenario: The states with a value

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Field row, asset list" (two items with images, one option), "Field row, asset list, saving", "Field row, asset list, not saved", and "Field row, asset list, disabled" (no change function, each control disabled)

#### Scenario: The states with no item

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Field row, asset list, empty" and "Field row, asset list, no value"

#### Scenario: The states of the thumbnails

- **WHEN** a person opens the components section
- **THEN** it shows the specimen "Field row, asset list, thumbnail states" with an item with no image, an item whose thumbnail is not shown, and an item whose thumbnail is loading

#### Scenario: The specimens of a list of assets

- **WHEN** a person opens the components section
- **THEN** the screenshot of the group `product` holds the seven specimens, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

### Requirement: The package request

The package request SHALL be a warning callout with the title `Add <name> to the <side>?`, a list of the terms `Version`, `Range`, `Size`, `Dependencies`, and `Install script`, the maker button `Allow` and the neutral button `Deny`, and an optional problem line. It SHALL take all its content as props and show each text as a string child.

#### Scenario: A package with no install script

- **WHEN** the request gets `simplex-noise`, the side `product`, the version `4.0.3`, the range `^4.0.0`, the size 108215, and 0 dependencies
- **THEN** it shows `Add simplex-noise to the product?`, `4.0.3`, `^4.0.0`, `108.2 kB`, `0`, `None in the package`, **Allow**, and **Deny**

### Requirement: The package request shows an install script and an unknown size

With `installScript`, the request SHALL show the badge `Install script` (warning) and the text `The workbench installs it with no install script, so it can fail.` Without `installScript`, the term `Install script` SHALL show `None in the package`. A size of `null` SHALL show `Unknown`. A size under 1000 bytes SHALL show `<n> bytes`, else kB or MB with one decimal (1000 as the base).

#### Scenario: An install script

- **WHEN** the request gets `installScript: true` and the size `null`
- **THEN** it shows `Unknown`, the badge `Install script`, and that text

### Requirement: The style guide shows the package request

The components section SHALL show, in light mode and in dark mode, the specimens "Package request", "Package request, install script", "Package request, answering", "Package request, refused", "Package request, not connected", "Wish turn, waiting for you", "Wish turn, waiting for you, narrow" (320 px, a long name that wraps), and "Wish turn, answered requests".

#### Scenario: The specimens of the package request

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the package request in light mode and in dark mode, and the axe check of the section finds no violation

### Requirement: The field row of a list of images

The control of an `image-list` field SHALL be an ordered list in the third column of the field row. Each item SHALL show the thumbnail, and beside it the candidate text and the notes. The mono label of the type SHALL be `IMAGE-LIST`. The row SHALL have the button `Clear`, the button of a long list above the limit, and no other control. No new token and no new component SHALL be added.

#### Scenario: The accessible names

- **WHEN** the row of the field `images` shows two items
- **THEN** the list has the accessible name `images`, each thumbnail is decorative, and the only control of the row is the button `Clear images`

### Requirement: The text of an item of a list of images

The candidate text SHALL be the label of the asset (`wishem/workbench/product-panel`) in `fg` and the short ID in the mono label style, or `no candidate` in `fg-muted`. The notes SHALL be a description list below the candidate text: each name in the mono label style and each value in `fg`, or `no notes` in `fg-muted`.

#### Scenario: An item with two notes

- **WHEN** an item has no candidate and the notes `{ "changed": 12, "dropped": "fills 40 %" }`
- **THEN** the item shows `no candidate` in `fg-muted`, and a description list with the names `changed` and `dropped` in the mono label style and the values `12` and `fills 40 %` in `fg`

#### Scenario: A narrow column

- **WHEN** the row is shown in the specimen "Field row, image list, narrow" of `Narrow.tsx`, a container 320 pixels wide, with a note whose value is longer than the column
- **THEN** the value wraps beside the thumbnail, the item number stays beside the thumbnail, the button `Clear` stays in view, and no part needs a horizontal scroll

#### Scenario: The keyboard

- **WHEN** the designer moves the focus with Tab through a row of 8 items or fewer
- **THEN** the focus goes to the button `Clear` and to no item

### Requirement: The style guide shows the field row of a list of images

The components section SHALL show the field row of a list of images in each state, in light mode and in dark mode. The specimens SHALL use images of `data:` URLs.

#### Scenario: The states with items

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Field row, image list" (two items: one with a candidate and no notes, one with no candidate and two notes), "Field row, image list, clearing" (the button disabled and `Saving`), "Field row, image list, not cleared" (the alert line), and "Field row, image list, disabled" (no clear function)

#### Scenario: The states with no item

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Field row, image list, empty" and "Field row, image list, no value"

#### Scenario: The states of the images

- **WHEN** a person opens the components section
- **THEN** it shows the specimen "Field row, image list, image states" with an item whose image is not shown and an item whose image is loading

#### Scenario: The specimens of a list of images

- **WHEN** a person opens the components section
- **THEN** the screenshot of the group `product` holds the seven specimens, the narrow specimen is in `Narrow.tsx`, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

### Requirement: The style guide shows the components of the secrets

The components section SHALL show the secret key form, the remove check of a secret, the secret list, the settings panel, and the row `Secrets` of the component type panel, each in light mode and in dark mode. They SHALL use the components of the catalog (`Panel`, `Field`, `TextInput`, `Button`, `Badge`, `Callout`, `Spinner`) and no raw colour, and SHALL add no token.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Secret key form", "Secret key form, refused", "Secret key form, saving", "Remove check of a secret", "Remove check of a secret, removing", "Settings panel", "Settings panel, empty", "Settings panel, loading", "Settings panel, error", "Settings panel, narrow", "Component type panel, needs a key", "Component type panel, key stored", "Component type panel, reading the store", and "Component type panel, store error"

#### Scenario: The roles

- **WHEN** a person looks at the specimens
- **THEN** `Save key` uses the maker role, `Remove` of the check uses the danger variant, `Stored` is a success badge, and `Needs a key` is a warning badge

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-secrets-light.png` and `components-secrets-dark.png` match the baselines, and the axe check of the section finds no violation

### Requirement: The view error

The catalog SHALL have `ViewError`, which shows that one view cannot be drawn. It SHALL be a `Callout` of the variant `danger` with the title `The view <file> cannot be drawn.` and the first line of the message, at most 300 characters. Its root SHALL have `role="group"` with its title as the accessible name, and SHALL have no live region and no control. It SHALL use only the tokens and the components of the catalog, and add no token.

#### Scenario: A view that throws

- **WHEN** `ViewError` gets the file `Note.tsx` and the message `The note is broken.`
- **THEN** it shows the title `The view Note.tsx cannot be drawn.` and the text `The note is broken.`, in a group with the accessible name `The view Note.tsx cannot be drawn.`

#### Scenario: A long message

- **WHEN** the message has two lines, and the first line has 400 characters
- **THEN** it shows the first 300 characters of the first line and `…`, and not the second line

#### Scenario: A narrow column

- **WHEN** `ViewError` with a long file name and a long word in the message is shown in a container 320 pixels wide
- **THEN** the text wraps, and no part needs a horizontal scroll

### Requirement: The style guide shows the view error

The components section SHALL show `ViewError` in a group `views`, in light mode and in dark mode, with the specimens "View error", "View error, long message", and "View error, narrow".

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-views-light.png` and `components-views-dark.png` match the baselines, and the axe check of the group finds no violation

### Requirement: The toolkit package

The general components of the catalog SHALL be in the package `@thrashplay/wishem-ui`, with the token values and the CSS of the workbench. Its one module entry SHALL export only these components, `TaskStatus`, and the types of their props. The page and the style guide SHALL import them from the package. A component that is a part of the page SHALL stay in the page package.

#### Scenario: The entry of the package

- **WHEN** a test reads the value exports of `@thrashplay/wishem-ui`
- **THEN** they are `Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Menu`, `Panel`, `Quote`, `Select`, `Spinner`, `Splitter`, `Table`, `TaskStatus`, `Tabs`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState`, and no other

#### Scenario: The style guide after the move

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** each screenshot that `main` has, other than the groups `tabs`, `wish-box`, `problems`, `packages`, `secrets`, `panels`, and `layout`, matches its baseline with no update, and the axe check of each group finds no violation

#### Scenario: The task status from the package

- **WHEN** a view of a project imports `TaskStatus` from `@thrashplay/wishem-ui`
- **THEN** the code check passes, and the page draws the component with the classes of the package

### Requirement: The control of a long list

Above the limit, the row of an `image-list` field, the list control of an `asset-list` field, and the asset list SHALL show one line above the items: the count text in `text-ui` and `fg-muted`, and the button `Show all <count>` or `Show the last 8` in the `quiet` variant of `Button`. The control SHALL use only the tokens and the components of the catalog. The line SHALL wrap in a container 320 pixels wide.

#### Scenario: The line of a long list

- **WHEN** the row of the field `images` holds 20 items
- **THEN** the line above the list shows `8 of 20 shown` and the quiet button `Show all 20`, and the list starts at the number 13

#### Scenario: A narrow column

- **WHEN** the row of a long list is shown in a container 320 pixels wide
- **THEN** the button of the long list and the button `Clear` stay in view, and no part needs a horizontal scroll

#### Scenario: The line of a long asset list

- **WHEN** the asset list gets 20 assets
- **THEN** the line below the header and above the items shows `8 of 20 shown` and the quiet button `Show all 20`, and the list shows the last 8 assets

### Requirement: The control of a long list with a keyboard and a screen reader

The button SHALL be a native button with `aria-expanded` (`false` for the last 8, `true` for all) and `aria-controls` that names the list. Its accessible name SHALL be its text and the label of the field, for example `Show all 20 images`. The list SHALL have the count text as its description. After an activation, the focus SHALL stay on the button. When the button goes away while it has the focus, the focus SHALL go to the button `Clear` of the row.

#### Scenario: Activation with the keyboard

- **WHEN** the button `Show all 20 images` has the focus and the designer presses Enter
- **THEN** the list shows 20 items, the button has the name `Show the last 8 images` and `aria-expanded="true"`, and the focus stays on it

#### Scenario: The Tab order

- **WHEN** the designer moves the focus with Tab through the row of a long list of images
- **THEN** the focus goes to the button of the long list, then to the button `Clear`, and to no item

#### Scenario: The button goes away

- **WHEN** the button `Show the last 8 images` has the focus, and a client of the link sets the value to 3 items
- **THEN** the row shows the 3 items and no button of a long list, and the focus is on the button `Clear images`

### Requirement: The style guide shows the control of a long list

The components section SHALL have the group `long-lists`, in light mode and in dark mode, with thirteen specimens of the control of a long list. The specimens SHALL use images of `data:` URLs.

#### Scenario: The specimens of a long list

- **WHEN** a person opens the components section
- **THEN** the screenshot of the group `long-lists` holds the thirteen specimens "Field row, image list, eight", "Field row, image list, nine", "Field row, image list, long", "Field row, image list, long, all shown" (10 items), "Field row, asset list, long", "Field row, asset list, long, all shown" (10 items), "Field row, asset list, long, disabled", "Field row, asset list, long, saving", "Field row, image list, long, narrow", "Field row, asset list, long, narrow", "Asset list, long" (20 assets), "Asset list, long, all shown" (10 assets), and "Asset list, long, narrow" (20 assets), axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

#### Scenario: The narrow specimens

- **WHEN** a test sets the viewport to 390 pixels wide
- **THEN** the two narrow specimens of a field row need no horizontal scroll, and the button of the long list and the button `Clear` of each are in view

#### Scenario: The narrow asset list

- **WHEN** a test sets the viewport to 390 pixels wide
- **THEN** the specimen "Asset list, long, narrow" needs no horizontal scroll, and its button `Show all 20` is in view

### Requirement: The long asset list with a keyboard and a screen reader

The button of the long asset list SHALL be a native button with `aria-expanded` (`false` for the last 8, `true` for all) and `aria-controls` that names the list. Its accessible name SHALL be its text and the word `assets`, for example `Show all 20 assets`. The list SHALL have the count text as its description. After an activation, the focus SHALL stay on the button. The list SHALL be one stop of the Tab order (see "The asset list with a keyboard").

#### Scenario: Activation with the keyboard

- **WHEN** the button `Show all 20 assets` has the focus and the designer presses Enter
- **THEN** the list shows 20 items, the button has the name `Show the last 8 assets` and `aria-expanded="true"`, and the focus stays on it

#### Scenario: The Tab order of the section

- **WHEN** the designer moves the focus with Tab through the assets section of the panel with 20 assets, no selected asset, and no import result
- **THEN** the focus goes to `Add image`, then to the button of the long list, then to the first shown option, and then out of the section

### Requirement: The task status

The package `@thrashplay/wishem-ui` SHALL have `TaskStatus`, which shows one `TaskView`. It SHALL show a badge for the status (Idle `neutral`, Working `info` with the spinner, Failed `danger`, Interrupted `warning`), the badge `Out of date` (`warning`) when `outOfDate` is `true`, the event when the status is not `idle`, the progress while it works, the error, and `Stop` while it works and `onStop` exists. It SHALL use only the tokens and the components of the catalog, and add no token.

#### Scenario: A working task

- **WHEN** `TaskStatus` gets a working task of `generate` with the progress `Asking the service` and an `onStop`
- **THEN** it shows the badge `Working` with the spinner, `generate · Asking the service`, and the button `Stop`

#### Scenario: A stopped task

- **WHEN** it gets a failed task with the error `The task was stopped.`
- **THEN** it shows the badge `Failed` and the text `The task was stopped.`, and no button `Stop`

#### Scenario: A stop that is refused

- **WHEN** the person presses `Stop`, and `onStop` gives a rejection
- **THEN** `Stop` shows the loading state until the outcome, and then the text `The task is not stopped.` with the text of the outcome, in the element with `role="status"`

#### Scenario: The refusal text goes

- **WHEN** the refusal text shows, and the status of the task changes or the person presses `Stop` again
- **THEN** the refusal text goes

#### Scenario: Reduced motion

- **WHEN** the browser has `prefers-reduced-motion: reduce`
- **THEN** the spinner of the badge `Working` does not turn

### Requirement: The task status with a keyboard and a screen reader

The badges, the error, and the outcome text of a refused stop of `TaskStatus` SHALL be in one element with `role="status"`. The progress and `Stop` SHALL be outside it. `Stop` SHALL have the accessible name `Stop the task <event>`, or `Stop the task` with no event, and SHALL work with Enter and Space. When the status stops being `working` while `Stop` has the focus, the focus SHALL move to the root element of `TaskStatus`.

#### Scenario: A stop with the keyboard

- **WHEN** the person moves the focus to `Stop` with Tab, presses Enter, and the status becomes `failed`
- **THEN** the focus is on the root element of `TaskStatus`, and the live region holds `Failed` and `The task was stopped.`

#### Scenario: A narrow column

- **WHEN** `TaskStatus` of a working task with a long progress is shown in a container 320 pixels wide
- **THEN** the text wraps, `Stop` stays in view, and no part needs a horizontal scroll

### Requirement: The style guide shows the task status and a view of a task

The components section SHALL have the group `tasks` with the specimens "Task status, idle", "Task status, working", "Task status, working with progress", "Task status, stopping", "Task status, stop refused", "Task status, failed", "Task status, stopped", "Task status, interrupted", "Task status, out of date", "Task status, out of date and failed", "Task status, no stop", "Task view, working", "Task view, failed", "Task view, out of date", and "Task view, narrow", in light mode and in dark mode.

#### Scenario: The view of a task

- **WHEN** a person opens the specimen "Task view, working"
- **THEN** it shows a React view drawn with `stubViewTools`, with a prompt, a thumbnail, the button `Generate`, and `TaskStatus` of a working task

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-tasks-light.png` and `components-tasks-dark.png` match the baselines, and the axe check of the group finds no violation

### Requirement: The task status shows a cycle

When `cycle` of the `TaskView` has one or more IDs, `TaskStatus` SHALL show the badge `Cycle` (`warning`) after the other badges, in its element with `role="status"`. When `error` is `null`, the same element SHALL also hold the line `A chain of tasks makes a cycle: <ids>`, with the text of `describeComponentCycle` of `@thrashplay/wishem-core`. When `error` has a value, `TaskStatus` SHALL show the error and no cycle line. It SHALL add no token.

#### Scenario: The target of a refused write

- **WHEN** `TaskStatus` gets an idle task with `error` `null` and `cycle` `["c_a1", "c_b2", "c_a1"]`
- **THEN** the live region holds the badges `Idle` and `Cycle`, and the text `A chain of tasks makes a cycle: c_a1 -> c_b2 -> c_a1`

#### Scenario: The task whose write was refused

- **WHEN** `TaskStatus` gets a failed task of `changed` with `cycle` `["c_a1", "c_b2", "c_a1"]` and the error `The write through the reference "next" enters a cycle: c_a1 -> c_b2 -> c_a1.`
- **THEN** the live region holds the badges `Failed` and `Cycle` and the error text one time, and no text `A chain of tasks makes a cycle`

#### Scenario: No cycle

- **WHEN** `TaskStatus` gets a task with `cycle` `null`, or with an empty `cycle`
- **THEN** it shows no badge `Cycle` and no cycle line

#### Scenario: A cycle and out of date

- **WHEN** `TaskStatus` gets an idle task with `outOfDate` `true` and a `cycle`
- **THEN** the badges are `Idle`, `Out of date`, and `Cycle`, in this order

#### Scenario: A long cycle in a narrow column

- **WHEN** `TaskStatus` of a task with a cycle of three full component IDs is shown in a container 320 pixels wide
- **THEN** the cycle line wraps, and no part needs a horizontal scroll

### Requirement: The style guide shows a cycle of tasks

The group `tasks` of the components section SHALL also have the specimens "Task status, cycle", "Task status, cycle and failed", and "Task status, cycle, narrow", in light mode and in dark mode. Each specimen SHALL import `TaskStatus` from `@thrashplay/wishem-ui`.

#### Scenario: The cycle specimens

- **WHEN** a person opens the specimen "Task status, cycle"
- **THEN** it shows the badges `Idle` and `Cycle` and the cycle line of three component IDs

#### Scenario: The screenshot and the axe check after the cycle specimens

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-tasks-light.png` and `components-tasks-dark.png` match the baselines, and the axe check of the group finds no violation

### Requirement: The inspector shows a waiting script with the callout

The inspector SHALL show a waiting script in each component group of its type with the catalog callout of the variant `warning` and the title `Script waits`, between the checkbox `Enabled` (or the callout `Script error`) and the first field row. The text SHALL wrap in the width of the inspector. The inspector SHALL add no new token and no new component for it.

#### Scenario: The callout in the group

- **WHEN** the inspector gets a wait for its second component group
- **THEN** that group shows the bar in `warning`, the title `Script waits` in bold in `warning-text`, and the text in `fg`, and the other groups show no callout

#### Scenario: A narrow viewport

- **WHEN** the inspector with a wait shows at a width of 390 pixels
- **THEN** the text of the callout wraps, and the page needs no horizontal scroll

### Requirement: The entity list marks the entity of a waiting script

An item of the entity list SHALL show the catalog badge of the variant `warning` with the text `Script waits` after the name of the entity, and after the badge `Script error`, when the item gets a wait. The badges SHALL stay on one line each, and the name SHALL take the rest of the width.

#### Scenario: The badge in the item

- **WHEN** the entity list gets a wait for its first item
- **THEN** the first item shows `SCRIPT WAITS` in `warning-text`, and the other items show no badge

### Requirement: The style guide shows a waiting script

The style guide SHALL show the specimens "Inspector, script waits" and "Entity list, script waits", in light and dark mode, at the full width and at a width of 390 pixels. The screenshot tests and the accessibility tests of the components section SHALL cover them.

#### Scenario: The specimens

- **WHEN** a person opens the components section of the style guide
- **THEN** it shows the inspector with the callout `Script waits` in the group of one component, and the entity list with the badge `Script waits` on one item, and the axe check of the section finds no violation in light or dark

### Requirement: The tabs with content after a label

An item of the tabs SHALL be able to show content after its label, inside the tab. The text of that content SHALL be a part of the accessible name of the tab.

#### Scenario: Counts after a label

- **WHEN** a screen reader reads the specimen "Tabs, content after a label", whose second tab has the label `Problems` and the badges `2 errors` and `1 warning`
- **THEN** the name of the second tab holds `Problems`, `2 errors`, and `1 warning`

### Requirement: The tabs with kept panels

With one panel for each item, the tabs component SHALL keep each panel mounted, SHALL hide each panel of a tab that is not selected, and each tab SHALL name its own panel with `aria-controls`.

#### Scenario: Kept panels

- **WHEN** a person types in a text field of the first panel of tabs with a panel for each item, selects the second tab, and selects the first tab again
- **THEN** the text field holds the text, each `tab` has `aria-controls` that names its own `tabpanel`, and only the `tabpanel` of the selected tab is not hidden

### Requirement: The table

The table component SHALL show a `table` with a name that the caller gives, one header cell for each column, and one row for each item, in the order that the caller gives. A header cell SHALL be `text-label` in `font-mono`, upper case, in `fg-muted`. A cell SHALL be `text-ui` in `fg`, with a bottom line in `line`. A long text SHALL wrap in its cell. The table SHALL use the tokens of the catalog and no raw colour.

#### Scenario: No item

- **WHEN** the caller gives no item and the empty text `No problems.`
- **THEN** the component shows `No problems.` and no `table`

#### Scenario: The states of the table

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Table", "Table, empty", "Table, long text", and "Table, narrow"

### Requirement: The table with a keyboard and a screen reader

The table SHALL be in a region with the name of the table that scrolls across when the table is wider than its container. The region SHALL take the focus, so that a person can scroll it with the keys. A screen reader SHALL find a `table` with its name, the column headers, and the rows.

#### Scenario: A narrow table

- **WHEN** the specimen "Table, narrow" is 320 pixels wide, and a person moves the focus to its region and presses Right
- **THEN** the region scrolls to the right, and the axe check finds no violation

### Requirement: The problems panel

The problems panel SHALL show the problems of the product as rows of the table (see `wishem/workbench/problems-panel`). The severity SHALL be a badge: `Error` in the danger role, `Warning` in the warning role, and `Message` in the info role. The file and the line SHALL be in `font-mono`. The panel and the count badges of its tab SHALL use the tokens and the components of the catalog, and SHALL add no token.

#### Scenario: The states of the problems panel

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Problems, none", "Problems, each severity", "Problems, long message", "Problems, no line and no thing", "Problems, more than the limit", "Dock, problems tab", and "Dock, narrow"

### Requirement: The style guide shows the table and the problems panel

The style guide SHALL have the groups `tables` and `problems`. Each group SHALL have a screenshot test in light mode and in dark mode, and an axe check with no violation.

#### Scenario: The states of the table

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Table", "Table, empty", "Table, long text", and "Table, narrow"

#### Scenario: The screenshots of the new groups

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-tables-light.png`, `components-tables-dark.png`, `components-problems-light.png`, and `components-problems-dark.png` match the baselines, and the axe check of each group finds no violation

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
- **THEN** the group `menu` shows its four specimens in light and in dark, the three open menus of the group show at the same time, and a person can scroll the page

#### Scenario: Try the menu

- **WHEN** a person focuses the target of "Menu, try it", presses Shift+F10, and chooses `Remove`
- **THEN** the line of the specimen shows `Last choice: Remove`, and the target has the focus

### Requirement: The selected asset item

The selected item of the asset list SHALL have `aria-selected="true"`, a bar in `accent` at its start edge, and its label in `accent-text`. Each other item SHALL have `aria-selected="false"` and a transparent bar. An item SHALL show `ground` on hover, and the option with the focus SHALL show a focus ring in `accent`.

#### Scenario: The selected item

- **WHEN** the asset list shows three assets and the second one is selected
- **THEN** only the second option has `aria-selected="true"`, and its label has the color of `accent-text`

### Requirement: The large thumbnail

The thumbnail with the size `large` SHALL be a square of 128 pixels. It SHALL have the same colors, states, texts, and rules as the thumbnail of 48 pixels.

#### Scenario: A large thumbnail

- **WHEN** the thumbnail with the size `large` gets an image of 2 by 2 pixels
- **THEN** the square is 128 pixels wide, and the image fills it with no smoothing

#### Scenario: No image

- **WHEN** the thumbnail with the size `large` gets no hash
- **THEN** it shows the mono text `no image` in `fg-muted` in the square of 128 pixels

### Requirement: The asset list with a keyboard

The asset list SHALL have one option in the Tab order: the selected option when it is shown, else the option that last had the focus when it is shown, else the first shown option. Down and Up SHALL move the focus to the next and the previous shown option, and SHALL stop at the ends. Home and End SHALL move the focus to the first and the last shown option. Enter and Space SHALL select the option with the focus, except an option with `aria-disabled="true"`. A move of the focus SHALL NOT select.

#### Scenario: Arrow keys and Enter

- **WHEN** the first of three options has the focus, and the designer presses Down two times and then Enter
- **THEN** the focus is on the third option, and the list calls its select function one time with the ID of the third asset

#### Scenario: The ends of the list

- **WHEN** the last option has the focus, and the designer presses Down, then Home
- **THEN** the focus stays on the last option after Down, and goes to the first option after Home

#### Scenario: The focused option goes away

- **WHEN** an option has the focus, and its asset goes out of the shown items
- **THEN** the focus goes to the option of the Tab order, or to the list when no option is shown

#### Scenario: Enter on a run-only option

- **WHEN** an option with `aria-disabled="true"` has the focus, and the designer presses Enter or Space
- **THEN** the list does not call its select function

### Requirement: The header of the asset inspector

The inspector of an asset SHALL show the label of the asset as a heading, the full ID as a mono label in `fg-muted`, and below them the header: the large thumbnail and a list of the terms `Media type`, `Size`, and `Uses` as mono labels in `fg-muted`, each with its value in `fg` UI text. At a width of 390 pixels the list SHALL go below the picture. The check box `Enabled` of the asset and the groups of its components SHALL follow the header, as for an entity.

#### Scenario: The header of an image asset

- **WHEN** the inspector gets an asset with a PNG of 2 by 2 pixels and one use
- **THEN** it shows the large thumbnail, `Media type` `image/png`, `Size` `2 × 2 px`, and `Uses` `1 use`

#### Scenario: A narrow viewport

- **WHEN** the inspector of an asset is shown in a viewport 390 pixels wide
- **THEN** the list of the header is below the picture, and no part needs a horizontal scroll

### Requirement: The style guide shows the asset selection and the asset inspector

The components section SHALL show, in light mode and in dark mode, the specimens "Thumbnail, large" in each state, "Asset list, selected", "Asset list, selected, focus", "Inspector, an asset", "Inspector, an asset, no image", and "Product panel, asset selected". The specimens SHALL use images of `data:` URLs. The screenshot tests and the accessibility tests of the components section SHALL cover them, at the full width and at a width of 390 pixels.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows each specimen, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

#### Scenario: The selected row and the focus ring

- **WHEN** a person looks at "Asset list, selected, focus"
- **THEN** the selected option shows the bar in `accent`, and a different option shows the focus ring in `accent`

### Requirement: The stage frame shows the focus look in each mode

The stage frame SHALL show the focus look while the focus is on the frame or on an element of its picture, with `takesKeys` and with none. The look SHALL NOT change the size of the frame.

#### Scenario: The focus in the picture

- **WHEN** a stage frame that does not take the keys holds a button of the picture, and the button has the focus
- **THEN** the frame shows the focus look, and the frame has the same size as before

### Requirement: The panel folds

When the caller gives `onFold`, the header of the panel SHALL start with a quiet button with `aria-expanded` and the name `Fold <title>` (open) or `Open <title>` (folded). A folded panel SHALL show only its header. Its body and its footer SHALL stay mounted and hidden.

#### Scenario: A folded panel

- **WHEN** a panel gets the title `Packages`, `folded` true, and `onFold`
- **THEN** it shows the header with the button `Open Packages` (`aria-expanded` false) and the title, and no body and no footer; a click on the button calls `onFold` with false

### Requirement: The splitter

The splitter SHALL be a focusable `separator` (`tabindex` 0) with the name, `aria-orientation`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and `aria-valuetext` `<value> pixels` that the caller gives. It SHALL be a hit area of 8 pixels across, with a line of 1 pixel in `line` at its center. Under the pointer and during a drag, the line SHALL be `accent-text`, with the resize pointer of its orientation. Its focus ring SHALL be the ring of a button.

#### Scenario: The states of the splitter

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Splitter, vertical", "Splitter, horizontal", "Splitter, hover", and "Splitter, focus"

### Requirement: The splitter moves

A drag SHALL change the value by the distance of the pointer. The arrow keys of the axis of the splitter SHALL change the value by 16, and by 64 with Shift. Home SHALL give the least value, and End the largest value. A double click and Enter SHALL call the reset of the caller. Each value SHALL be in the range of the caller.

#### Scenario: The keys of the splitter

- **WHEN** a vertical splitter has the value 400, the range 320 to 900, and the focus, and the person presses ArrowRight, then Shift+ArrowLeft, then End
- **THEN** the caller gets 416, then 352, then 900

#### Scenario: A drag past the range

- **WHEN** a person drags a vertical splitter with the value 400 and the range 320 to 900 by 200 pixels to the left
- **THEN** the caller gets 320

### Requirement: The style guide shows the layout controls

The components section SHALL show, in light mode and in dark mode, the specimens "Panel, folded", "Dock, folded", "Dock, folded with problems", "Dock, set height", "Dock handle", "Run area handle", "Larger stage, pressed", "Stage controls", and "Stage controls, outline off".

#### Scenario: The specimens of the layout controls

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the layout controls in light mode and in dark mode, and the axe check of the section finds no violation

### Requirement: The structure controls of the entity list

The entity list SHALL show the maker button `Create entity` at the end of its header, after the count, and below the zero state when it has no item. A refusal SHALL show as a line in `danger-text` with the role `alert` below the button.

#### Scenario: The zero state with the button

- **WHEN** the entity list gets no item and a create function
- **THEN** it shows the label `Entities`, the text `No entities yet.`, and the enabled maker button `Create entity`

### Requirement: The structure controls of the inspector

The inspector SHALL show the quiet button `Remove entity` at the end of the heading line, the quiet button `Remove` at the end of the legend line of each group, and, after the last group, the row `Add component`: a field with the label `Component type` that holds a select, and the neutral button `Add component`. With no component type, the row SHALL show `The model has no component types.` in `fg-muted`. A refusal SHALL show as a line in `danger-text` with the role `alert`.

#### Scenario: The inspector with two groups

- **WHEN** the inspector gets an entity with the components `Counter` and `Color`
- **THEN** it shows `Remove entity` on the heading line, one `Remove` on the legend line of each group, and the row `Add component` after the group `Color`

### Requirement: The structure controls in a narrow viewport

Below a viewport width of 768 pixels, a button of the list header or of a heading line that does not fit SHALL go to the next line, and the row `Add component` SHALL put its button below the select.

#### Scenario: A narrow inspector

- **WHEN** the inspector with two groups and the row `Add component` is shown in a viewport 390 pixels wide
- **THEN** each `Remove` is visible, the button `Add component` is below the select, and the inspector needs no horizontal scroll

### Requirement: The remove check

The remove check SHALL be a warning callout with the question, the line of the values, the list of the fields that the removal leaves not valid, and the list of the fields that block the removal as quiet buttons. With a blocking field, it SHALL show only the neutral button `Cancel`, else `Cancel` and the danger button `Remove`. Escape in the check SHALL call its cancel function. Long names SHALL wrap, with no horizontal scroll at 390 pixels.

#### Scenario: Values and a field that is not valid after the removal

- **WHEN** the check gets a component with 2 values and one `component` value of the workbench that names it
- **THEN** it shows the question, `It loses 2 values.`, one field line that ends with `(Workbench)`, `Cancel`, and `Remove` in the danger variant

#### Scenario: A blocking field

- **WHEN** the check gets an entity that the field `to` of `Link` names
- **THEN** it shows the quiet button `to of Link · <short ID>` with that text as its accessible name, and `Cancel` only

### Requirement: The states of the remove check

While the removal waits, `Remove` of the check SHALL show its loading state. A refusal SHALL show as a line in `danger-text` with the role `alert` above the buttons.

#### Scenario: A refusal

- **WHEN** the check gets the error text `No entity has the ID "e_00000000-0000-4000-8000-000000000000"`
- **THEN** it shows that text in an element with the role `alert`, above `Cancel` and `Remove`

### Requirement: The style guide shows the structure controls

The style guide SHALL have the group `structure`, with a screenshot in each theme and an axe check. Its specimens SHALL be the list header and the zero state with `Create entity`; the row `Add component` with types, with no type, with no input port, while it waits, and with a refusal; the inspector with the remove buttons; the check with values, with a field that it breaks, with a blocking field, while it waits, and with a refusal; and the inspector and the check at 390 pixels.

#### Scenario: The group in each theme

- **WHEN** the style guide test opens the group `structure` in the light theme and in the dark theme
- **THEN** the screenshot of each theme matches its baseline, and axe finds no violation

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

### Requirement: The style guide shows the rows of the views

The group `problems` of the style guide SHALL have the specimen "Problems, views": a `warning` of a refused view file, an `error` of a view file with a line and a column and no thing, and an `error` with the thing `View Count · Counter`. The screenshot tests of the group `problems` SHALL cover it in light mode and in dark mode, with an axe check with no violation.

#### Scenario: The rows of the views

- **WHEN** a person opens the components section
- **THEN** the group `problems` shows the specimen "Problems, views" in light mode and in dark mode

### Requirement: The undo bar

The undo bar SHALL be a section with the label `Changes`, a bottom border, the neutral buttons `Undo` and `Redo`, and a line in `fg-muted`. A button with a label SHALL read `Undo: <label>` or `Redo: <label>` and be enabled; with no label it SHALL read `Undo` or `Redo` and be disabled. With no undo label, the line SHALL be the note, or `No change to undo.`. It SHALL take all its content as props.

#### Scenario: The states of the specimen

- **WHEN** a person opens the components section of the style guide in light and in dark
- **THEN** the specimens "Undo bar" show both steps, an undo step only, a redo step only, no step, a limit, `A wish runs.`, `Not connected.`, busy, a done line, and a refusal line, and axe finds no violation

### Requirement: The other states of the undo bar

With a reason to disable, the line SHALL be the reason and both buttons SHALL be disabled. While busy, the pressed button SHALL show its loading state and the other button SHALL be disabled. A done line SHALL show below in `fg-muted`, and a refusal line in `danger-text`. The lines SHALL be in a polite live region. `Undo` SHALL have `aria-keyshortcuts` `Control+Z`, and `Redo` SHALL have `Control+Shift+Z Control+Y`. Below 640 px the buttons and the line SHALL wrap.

#### Scenario: A long list of items

- **WHEN** the undo bar gets two labels of 40 characters in a narrow page
- **THEN** the buttons and the line wrap, and nothing scrolls sideways

### Requirement: The style guide shows the edit controls of a component type

The components section SHALL show the edit controls of the component type panel and the section `Component types` of the product panel in each state, in light mode and in dark mode. They SHALL use the catalog components `Button`, `Callout`, `Field`, `TextInput`, and `Select`, no raw colour, and no new token.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** the group `type-panel` also shows "Component type panel, fields", "Component type panel, add field", "Component type panel, add bytes field", "Component type panel, add asset field", "Component type panel, add field error", "Component type panel, rename field", "Component type panel, remove field check", "Component type panel, rename type", "Component type panel, remove type check", "Component type panel, remove type refused", "Component type panel, saving", and "Component type panel, edit disabled", and the group `product` also shows "Component types", "Component types, new type form", "Component types, label error", "Component types, creating", and "Component types, disabled"

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots of the groups `type-panel` and `product` in both themes match the baselines, and the axe check of the section finds no violation

### Requirement: The roles of the edit controls

`Add field`, `Add`, `Create`, `New component type`, and `Save` SHALL use the maker role. `Remove` of a check SHALL use the danger variant. A check SHALL be a warning `Callout`, and a refused removal of a type a danger `Callout`.

#### Scenario: The roles

- **WHEN** a person looks at the specimens
- **THEN** `Add field` uses the maker role, `Remove` of the check "Component type panel, remove field check" uses the danger variant, and "Component type panel, remove type refused" is a danger callout

### Requirement: The pixel view

The pixel view SHALL show the label `Pixel view`, the size text, and the column and row numbers as mono labels in `fg-muted`. The grid SHALL be on `ground` with a border in `line`, and the lines between the pixels SHALL be in `control-border`. The image SHALL be decorative for a screen reader, and the browser SHALL NOT start a drag of it.

#### Scenario: The grid of a 2 by 2 image

- **WHEN** the pixel view gets an image of 2 by 2 pixels and a grid area of 400 pixels
- **THEN** it shows a grid of 64 by 64 pixels with no smoothing, one line between the columns and one between the rows in `control-border`, and the numbers `0` and `1` above and at the start

#### Scenario: The name for a screen reader

- **WHEN** a screen reader reads the pixel view of an image of 48 by 48 pixels
- **THEN** it reads `Pixel view` and `48 × 48 px`, and it reads no text for the image

#### Scenario: A narrow viewport

- **WHEN** the pixel view of an image of 48 by 48 pixels is shown in a viewport 390 pixels wide
- **THEN** the grid and its numbers are in the width of the viewport, and no part needs a horizontal scroll

### Requirement: The states of the pixel view look

The states of the pixel view SHALL be loading, shown, no image, not shown, size unknown, and too large. Loading SHALL show the grid box at its size with no visible image. Each other state with no grid SHALL show its text as UI text in `fg-muted`, below the label row.

#### Scenario: The text of a state

- **WHEN** the pixel view gets no hash
- **THEN** it shows the label row `Pixel view` and the UI text `no image` in `fg-muted`, and no grid box

### Requirement: The style guide shows the pixel view

The components section SHALL show, in light mode and in dark mode, the specimens "Pixel view" (48 by 48 pixels), "Pixel view, two pixels", "Pixel view, large image", "Pixel view, no image", "Pixel view, not shown", "Pixel view, size unknown", and "Pixel view, narrow" (a column of at most 358 pixels), with images of `data:` URLs. The screenshot and accessibility tests of the section SHALL cover them, at the full width and at 390 pixels.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows each specimen, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

#### Scenario: The numbers of the 48 by 48 specimen

- **WHEN** a person looks at "Pixel view, narrow"
- **THEN** the first column number is `0`, the last column number is `47`, and the specimen needs no horizontal scroll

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

### Requirement: The menu button

The catalog SHALL have a menu button: a button with a label that opens a menu of actions below it. The menu SHALL have the look of the menu of the catalog. Each item SHALL be data: an ID, a label, an optional disabled mark, an optional shortcut text, and an optional link. The menu button SHALL report the ID of a chosen item that is not a link. A disabled item SHALL be dimmed, and a person SHALL NOT be able to choose it. The menu SHALL be drawn in the theme scope of the button.

#### Scenario: A person chooses an item with the pointer

- **WHEN** a person clicks the button `Project` and then the item `Build`
- **THEN** the menu closes, and the caller gets `build`

#### Scenario: A link item

- **WHEN** an item has a link, and a person chooses it
- **THEN** the web browser opens the link, and the caller gets no ID

### Requirement: The menu button with a keyboard

A person SHALL reach the button with Tab. Enter, Space, or Down Arrow SHALL open the menu and highlight the first item that is not disabled. Up Arrow, Down Arrow, Home, and End SHALL move the highlight, and SHALL skip a disabled item. Enter SHALL choose the highlighted item. Escape SHALL close the menu with no choice. After a close, the button SHALL have the focus. The menu SHALL have the role `menu` with the name of the label, and each item the role `menuitem`.

#### Scenario: Keyboard only

- **WHEN** a person presses Tab until `Project` has the focus, presses Enter, presses Down Arrow, and presses Escape
- **THEN** the menu opens with the first item highlighted, the highlight moves, the menu closes, and `Project` has the focus

### Requirement: The app bar shows the project name

When the app bar gets a project name, it SHALL show the name after the title, with a separator, in the mono typeface. A long name SHALL truncate before the title. With no project name, the app bar SHALL be as before.

#### Scenario: The project my-game

- **WHEN** the app bar gets the title `Wishem` and the project `my-game`
- **THEN** it shows `wishem.`, then `/`, then `my-game`

### Requirement: The app bar has the build control

When the app bar gets a build function, it SHALL have a menu button `Project` with the item `Build`. When it also gets a guide link, the menu SHALL have the link item `Guide`. While a build runs, the app bar SHALL show a spinner and `Building` as a status, and `Build` SHALL be disabled. At the end, a line under the bar SHALL show `Built: <folder>` as a status, or `The build failed.` and the lines of the failure as an alert. No line SHALL hold an absolute path.

#### Scenario: A build runs

- **WHEN** the app bar gets the build state `running`
- **THEN** it shows `Building`, and the item `Build` is disabled

#### Scenario: A build passed

- **WHEN** the app bar gets the build state `done` with the folder `build/my-game`
- **THEN** the line under the bar shows `Built: build/my-game`

#### Scenario: A build failed

- **WHEN** the app bar gets the build state `failed` with two lines
- **THEN** an alert under the bar shows `The build failed.` and the two lines

### Requirement: The style guide shows the menu button and the build control

The style guide SHALL have the group `menu-button` (the button closed, open, and to try) and the group `app-bar` (the app bar with the project name, with a long name, with the menu open, with a build that runs, with a build that passed, and with a build that failed), in light and dark. Each group SHALL have a screenshot test and an axe test in each theme.

#### Scenario: The groups pass

- **WHEN** the style guide tests run for `menu-button` and `app-bar`
- **THEN** the screenshots match in light and dark, and axe finds no violation

### Requirement: The app bar has the export control

With an export handler, the menu `Project` of the app bar SHALL have the item `Export to Windows` after `Build`. The item SHALL be disabled while an export runs. While an export runs, the bar SHALL show a spinner and `Exporting` with the step text, with the role `status`. The marks of a build and of an export SHALL show at the same time when both run.

#### Scenario: The menu

- **WHEN** a person opens the menu `Project` of a workbench with a project
- **THEN** the menu has `Build` and `Export to Windows`

#### Scenario: An export runs

- **WHEN** an export is in the step `electron`
- **THEN** the bar shows `Exporting` and `Getting Electron` with the role `status`, and `Export to Windows` is disabled

### Requirement: The step text of an export

The step `build` SHALL show `Building the game`, the step `electron` SHALL show `Getting Electron`, and the step `zip` SHALL show `Writing the zip`.

#### Scenario: The step zip

- **WHEN** an export is in the step `zip`
- **THEN** the bar shows `Writing the zip`

### Requirement: The result of an export

A done export SHALL show the line `Exported: <file>` with the role `status`, and a link `Download` to `/@wishem/export/download` with the attribute `download`. A failed export SHALL show an alert with `The export failed.` and the lines in a preformatted block. A new export SHALL hide the result of the last export. The result of a build and the result of an export SHALL show as two lines.

#### Scenario: A done export

- **WHEN** the export is done with `build/my-game-windows.zip`
- **THEN** the bar shows `Exported: build/my-game-windows.zip` and a link `Download`

#### Scenario: A failed export

- **WHEN** the export failed with two lines
- **THEN** the bar shows an alert with `The export failed.` and the two lines

### Requirement: The style guide shows the export control

The style guide group `app-bar` SHALL show "App bar, menu with export", "App bar, exporting", "App bar, exported", "App bar, export failed", and "App bar, building and exporting", with screenshot tests and axe tests in the light and the dark theme.

#### Scenario: The specimens

- **WHEN** the screenshot tests of the group `app-bar` run in the light and the dark theme
- **THEN** each of the five specimens matches its baseline, and axe finds no violation

### Requirement: The style guide shows the field row of a list of components

The style guide SHALL show the field row of a `component-list` field in each state: empty, three items, an item with no target, and twelve items, each in light and in dark, and at a viewport 390 pixels wide. The row SHALL use design tokens only.

#### Scenario: The specimens

- **WHEN** a person opens the components section of the style guide
- **THEN** the four states of the row show, and the axe test of the specimen file passes for each

### Requirement: The style guide shows the components of the asset view

The style guide SHALL show `ImageTabPanel` with `ImageTabHead`, the image tab of the tab list, `ResultPanel` with `AssetSize`, `StageList` with `StageRow`, `StagePanel`, `StagePictures`, `AddStepMenu`, `AddImageMenu`, and `NewImageDialog`, each in each state of the table "States" of the design of `2333-image-asset-view`, in light and dark. Each specimen SHALL be in the accessibility test of its file.

#### Scenario: The states of a stage row

- **WHEN** a person opens the specimens of `StageRow`
- **THEN** the rows idle, selected, working, out of date, failed, off, and the row `Result` show, each in light and in dark

#### Scenario: A narrow specimen

- **WHEN** a person opens the specimens of `ImageTabPanel`
- **THEN** one specimen has a width of 320 pixels, with the list of the stages above the panel

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the specimens runs
- **THEN** it finds no violation in a specimen of the image tab

### Requirement: The style guide shows the components of the generate stage

The style guide SHALL show `ReferenceList`, `ReferencePicker`, `PictureOrigin`, `CostLine`, and the view `Generate`, each in each state of the table of the section "UI" of the design of `2335-generate-stage`, in light and dark. Each specimen SHALL be in the accessibility test of its file.

#### Scenario: The states of the reference list

- **WHEN** a person opens the specimens of `ReferenceList`
- **THEN** the states empty, two references, a name that is not unique, an asset that is gone, four references, saving, not saved, and disabled show

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the specimens runs
- **THEN** it finds no violation in a specimen of the generate stage

### Requirement: The style guide shows the components of the history

The style guide SHALL show `EarlierStates`, `PictureMenu`, the confirm dialog, and the badge `Picked` of `StagePictures`, each in each state of the table of the section "UI" of the design of `2336-image-history`, in light and dark, and one specimen of `EarlierStates` at 320 pixels of width. Each specimen SHALL be in the accessibility test of its file.

#### Scenario: The states of the section

- **WHEN** a person opens the specimens of `EarlierStates`
- **THEN** the states loading, ready, empty, error, bytes missing, restoring, not restored, and disabled show

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the specimens runs
- **THEN** it finds no violation in a specimen of the history

### Requirement: The table with selectable rows

When the caller gives a selection, the table SHALL be a grid with `aria-readonly`, each row SHALL have `aria-selected`, and the rows SHALL take the focus in place of the region: one row in the focus order, Up, Down, Home, and End to move the focus, and Enter, Space, or a click to activate a row. Left and Right SHALL scroll the region.

#### Scenario: The rows of the specimen

- **WHEN** a person opens the components section
- **THEN** the specimen "Table, selectable" is a grid whose rows have `aria-selected`, and Down moves the focus to the next row

### Requirement: The look of a selectable row

The selected row of a selectable table SHALL have the surface `ground` and a start border of 2 pixels in `accent`. A row with the focus SHALL show the focus outline in `accent`. The table SHALL add no token.

#### Scenario: The states of a selectable table

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimen "Table, selectable" with a selected row and a row with the focus ring, and the axe check finds no violation

### Requirement: The marks of a problem

The mark of a code line SHALL be a `mark` element with the surface `surface` and a start border of 2 pixels in the text role of the severity (`danger-text`, `warning-text`, `info-text`). The mark of a component, a field, or an asset SHALL be an outline of 2 pixels in the same role. The mark of an entity and of the tab `Code` SHALL be a badge: `Error` (`danger`) or `Warning` (`warning`). The marks SHALL add no token.

#### Scenario: The states of the marks

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Problems, selected row with a place", "Problems, selected row with no place", "Problems, thing not on the page", "Code, marked line", "Code, line not in the file", "Code, files of a type", "Entity list, problem marks", and "Inspector, marked field"

### Requirement: The toggle button

The toggle button SHALL be a `button` with `aria-pressed`. A click, Enter, or Space SHALL report the other state. It SHALL have the look of the neutral button; not pressed, its text SHALL be `fg-muted`; pressed, it SHALL have the surface `ground`, the border `accent`, the text `fg`, and a check mark before the label that is hidden from a screen reader. A count SHALL show after the label in `font-mono` and SHALL be a part of the name. It SHALL add no token.

#### Scenario: The states of the toggle button

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimen "Toggle button" with a button not pressed, pressed, with a count, with the focus ring, and disabled, and the axe check finds no violation

### Requirement: The sort header of the table

When the caller gives a sort, the header cell of each sortable column SHALL hold a button with the header text, and a click, Enter, or Space SHALL report the column. The header cell of the sorted column SHALL have `aria-sort` and show the arrow of the direction; no other header cell SHALL have `aria-sort`. The table SHALL keep the order of the rows of the caller, and SHALL add no token.

#### Scenario: The states of a sortable table

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimen "Table, sortable" with a column sorted ascending, a column sorted descending, and a header with the focus ring, and the axe check finds no violation

### Requirement: The filter bar of the problems panel

The filter bar SHALL be a group with the name `Filters` that holds the severity toggle buttons with their counts, the text box `Filter problems`, and the toggle button `Selected entity only`, in one row that wraps on a narrow width. The shown line SHALL be `text-small` in `fg-muted`. The bar SHALL use the components of the catalog and SHALL add no token.

#### Scenario: The states of the filter bar

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Problems, filters at the start", "Problems, a filter on", "Problems, no matching row", "Problems, no selected entity", and "Problems, sorted by file", and the axe check finds no violation

### Requirement: The look of the code editor

The code editor SHALL use the mono typeface and only these tokens: the text `fg`, the surface `ground`, the marked line and the tooltip `surface`, the line numbers and comments `fg-muted`, the border and the selection `line`, the focus outline `accent`, keywords `accent-text`, strings `spirit-text`, numbers and literals `info-text`, and the problem marks `danger-text`, `warning-text`, and `info-text`. The editor SHALL add no token.

#### Scenario: The colors in dark mode

- **WHEN** a person opens the specimen "Code editor, a file" in dark mode
- **THEN** each color of the editor comes from a token of the dark theme

### Requirement: The marks of the code editor

A problem line SHALL have a start border of 2 pixels and a wavy underline of the range in `danger-text` (error) or `warning-text` (warning). The marked line of a go-to SHALL have the look of "The marks of a problem". The badge `Not saved` SHALL be a `warning` badge.

#### Scenario: A problem line

- **WHEN** a person opens the specimen "Code editor, problem line"
- **THEN** the line has the start border and the underline in `danger-text`

### Requirement: The style guide shows the code editor

The components section SHALL show the specimens "Code editor, no file", "Code editor, a file", "Code editor, not saved", "Code editor, problem line", "Code editor, saved with problems", "Code editor, changed outside", and "Code editor, leave check", in light mode and in dark mode, with screenshot tests and the axe check.

#### Scenario: The states of the editor

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the code editor in light mode and in dark mode, and the axe check finds no violation

### Requirement: The asset list shows a run-only item

The asset list SHALL show the badge `Added in run` (variant `info`) in the item of a run-only asset, and the option of that item SHALL have `aria-disabled="true"`.

#### Scenario: A run-only asset

- **WHEN** the list gets an asset with the field `runOnly`
- **THEN** its item shows the badge `Added in run`, and the option has `aria-disabled="true"`

### Requirement: The style guide shows the run-only asset

The style guide SHALL show the specimens `Asset list, run-only item` and `Asset list, run-only item, disabled`, and the specimen `Product panel, running` SHALL show one run-only asset, each in light and dark.

#### Scenario: The specimens

- **WHEN** the style guide shows the asset components
- **THEN** it shows these specimens, and the axe test of each has no violation

### Requirement: The style guide shows the list of the component types

The style guide SHALL show the list of the component types in these states: no type, types with the badges `Script` and `View` and types with no badge, and the group `No component type`, each in light and dark, with the screenshot tests and the axe tests of the style guide. The list SHALL use the tokens and the components of the catalog, with no new token.

#### Scenario: The specimens of the list

- **WHEN** the screenshot test opens the group `product` of the style guide
- **THEN** it shows the specimens "Component type list, no type", "Component type list", and "Component type list, no component type", and axe finds no violation

#### Scenario: The marks in the specimen

- **WHEN** the specimen "Component type list" shows
- **THEN** one row shows the badges `Script` and `View`, one row shows only `View`, and one row shows no badge

### Requirement: The stage frame shows the outline of the selected entity

When the stage frame gets an entity ID to outline, it SHALL draw one ring around the box of each marked picture of that entity: a 2-pixel line in `accent-text` with a 2-pixel gap in `ground` between the box and the line. The rings SHALL be in a layer above the picture that is hidden from a screen reader and takes no press of the pointer. The layer SHALL NOT change the size of the frame or of the picture. The stage frame SHALL add no token.

#### Scenario: Two rings

- **WHEN** the stage frame gets a picture with two marked pictures of the entity `e_player` and one of `e_coin`, and the outline `e_player`
- **THEN** it shows two rings, each around one picture of `e_player`, and the frame and the picture have the same size as with no outline

#### Scenario: A scaled picture

- **WHEN** the stage frame scales the picture down, and it gets an outline
- **THEN** each ring is around the scaled box of its picture

### Requirement: The stage controls

The stage controls SHALL be one row above the run bar: the button `Larger stage` when the page is wide, the toggle button `Selection outline`, and the hint `Alt+click selects an entity.` in `text-small` and `fg-muted`. The row SHALL wrap on a narrow width. The row SHALL use the components of the catalog and SHALL add no token.

#### Scenario: A narrow page

- **WHEN** the page is 800 pixels wide
- **THEN** the row shows `Selection outline` and the hint, and no `Larger stage`

### Requirement: The look of the controls of new code

`New script` and `New view` SHALL be `Button` components of the `maker` variant in one row that wraps. The question for a name SHALL be a `Field` with a `TextInput` and the error line of the field, with `Create` (`maker`) and `Cancel`. The prop map message SHALL be a `Callout` of the variant `info` with `Add to the prop map` (`maker`). The status line SHALL be `text-small` in `fg`. The controls SHALL use no raw colour and SHALL add no token and no component.

#### Scenario: The colors in dark mode

- **WHEN** a person opens the specimen "New code, no file" in dark mode
- **THEN** each color of the controls comes from a token of the dark theme

### Requirement: The style guide shows the controls of new code

The group `type-panel` of the components section SHALL show the specimens "New code, no file", "New code, no view", "New code, name in use", "New code, making", "New code, not made", "Prop map, missing fields", "Prop map, adding", and "Prop map, not added", in light mode and in dark mode, with screenshot tests and the axe check.

#### Scenario: The states of the controls

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of new code and of the prop map in light mode and in dark mode, and the axe check finds no violation

### Requirement: The message of a product model that is not correct

The message of a product model that is not correct SHALL be a region with the name `Product model` on `surface`, across the two columns of the product panel, with the padding of the panel. It SHALL hold the callout of the variant `danger` and below it the button `Show problems` of the variant `neutral`. It SHALL follow the width of its container.

#### Scenario: A narrow viewport

- **WHEN** the message is shown in a viewport 320 pixels wide
- **THEN** the text of the callout wraps, the button is below it, and the page has no horizontal scroll bar

### Requirement: The run bar shows the reason of a disabled Run

The run bar SHALL be able to get a reason. With a reason, `Run` SHALL be disabled, and the run bar SHALL show the reason as UI text in `fg-muted` below the toolbar, with no role `alert`. `Run` SHALL have the reason as its accessible description.

#### Scenario: A reason

- **WHEN** the run bar gets the status `Stopped` and the reason `Run is not available: the model of the product on the disk is not correct.`
- **THEN** `Run` is disabled, the line shows in `fg-muted`, and the accessible description of `Run` is that line

### Requirement: The style guide shows a product model that is not correct

The components section of the style guide SHALL show the specimens "Product panel, model not correct" and "Run bar, model not correct", in light mode and in dark mode, each with a screenshot test and an axe test.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows the two specimens in light mode and in dark mode

### Requirement: The style guide shows the list of the component types with a filter

The style guide SHALL show the list of the component types with a filter that has a match, and with a filter that has no match and the group `No component type`, each in light and dark, with the screenshot tests and the axe tests of the style guide.

#### Scenario: The specimens of the list of the component types

- **WHEN** the screenshot test opens the group `product` of the style guide
- **THEN** it shows the specimens "Component type list, filter" and "Component type list, filter, no match", and axe finds no violation

### Requirement: The zero state can have an action

The zero state SHALL show an action that it gets, such as a button, below its text and in the center. With no action, it SHALL look as before.

#### Scenario: A zero state with a button

- **WHEN** the zero state gets the label `Stage`, a text, and a maker button
- **THEN** the button is below the text, in the center, and in the focus order, and the style guide specimen "Zero state, an action" shows it in light mode and in dark mode

### Requirement: The stage frame shows the action of its zero state

With no picture, the stage frame SHALL pass the action that it gets to its zero state, below the text. With a picture, it SHALL show no action.

#### Scenario: A text and an action

- **WHEN** the stage frame gets a text, a maker button `Go to New component type` as its action, and no picture
- **THEN** it shows the zero state with the label `Stage`, the text, and the button below the text, and the button is in the focus order
