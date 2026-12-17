# wishem/image-pipeline/cost Specification

## Purpose

TBD - created by archiving change 2335-generate-stage. Update Purpose after archive.

## Requirements

### Requirement: The view of Generate shows the price before the run

The estimate SHALL be the price of a request times the number of requests that `count` needs. The view SHALL show the estimate of `generatePrice` for the settings as `About $<price> for <count> pictures`, with two decimal places and at least `$0.01`, in its price line, below the fields, and the estimate of a refine next to `Refine`. For an empty prompt in a run that is not a refine, the view SHALL show `Write a prompt.` in the price line. For settings with no row in the price table, it SHALL show `The price is not known.`

#### Scenario: Four pictures of 64 by 64

- **WHEN** the settings have `count` 4, the size 64 by 64, and no reference, and the table gives `$0.00718` for one picture
- **THEN** the view shows `About $0.03 for 4 pictures`

#### Scenario: A size with no row

- **WHEN** the table has no row for the size of the settings
- **THEN** the view shows `The price is not known.`, and the run button is enabled

#### Scenario: An empty prompt

- **WHEN** the prompt is empty
- **THEN** the price line shows `Write a prompt.`, and the run button of the panel stays enabled

### Requirement: A run records its price

A run of `Generate` SHALL give each picture of an answer the note `price`: the price of the answer divided by its kept pictures. The price is `usage.usd` when `usage.type` is `usd`, else `last_response.usage_cost_usd` when it is a number. The run SHALL give the sum of the prices as `spent`, also for a run that ends with a problem. An answer with no price adds nothing. A stop or a failed job read after the service accepted a request records no price. Then `spent` can be lower than the charge.

#### Scenario: Two answers

- **WHEN** a run gets two answers with one picture each and `usage.usd` `0.08`
- **THEN** each picture has the note `price` `0.08`, and the field `spent` grows by `0.16`

#### Scenario: A job of generations

- **WHEN** a completed job has `usage.type` `generations` and `last_response.usage_cost_usd` `0.05`
- **THEN** the picture has the note `price` `0.05`, and the field `spent` grows by `0.05`

### Requirement: The totals of the asset and of the project

`readPipeline` SHALL give `cost`: the sum of `spent` of the stages of the pipeline. `projectCost` SHALL give the sum over each pipeline entity of the workbench model, also one whose asset is gone. The head of the image tab SHALL show `Cost` with `$<cost>` for a pipeline with a cost above zero. The assets section SHALL show `Cost of all images: $<total>` when the total is above zero. A removal of a picture SHALL NOT change a total.

#### Scenario: An asset with two runs

- **WHEN** the `Generate` stage of `ship` has `spent` `0.40`
- **THEN** the head of the tab `ship` shows `Cost` `$0.40`

#### Scenario: A project with no paid run

- **WHEN** no stage of the project has a value in `spent`
- **THEN** the assets section shows no cost line, and the head of an image tab shows no `Cost`
