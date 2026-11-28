## ADDED Requirements

### Requirement: wishem start loads a changed script again

With `--product-scripts`, each product construct of `wishem start` SHALL load a changed script while it runs, as the construct manager of the workbench does. The command process SHALL NOT load the scripts.

#### Scenario: A change while play runs

- **WHEN** `wishem start ./model --product ./product --product-scripts ./product/scripts` runs `play`, and a person changes the handler of `Count` to add `10`
- **THEN** the terminal shows `wishem: construct play: the scripts are loaded again (version 2): Count`, the ID in the line `wishem: construct play: pid <pid>` of a script that prints its process ID when it loads is not the ID of the command process, and the count grows by `10` at each tick from the count that it had
