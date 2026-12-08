## ADDED Requirements

### Requirement: The product build holds the input maps of the product

With `--product-views`, the builder SHALL put each `<Name>.input.json` of the views folder into the bundle of the page. The page of the build SHALL read no input map from the disk.

#### Scenario: A build with an input map

- **WHEN** the designer builds the fixture `input-map` with `--product-views`, and a person then removes `Runner.input.json` from the views folder
- **THEN** the page of the build still takes the keys of `Runner`

#### Scenario: A build with no input map

- **WHEN** the designer builds the sample product, which has no input map
- **THEN** the build is the same as before, and the page takes no key

### Requirement: The builder refuses an input map that is not correct

The builder SHALL check each input map of the views folder with the rules of an input map and with the model of the product, before it writes a file. A problem SHALL stop the build with exit code 1 and the line `wishem: the input map <Name> is not correct: <problem>`.

#### Scenario: A wrong key

- **WHEN** `Runner.input.json` has the key `Tab`
- **THEN** the command prints `wishem: the input map Runner is not correct: The key "Tab" is not a valid key name.`, writes no file, and ends with exit code 1

#### Scenario: A wrong file name

- **WHEN** the views folder holds only `player-input.input.json` with the content of the fixture map
- **THEN** the command prints `wishem: the input map player-input is not correct: The name "player-input" is not a valid name.`, writes no file, and ends with exit code 1
