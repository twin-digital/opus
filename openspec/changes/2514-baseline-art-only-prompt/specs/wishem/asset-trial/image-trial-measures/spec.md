## MODIFIED Requirements

### Requirement: The baseline arm

`wishem-image-trial baseline <run>` SHALL send the art direction of the brief and the slot list of the run to the image service with a plain prompt, with no Wishem stage. The prompt of a slot SHALL hold the sections `The world` and `Requirements` of the brief (the title line and each other section are dropped), then the name, the size, and the role (the description) of the slot. The command SHALL write `baselinePromptLength` to `private/run.json`: a table from each slot name to the length of its prompt in characters. It SHALL make 8 options for each slot. The picture judge SHALL pick the best option of each slot by its picture score. The picked pictures SHALL get the final check of a submit (the gates, the picture judge, and the set judge). The requests SHALL go direct to the image service, and their cost SHALL count apart from the budget of the run and SHALL show in the last line of the output and in `private/baseline/report.md`. The judge calls SHALL use the model command of the run with the operator token. The command SHALL make no request when the run has no thresholds, no valid gate set, no brief, no art section in the brief, or no criteria, or when a prompt has more than 2000 characters. A slot whose size the image service does not take SHALL get its requests at the nearest size with the same aspect ratio that the service takes, each option SHALL be scaled to the slot size with nearest-neighbour before the judge, and the request size SHALL show in the record and in the report. A slot with no such size SHALL get no request. The arm SHALL send 8 requests for each slot and no more. A run that has `private/baseline/result.json` SHALL give `baseline: the baseline of the run exists.` and exit code 1.

#### Scenario: A baseline

- **WHEN** a run has 2 slots and one of them has a size that the service does not take
- **THEN** the service gets 16 requests, the options of the second slot are scaled to its size, each slot has 8 option files at slot size, and the best option of each slot is in `private/baseline/set/`

#### Scenario: A repeated baseline

- **WHEN** `baseline` runs again after a fault of the judge, and the option files exist
- **THEN** it sends no request for an option that has a file
