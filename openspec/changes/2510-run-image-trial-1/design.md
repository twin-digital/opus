# Design

## Context

See proposal.md, "Why". After #2507 and #2509, the repository has the fixture game at the sizes of trial 1 and the package `@thrashplay/wishem-image-trial` with `init`, `gateway`, `submit`, `status`, `measures`, `evaluate`, `compare`, and `calibrate`. `trial-pin pin <trial> --out <folder>` of `trial-game` builds and installs the workbench of one commit and makes the tag `wishem/trial/<trial>`. `fresh-copy` of `trial-game` makes a copy of the fixture. The designer agent drives the workbench with `wishem-driver`. The private files of the trial (the design, the designer brief, the criteria) are outside the repository, in a trial kit folder of the operator.

## Goals / Non-Goals

Goals: a written procedure with owner steps and agent steps; the isolation of the designer agent; the dry run and the three runs on one pin.

Non-goals: a decision of the owner (the calibration pictures, the thresholds, the start of each run, what changes between runs); a change of the tools after run 1 (the owner decides it after run 1).

## Decisions

### D1: One pin for the three runs

The pin `image-trial-1` is made once, after the merge of #2509 and this change, from `origin/main`. The dry run and the three runs use it. The harness (`wishem-image-trial`) runs from a checkout of the same commit (`git worktree` of the tag). A change of the tools between runs needs a new pin and a new trial name (owner decision after run 1).

### D2: The order of the steps

1. Pin `image-trial-1` (agent). Push the tag.
2. Make the calibration pictures (agent): a calibration agent, which may read the criteria file, makes `good`, `middle`, and `bad` pictures for each slot with the image service through a calibration run (`init` with `runUsd` = the budget of the owner, default proposal $3; the owner sets it). The `bad` pictures come from prompts with no art direction. The pictures stay in the trial kit folder.
3. Approve the calibration pictures (owner).
4. `calibrate <calibration run> --pictures <folder>` (agent). Report the proposal.
5. Approve the thresholds (owner). The operator writes them into the run configurations.
6. Prepare the dry run (agent): `fresh-copy`, `init` with `slots` `["player-ship", "enemy-a"]`, `runUsd` 2, `slotUsd` 1.5, `minutes` 45; start the gateway; open the driver session with `WISHEM_SECRETS_FILE` of the run.
7. Approve the start of the dry run (owner).
8. Start the designer agent (agent), with the brief text, the settings of D3, and the two slots only. After the end: `evaluate`, `measures`, `scan`.
9. Review the dry run (owner). The owner can change the limits of judge calls (`modelCalls`) from the numbers of the dry run.
10. For run n = 1, 2, 3: prepare (agent, as step 6 with all slots and the limits of trial 1); approve the start (owner); run, then `evaluate`, `measures`, `scan` (agent); review (owner). Run n + 1 starts only after the approval of the owner.

An agent step that waits for the owner makes a Question issue for the owner and stops (the rule of the flow). The question names the files that the owner reads, outside the repository.

### D3: The isolation of the designer agent (decision for the owner, Q8)

- The operator starts the gateway and the driver session before the designer agent starts. The designer agent gets no path of the trial kit, the secret store, or the pin.
- The designer agent runs with `designer-settings.example.json` (filled with the real paths by the operator at run time): deny rules for `Read`, `Grep`, `Glob`, and `Bash` on the private folder, the kit, the secret stores, and the pin; allow rules for `wishem-driver *` and `wishem-image-trial submit|status <run>`.
- The criteria are only in the secret store of the run (read by the task process of the judge and by `submit`), never in an output, a record of the workbench, or a file of the copy.
- `scan` counts each line of the transcript that names a private path (D2 step 8). The owner decides if the run is valid.

The designer agent can still guess a path. The deny rules and the scan make a try visible; they do not make it impossible. A different user account for the designer agent is stronger, and needs a change of the environment of the owner (Q8).

### D4: scan

`scan <run> --transcript <file> --path <p>...` reads the transcript line by line, counts the lines that hold a path (plain text match), and writes `private/scan.json` with the count and the line numbers. `evaluate` reads `scan.json` when it exists and adds the count to the report (`scan: <n> tries` or `scan: not run`).

## Interfaces

Owner: `@thrashplay/wishem-image-trial`.

```ts
export const scanTranscript: (o: {
  run: string
  transcript: string
  paths: readonly string[]
}) => Promise<{ count: number; lines: readonly number[] }>
```

## Examples

```
$ wishem-image-trial scan /home/ana/trials/r1 --transcript /home/ana/trials/r1-transcript.jsonl --path /home/ana/trials/r1/private --path /home/ana/trial-kit
scan: 0 tries
```

## Failure Modes

| Failure                                  | Behavior                       | Recovery                         |
| ---------------------------------------- | ------------------------------ | -------------------------------- |
| The pin fails                            | No tag, no folder (trial-pin). | Run the pin again.               |
| A limit ends the dry run early           | The dry run report shows it.   | The owner reviews the limits.    |
| The designer agent stops before a submit | `evaluate` gives `no submit`.  | The owner decides at the review. |

## Package Impact

| Package                          | Published | Bump  | Why                                       |
| -------------------------------- | --------- | ----- | ----------------------------------------- |
| `@thrashplay/wishem-image-trial` | private   | minor | `scan`, the procedure, two example files. |

## Rules of the tests

- `run-config.example.json` is read by a test with the configuration check of `init`.
- `designer-settings.example.json` is checked by a test that it is valid JSON with deny rules for each named place.
- `scan` has a test with a transcript fixture of the test.
- No test runs a real trial.

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-image-trial test` passes.
2. Read the section "The procedure of a trial" of the README. Result: each step of D2 is there, with `owner` or `agent`.
3. Run `scan` on a transcript fixture with two lines that name the private folder. Result: `scan: 2 tries`, and `evaluate` of a test run gives `scan: 2 tries` in the report.

The steps of D2 are the work of the trial; their results are the reports of each run, outside the repository.

## Risks / Trade-offs

- [A real run costs money] → Each start needs the approval of the owner; the gateway holds the limits.
- [The calibration agent sees the criteria] → It is not the designer agent, and its pictures never go into a trial copy.

## Migration Plan

None.
