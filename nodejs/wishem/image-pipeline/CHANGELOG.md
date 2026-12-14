# @thrashplay/wishem-image-pipeline

## 0.2.0

### Minor Changes

- aacfb41: The image pipeline has the view of the stage type File.
- aacfb41: The action `newImageAsset` takes `width` and `height`.

### Patch Changes

- Updated dependencies [aacfb41]
- Updated dependencies [aacfb41]
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-ui@0.4.0
  - @thrashplay/wishem-renderer-react@0.5.1
  - @thrashplay/wishem-scripts@0.6.1

## 0.1.0

### Minor Changes

- 53538e1: New package: the image pipeline of Wishem. An image asset has a pipeline, which is an ordered list of stages with one result.
- 53538e1: Add the stage type `File` and the type `Pipeline`, which holds the size, the blank color, and the pick of the result.
- 53538e1: Add `stageTypesOf`, which gives the stage type of each script.
- 53538e1: Add `componentMark`, the source hash of a stage. The source hash holds the code hash of the script of the stage type.
- 53538e1: Add `readPipeline` and `readPipelines`, which give the view of a pipeline with its problems.
- 53538e1: Add the actions of a pipeline and `runPlan`.
- 53538e1: Add `attachPipelines`, which feeds the stages of each pipeline and runs each out-of-date stage that costs no money.

### Patch Changes

- Updated dependencies [3ffd5d5]
- Updated dependencies [3ffd5d5]
- Updated dependencies [10db05b]
- Updated dependencies [10db05b]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [37a3a57]
- Updated dependencies [a6e3b89]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [d044b71]
  - @thrashplay/wishem-core@0.5.0
  - @thrashplay/wishem-scripts@0.6.0
  - @thrashplay/wishem-hub@0.4.0
