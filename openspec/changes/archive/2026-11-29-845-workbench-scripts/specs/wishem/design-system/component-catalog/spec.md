## ADDED Requirements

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
