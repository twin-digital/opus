# Spec Delta

## ADDED Requirements

### Requirement: The product build holds no kept play-test

A product build SHALL NOT hold a kept play-test, and no file of the folder `product/tests` of the project.

#### Scenario: A project with a kept play-test

- **WHEN** the designer builds a project whose `product/tests/` holds `count-adds-three.playtest.json`
- **THEN** no file of the build has the name `count-adds-three.playtest.json` or holds the text of its `rule`
