# Spec Delta

## MODIFIED Requirements

### Requirement: The panel is in the main area

The panel SHALL be the panel of the tab `Packages` of the tab list `Workbench` (see `wishem/workbench/page-layout`, "The tabs of the left column"). From 1200 pixels of width it SHALL be in the left column. Below 1200 pixels it SHALL be in the left column of the single column, below the run area. The panel SHALL NOT be fixed to the bottom of the page and SHALL NOT cover a part of the page that is outside the main area.

#### Scenario: A narrow page

- **WHEN** the page is 800 pixels wide, and the person selects the tab `Packages`
- **THEN** the panel is as wide as the column, and each row wraps with no horizontal scroll
