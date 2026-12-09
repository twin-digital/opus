# Spec Delta

## ADDED Requirements

### Requirement: The option --product-tests names the folder of the kept play-tests

The `start` script and `call-tools.ts` SHALL take `--product-tests <folder>`, which needs `--product`. A relative path SHALL be relative to the folder in which the person runs the command. The tool server SHALL get the absolute path as the folder of the kept play-tests of the product. With no option, the tool server SHALL get no such folder.

#### Scenario: A kept play-test through call-tools

- **WHEN** a person runs `call-tools.ts` with the sample product, `--product-tests "$F/tests"`, and a call of `keepPlayTest` that passes
- **THEN** the line of the call starts with `wishem: call 1 keepPlayTest: ok`, and `$F/tests/<name>.playtest.json` exists

#### Scenario: No folder

- **WHEN** a person runs `call-tools.ts` with the sample product, no `--product-tests`, and a call of `listPlayTests`
- **THEN** the line of the call is `wishem: call 1 listPlayTests: error: This workbench has no folder for kept play-tests.`

#### Scenario: The folder with no product

- **WHEN** a person runs the `start` script with `--product-tests` and no `--product`
- **THEN** the command prints `wishem: --product-tests needs --product`, serves no page, and stops with a non-zero exit code
