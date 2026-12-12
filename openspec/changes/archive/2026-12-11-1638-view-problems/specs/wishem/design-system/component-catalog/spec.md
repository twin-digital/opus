# Spec Delta

## ADDED Requirements

### Requirement: The style guide shows the rows of the views

The group `problems` of the style guide SHALL have the specimen "Problems, views": a `warning` of a refused view file, an `error` of a view file with a line and a column and no thing, and an `error` with the thing `View Count · Counter`. The screenshot tests of the group `problems` SHALL cover it in light mode and in dark mode, with an axe check with no violation.

#### Scenario: The rows of the views

- **WHEN** a person opens the components section
- **THEN** the group `problems` shows the specimen "Problems, views" in light mode and in dark mode
