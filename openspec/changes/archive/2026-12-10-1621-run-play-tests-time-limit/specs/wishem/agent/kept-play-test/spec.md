## MODIFIED Requirements

### Requirement: runPlayTests runs each kept play-test

The tool `runPlayTests` SHALL take an optional list `names`. It SHALL handle each kept play-test of the code part, or each named one, one after the other in the order of the names, until the time limit of the call, and give one item for each play-test that it handled: the name, `pass` (`true` or `false`), and the failures. A file that is not correct SHALL give an item with `pass` `false` and its problem, and the call SHALL go on to the next play-test.

#### Scenario: One play-test passes and one fails

- **WHEN** the product has a kept play-test that passes and one that fails, and the agent calls `runPlayTests`
- **THEN** the result has two items, the first with `pass` `true`, and the second with `pass` `false` and its failure, and `notRun` is empty

## ADDED Requirements

### Requirement: runPlayTests has a total time limit

One call of `runPlayTests` SHALL have a time limit of 240 seconds from its start. The call SHALL always handle the first play-test. Before each next play-test, when the limit is reached, the call SHALL start no more runs. The result SHALL hold `results` and `notRun`: the names of the play-tests that the call did not handle, in the order of the names. When the call handled each play-test, `notRun` SHALL be empty.

#### Scenario: The time limit stops the call

- **WHEN** the product has the kept play-tests `a-passes`, `b-passes`, and `c-passes`, the limit of the call is already reached before the second play-test, and the agent calls `runPlayTests`
- **THEN** the result has one item, `a-passes` with `pass` `true`, and `notRun` is `b-passes` and `c-passes`

#### Scenario: A second call runs the remaining play-tests

- **WHEN** a call of `runPlayTests` gave a `notRun` list, and the agent calls `runPlayTests` with `names` set to that list
- **THEN** the tool handles only the play-tests of that list, and a loop of such calls ends with `notRun` empty
