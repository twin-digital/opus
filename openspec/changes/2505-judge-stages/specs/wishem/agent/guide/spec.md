# Spec Delta

## ADDED Requirements

### Requirement: The topic image-pipeline gives the judge stage types

The topic `image-pipeline` SHALL name the stage types `Judge` and `Set judge`, their settings, their secrets `anthropic` and `judge-criteria`, the notes of a judged picture, and the rule that a judge runs only from an action of a person. It SHALL say that the criteria are a secret, and SHALL hold no criteria.

#### Scenario: An agent looks for the judge

- **WHEN** an agent reads the topic `image-pipeline`
- **THEN** the topic names `Judge` and `Set judge`, the notes `score` and `notes`, and the two secrets
