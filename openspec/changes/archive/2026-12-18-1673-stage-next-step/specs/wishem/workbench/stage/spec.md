# Spec Delta

## MODIFIED Requirements

### Requirement: The stage shows a state when it has no picture

The stage SHALL show a zero state with the label `Stage` when it has no picture: `Stopped. Press Run to start the product.` when `play` does not run, `Connecting to the product.` before the first `welcome` of its link, and, when the page has no React views of the product, `The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.` When the product also has no component type, the zero state SHALL show `The product has no component type. A view draws a component on the stage. Select New component type in the product panel to make a type and then its view, or make a wish in Wishes.` in its place. When the link of the stage is down, the stage SHALL keep the last picture and SHALL show `The product is not reachable. The page tries again.`

#### Scenario: No product views

- **WHEN** the workbench runs with a product that has component types and no `--product-views`, and `play` runs
- **THEN** the stage shows `The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.` and a button that starts with `Go to New view of`, and the controls show the tick

#### Scenario: No component type

- **WHEN** the workbench runs with a product that has no component type and no view, and `play` runs
- **THEN** the stage shows `The product has no component type. A view draws a component on the stage. Select New component type in the product panel to make a type and then its view, or make a wish in Wishes.` and the button `Go to New component type`

#### Scenario: The first view

- **WHEN** the stage shows that the product has no React views, and a person adds the first view and its sidecar to the folder of `--product-views`
- **THEN** the stage shows the picture with no reload by hand

#### Scenario: Before a run

- **WHEN** `play` is not in the list
- **THEN** the stage shows `Stopped. Press Run to start the product.`

## ADDED Requirements

### Requirement: The zero state with no view names a type

In the zero state for no React views, the stage SHALL show the maker button `Go to New view of <label>` below the text. The type SHALL be the type of the first component of the selected product entity that is a type of the product. With no such component, it SHALL be the first type of the list `Component types` of the product panel. The label SHALL follow the selection with no press.

#### Scenario: A selected entity with a component

- **WHEN** the product has the types `Health bar` and `Player` and no view, `play` runs, and the selected entity has one `Player` component
- **THEN** the stage shows the button `Go to New view of Player`

#### Scenario: A new project

- **WHEN** a project from `wishem new` has one entity with no component, the entity is selected, and `play` runs
- **THEN** the stage shows the button `Go to New view of Image`

#### Scenario: A new selection

- **WHEN** the stage shows `Go to New view of Image`, and the designer selects an entity with a `Position` component
- **THEN** the button is `Go to New view of Position`

### Requirement: Go to New view opens the tab Code of the type

A press of `Go to New view of <label>` SHALL select the tab `Game` of the left column and open the component type panel of the type with the tab `Code` selected. The focus SHALL move to `New view`, or to the tab `Code` when `New view` does not show. An open panel of a different type SHALL close first, through the check `Leave with text that is not saved?` when its code has such text. An open panel of the same type SHALL stay open with its text, and SHALL select the tab `Code`.

#### Scenario: A press

- **WHEN** the stage shows `Go to New view of Player`, and the designer presses it
- **THEN** the region `Component type Player` shows, the tab `Code` is selected, and the focus is on `New view`

#### Scenario: The keyboard

- **WHEN** the button `Go to New view of Player` has the focus, and the designer presses Enter
- **THEN** the focus is on `New view` of the panel of `Player`

#### Scenario: A different type with text that is not saved

- **WHEN** the panel of `Health bar` is open with text that is not saved, and the designer presses `Go to New view of Player`
- **THEN** the check `Leave with text that is not saved?` shows; after `Leave` the panel of `Player` shows the tab `Code`, and after `Cancel` the panel of `Health bar` stays open with its text

#### Scenario: The same type on the tab Wish

- **WHEN** the panel of `Player` is open on the tab `Wish`, and the designer presses `Go to New view of Player`
- **THEN** the tab `Code` of the same panel is selected, and the focus is on `New view`

#### Scenario: Back to the product panel

- **WHEN** the designer opened the panel of `Player` with `Go to New view of Player`, makes no view, and presses `Back to the product panel`
- **THEN** the product panel shows, and the focus is on `Go to New view of Player`

#### Scenario: The view that the press leads to

- **WHEN** the designer presses `Go to New view of Player`, and then `New view`
- **THEN** after the reload of the page the stage shows the picture of the `Player` view, and the button `Go to New view of Player` is gone

### Requirement: Go to New component type opens its form

In the zero state for no component type, the stage SHALL show the maker button `Go to New component type` below the text. A press SHALL select the tab `Game` of the left column, close an open component type panel through the check `Leave with text that is not saved?` when its code has such text, set the select `Model` to `Game`, open the form of `New component type`, and move the focus to the field `Label`. With no input port, the button SHALL be disabled.

#### Scenario: A press

- **WHEN** the stage shows `Go to New component type`, and the designer presses it
- **THEN** the form of `New component type` is open in the product panel, and the focus is in `Label`

#### Scenario: The select Model at Workbench (tools)

- **WHEN** the select `Model` is `Workbench (tools)`, and the designer presses `Go to New component type`
- **THEN** the select `Model` is `Game`, and the form of `New component type` of the product is open

#### Scenario: The first type

- **WHEN** the designer presses `Go to New component type`, types `Player`, and presses `Create`
- **THEN** the stage shows the text of no React views and the button `Go to New view of Player`

#### Scenario: No input port

- **WHEN** the page has no input port
- **THEN** `Go to New component type` is disabled
