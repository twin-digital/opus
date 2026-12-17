# Spec Delta

## ADDED Requirements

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
