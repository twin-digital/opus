# Spec Delta

## ADDED Requirements

### Requirement: The styles of a view apply only to the picture

This requirement covers the CSS of a view, which "The stage is a closed area" leaves out. Each style rule of a `style` element in the picture, and of a CSS file in the product views folder, SHALL apply only to the content of the picture. The style rules of the workbench SHALL NOT apply to the content of the picture. The picture element SHALL keep the styles of the workbench. The scope SHALL apply before the next paint after a view draws or changes a `style` element.

#### Scenario: A rule for each button

- **WHEN** a view draws a `style` element with `button { background: red; font-size: 40px }` and a `button`, and the person presses Run
- **THEN** the button of the view is red with a 40 px font, and no control of the workbench changes its look

#### Scenario: A rule for the body

- **WHEN** a view draws a `style` element with `body { overflow: hidden }`
- **THEN** the page keeps its scroll, and no control of the workbench changes its look

#### Scenario: A class name of the workbench in a view

- **WHEN** a view draws an element with the class `bg-accent` and no rule of its own for that class
- **THEN** the element has no background color of the workbench

#### Scenario: A class name of a view in the workbench

- **WHEN** a view draws a `style` element with `.text-fg { color: red }`
- **THEN** each element of the workbench with the class `text-fg` keeps its color, and an element of the view with that class is red

#### Scenario: A changed style element

- **WHEN** a view changes the text of its `style` element while the product runs
- **THEN** the new rules apply only to the content of the picture

#### Scenario: A CSS file of a view

- **WHEN** a view in the product views folder imports a CSS file of that folder with `button { background: red }`
- **THEN** only the buttons of the views are red

### Requirement: The global at-rules of a view stay global

The at-rules `@charset`, `@import`, `@namespace`, `@font-face`, `@keyframes`, `@property`, `@counter-style`, `@font-feature-values`, `@font-palette-values`, `@page`, `@view-transition`, `@position-try`, and the `@layer` statement with no block SHALL stay outside the scope. Their names apply to the whole page. The rules in a `@layer` block SHALL get the scope in their layer.

#### Scenario: A font of a view

- **WHEN** a view draws a `style` element with a `@font-face` rule and a rule that uses that font
- **THEN** the text of the view shows in that font

#### Scenario: An image of a view

- **WHEN** a view draws a `style` element with a `background-image` rule and an `img` element
- **THEN** the picture shows both images

#### Scenario: A keyframes rule of a view

- **WHEN** a view draws a `style` element with a `@keyframes` rule and an element that uses it
- **THEN** the element of the view moves

### Requirement: The stage names the styles that are not scoped

These styles of a view SHALL NOT get the scope, and the specification names them as limits. A `link` style sheet. The style rules of a sheet that `@import` loads. A `style` element that React puts in the `head` (`precedence` and `href`). A `style` element outside the picture, for example through `createPortal`. A rule in an `@media` or `@supports` block that is one of the global at-rules. An inline `style` attribute applies only to its element.

#### Scenario: A style sheet link

- **WHEN** a view draws `<link rel="stylesheet">` in the picture
- **THEN** the rules of that sheet are not scoped, and the test guide of the milestone names this limit
