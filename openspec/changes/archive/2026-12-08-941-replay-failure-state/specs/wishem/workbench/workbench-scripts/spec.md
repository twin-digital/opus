## MODIFIED Requirements

### Requirement: A rewind after a failure of the script process gives the kept answers

The proxy SHALL keep the answer of each input that it applies, for the inputs of the record. After the failure, for an input that a rewind applies again, the proxy SHALL give the kept answer and make no call, so that a rewind gives the state of the first run at its target.

#### Scenario: A rewind to a position before the failure

- **WHEN** the record holds `update/start` and the renames `T2` to `T7` (`renames` `6` after `T7`), the script process failed after the input 7, the renames `T8` and `T9` came after the failure, and `hub/rewind` returns to the sequence number 3
- **THEN** the hub accepts the rewind, the title is `T3`, `renames` is `2`, the part `update` equals the part after the input 3 of the first run and holds no fault, and the proxy makes no call

#### Scenario: A rewind to a position after the failure

- **WHEN** the history is the history of the scenario above, after that rewind, and `hub/rewind` returns to the sequence number 8
- **THEN** the hub accepts the rewind, the title is `T8`, `renames` is `6`, the part `update` holds the fault of the script process, and the state equals the state after the input 8 of the first run

#### Scenario: A failure during the replay of a rewind

- **WHEN** the record holds `update/start` and the renames `T2` to `T5`, `hub/rewind` returns to the sequence number 4, the call of the replayed input 3 fails, and then `hub/rewind` returns to the sequence number 3
- **THEN** the hub accepts the second rewind, the title is `T3`, `renames` is `2`, the part `update` equals the part after the input 3 of the first run and holds no fault, and the proxy makes no call
