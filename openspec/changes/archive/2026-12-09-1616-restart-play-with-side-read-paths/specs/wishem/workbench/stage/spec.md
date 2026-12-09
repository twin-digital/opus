# Spec Delta

## ADDED Requirements

### Requirement: The stage connects again after a restart of play

A restart of `play` after an install SHALL keep the link address and the `startSeq` of `play`, so the page SHALL keep its link of the stage. The stage SHALL connect again with no reload of the page. While the link is down, the stage SHALL keep the last picture and SHALL show `The product is not reachable. The page tries again.`

#### Scenario: A restart of play

- **WHEN** the stage draws `play` with the count 57, and `play` starts again to load `noise`
- **THEN** the stage shows the count 57 or more, with no reload of the page, and the page opens no second link of the stage
