## ADDED Requirements

### Requirement: The wish box shows a run request

A waiting run request SHALL show the warning card with the title `Run <stage> of <file>?`, the text `This stage costs money.`, the text `The price is about $<price>.` when the price is not `null`, and the buttons `Allow` and `Deny`. An answered run request SHALL show the line `<answer>: run <stage> of <file>.` with the answer texts of a package request.

#### Scenario: A run request with a price

- **WHEN** a run request of `Generate` of `assets/ship.png` with the price 0.02 waits
- **THEN** the card has the title `Run Generate of assets/ship.png?` and the text `This stage costs money. The price is about $0.02.`
