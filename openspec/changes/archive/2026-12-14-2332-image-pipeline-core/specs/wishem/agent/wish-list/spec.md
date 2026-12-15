## ADDED Requirements

### Requirement: agent/ask can ask for a run

`agent/ask` with `kind` `run` SHALL add a run request with `stage`, `file`, `price` (a number or `null`), the status `waiting`, and its `seq` to `requests` of the running wish. The source, the waiting request, the answer, the expiry, and the stop SHALL follow the rules of a package request. The part SHALL refuse a stage, a file, or a price that is not correct with `The stage is not correct.`, `The file is not correct.`, or `The price is not correct.` The limit of 20 requests SHALL count both kinds, and a run request over the limit SHALL get `A wish can ask the designer at most 20 questions.`

#### Scenario: A run request

- **WHEN** the running wish sends `agent/ask` with `kind` `run`, `stage` `Generate`, `file` `assets/ship.png`, and `price` 0.02
- **THEN** the entry has one run request with these values and the status `waiting`
