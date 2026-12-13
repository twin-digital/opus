# Spec Delta

## ADDED Requirements

### Requirement: A tool result gives the held fault

When the hub accepts the input of a tool call, and the part `update` holds a fault after the input, the result SHALL hold `fault`: the `script`, the `event`, the `entity`, the `component`, the `message`, and the `seq` of that fault. The `seq` of the fault SHALL be the input that caused it. The rule SHALL apply to each change tool, to `writeScript`, to `writeView`, and to each other tool that sends one input.

#### Scenario: The input stops a script

- **WHEN** the hub accepts the input of a change tool, and a handler of a script faults at that input
- **THEN** the result holds `fault` with the keys `script`, `event`, `entity`, `component`, `message`, and `seq`, and `seq` of `fault` is the `seq` of the result

#### Scenario: A reload keeps an earlier fault

- **WHEN** the part `update` holds a fault of the input 88, and the agent calls `writeScript`, which the hub accepts as the input 95
- **THEN** the result holds `seq` 95 and `fault` with `seq` 88

#### Scenario: No fault

- **WHEN** the part `update` holds no fault after the input
- **THEN** the result has no key `fault`

### Requirement: putImage for the workbench also keeps the bytes in the product

With the target `workbench`, when the tool server also has the byte storage of the product, `putImage` SHALL keep the bytes in the byte storage of the workbench and then in the byte storage of the product, with the same media type and name. When the second put refuses or throws, the result SHALL be the error result of that put. When the two puts give different hashes, the result SHALL be the error result `The byte storages gave different hashes for the same image.`

#### Scenario: A workbench image is in the byte index of the product

- **WHEN** a workbench with a product runs, and a client calls `putImage` for `workbench` with `pixels`
- **THEN** the part `bytes` and the part `product-bytes` each hold an entry for the hash of the result

#### Scenario: A pure handler writes a workbench image into the product

- **WHEN** a client calls `putImage` for `workbench`, and a pure handler of a workbench script then writes the hash through a reference into a `bytes` field of a product asset
- **THEN** the store `product` applies the write, the part `update` holds no fault, and the product asset holds the hash

#### Scenario: The product put fails

- **WHEN** a client calls `putImage` for `workbench`, the workbench put keeps the bytes, and the product put refuses them
- **THEN** the result is the error result of the product put

#### Scenario: A workbench with no product

- **WHEN** the tool server has no byte storage for the product, and a client calls `putImage` for `workbench`
- **THEN** the bytes go only into the byte storage of the workbench, and the result is not an error

### Requirement: The result of reply gives the held fault

When the part `update` holds a fault, the result of a `reply` that keeps the answer SHALL hold `fault` with the keys of a tool result. The result SHALL NOT be an error result, and the session SHALL keep the answer. The tool description of `reply` SHALL tell the agent to name the fault and the button Resume in the text of its reply.

#### Scenario: A reply while a script is stopped

- **WHEN** the part `update` holds a fault of the script `ArtGenerator`, and the agent calls `reply` with a correct answer
- **THEN** the result is not an error, it holds the answer and `fault` with the script `ArtGenerator`, and the session keeps the answer

#### Scenario: A reply with no fault

- **WHEN** the part `update` holds no fault, and the agent calls `reply` with a correct answer
- **THEN** the result holds the answer and no key `fault`
