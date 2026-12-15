# Spec Delta

## ADDED Requirements

### Requirement: The topic image-pipeline gives the check stage types

The topic `image-pipeline` SHALL name each check stage type of Wishem, its settings with their defaults, and what it does with a picture that fails. It SHALL say that a set check reads named pictures from its reference setting `set`.

#### Scenario: An agent looks for a check

- **WHEN** an agent reads the topic `image-pipeline`
- **THEN** the topic names `Size check`, `Alpha check`, `Palette check`, `Margin check`, `Body check`, `Set palette check`, `Pair check`, and `Series check`, each with its settings
