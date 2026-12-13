# wishem/flow/guide-run Specification

## Purpose

The result file of a run of the test guide records each step with its result and a proof of the run, and the gate before the final review checks the proof of each step.

## Requirements

### Requirement: A passed or changed step names its proof

Each line `Step <n>: pass` and `Step <n>: changed` of the result file SHALL have the field `proof: <path>`, separated from the other fields by `|`. The check `guide` of `review-gate.mjs` SHALL fail for the first step of the test guide whose result line has no proof field or an empty path.

#### Scenario: A pass line with no proof fails

- **WHEN** the result file has the line `Step 1: pass` and the test guide has the step 1
- **THEN** `review-gate.mjs` prints `FAIL guide: step 1 has no proof`

#### Scenario: A changed line with no proof fails

- **WHEN** the result file has the line `Step 2: changed | the command needs --port 0`
- **THEN** `review-gate.mjs` prints `FAIL guide: step 2 has no proof`

#### Scenario: A pass line and a changed line with proofs pass

- **WHEN** the result file has `Step 1: pass | proof: .superpowers/guide-proof/1.log` and `Step 2: changed | proof: .superpowers/guide-proof/2.png | the command needs --port 0`, and both files exist and are not empty
- **THEN** the check `guide` passes and counts step 2 as changed

### Requirement: A proof is a file that exists and is not empty

The path of a proof field SHALL be absolute, or relative to the root of the worktree. The check `guide` SHALL fail for a proof path that is not a file and for a proof file of 0 bytes.

#### Scenario: A missing proof file fails

- **WHEN** the line is `Step 1: pass | proof: .superpowers/guide-proof/1.log` and that file does not exist
- **THEN** `review-gate.mjs` prints `FAIL guide: step 1 proof .superpowers/guide-proof/1.log does not exist`

#### Scenario: An empty proof file fails

- **WHEN** the line is `Step 1: pass | proof: .superpowers/guide-proof/1.log` and that file has 0 bytes
- **THEN** `review-gate.mjs` prints `FAIL guide: step 1 proof .superpowers/guide-proof/1.log is empty`

### Requirement: A failed step needs no proof

A line `Step <n>: fail | <the real result>` SHALL need no proof field. The check `guide` SHALL fail for it with the text of the line, as for a failed step with a proof.

#### Scenario: A fail line with no proof fails as a failed step

- **WHEN** the line is `Step 3: fail | exit code 1`
- **THEN** `review-gate.mjs` prints `FAIL guide: step 3 failed | exit code 1`

### Requirement: The gate runner writes a result only for a step that it ran

The gate runner SHALL write a result line only for a step that it ran with real processes on the branch. It SHALL keep the output or a screenshot of each step under `.superpowers/guide-proof/` and name that file in the proof field. A step that it did not run SHALL get `fail | not run: <reason>`.

#### Scenario: A step that the gate runner cannot run

- **WHEN** the gate runner cannot run step 5 of the test guide
- **THEN** the result file has `Step 5: fail | not run: <reason>`, and the check `guide` fails
