# Spec Delta

## ADDED Requirements

### Requirement: The tool server of the start script runs play-tests

With `--product`, the `start` script SHALL give the tool server the launcher of the construct manager, so that `playTest` starts each play-test construct in a product construct process with the product scripts folder of the options. Each output line of a play-test construct SHALL go to the terminal with the prefix `wishem: construct play-test-<n>: `. Without `--product`, the tool server SHALL have no launcher.

#### Scenario: A play-test through call-tools

- **WHEN** a person runs `call-tools.ts` with the sample product and a call of `playTest` with one `advance` with `ticks` `3` and the component of `Count` to read
- **THEN** the line of the call starts with `wishem: call 1 playTest: ok` and holds `"construct":"play-test-1"` and the `count` value `3`

#### Scenario: No product

- **WHEN** a person runs `call-tools.ts` with no `--product` and a call of `playTest`
- **THEN** the line of the call is `wishem: call 1 playTest: error: This workbench cannot run a play-test.`
