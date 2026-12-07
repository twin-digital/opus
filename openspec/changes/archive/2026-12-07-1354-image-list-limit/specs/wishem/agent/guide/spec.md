## ADDED Requirements

### Requirement: The topic view-api gives the limit of a list in a view of the workbench

The topic `view-api` SHALL say, in its rules of a view, that a React view of the target `workbench` that shows the items of an `image-list` or `asset-list` prop shows at most the last 8 items, the newest last. Above 8 items, the view shows the text `8 of <count> shown` and a button `Show all <count>`, and when all items show, the button is `Show the last 8`.

#### Scenario: The rule in the topic

- **WHEN** a test reads the topic `view-api`
- **THEN** the section "The rules of a view" has one line that names `image-list`, `asset-list`, the last 8 items, `8 of <count> shown`, `Show all <count>`, and `Show the last 8`

#### Scenario: The rule and the panel agree

- **WHEN** a test of `workbench-app` reads the topic `view-api` with `readGuideTopic`
- **THEN** the line names the value of `LIST_LIMIT`
