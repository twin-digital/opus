## ADDED Requirements

### Requirement: The topic image-pipeline gives the states and the results

The topic `image-pipeline` SHALL give the five tools of this change with one example call of each, what the note `picked` means, what the garbage collect keeps, that the earlier states are local to the computer, and that the agent calls `collectGarbage` with `confirm` only when the wish asks for the removal. The system prompt SHALL name `listPipelineStates` for a wish that asks for an earlier picture. Each example call SHALL pass the schema of its tool.

#### Scenario: The example calls

- **WHEN** the test of the guide reads the JSON blocks of the topic
- **THEN** the calls of the five tools pass their schemas

#### Scenario: The prompt

- **WHEN** a test reads the system prompt
- **THEN** it holds `listPipelineStates`
