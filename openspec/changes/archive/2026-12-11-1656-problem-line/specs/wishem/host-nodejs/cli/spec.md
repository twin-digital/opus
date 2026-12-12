## MODIFIED Requirements

### Requirement: The command does not start with a product that is not correct

When the product folder does not exist or its model is not correct at the start, the command SHALL print each problem with the absolute path of its file, SHALL start no server, and SHALL stop with a non-zero exit code. When the product folder is the model folder, the command SHALL print that the two folders are the same folder and SHALL stop with exit code 1.

#### Scenario: A product file that is not valid JSON

- **WHEN** the designer runs `wishem start /tmp/a4-model --product /tmp/a4-product`, and `/tmp/a4-product/state.json` is not valid JSON
- **THEN** the command prints a line that starts with `wishem: problem in /tmp/a4-product/state.json:1:` and ends with `: the text is not valid JSON`, and the line `wishem: the model is not correct, so the hub did not start`, and stops with exit code 1

#### Scenario: The same folder

- **WHEN** the designer runs `wishem start /tmp/a4-model --product /tmp/a4-model`
- **THEN** the command prints `wishem: the product folder and the model folder are the same folder`, starts no server, and stops with exit code 1

#### Scenario: An empty value

- **WHEN** the designer runs `wishem start /tmp/a4-model --product ""`
- **THEN** the command prints the usage line and stops with exit code 2
