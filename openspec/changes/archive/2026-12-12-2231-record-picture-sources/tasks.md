# Tasks

## Task 1: The record shows who made each picture

- [x] 1.1 Add the actions `picture` and `image-call`, the field `by` of `asset-change`, and the summary of the sources and of the image calls to `host-nodejs/src/session-log.ts`.
- [x] 1.2 Classify the pictures and the sources of the changes in `workbench-app/scripts/session/classify.ts`.
- [x] 1.3 Add the option `onImageCall` to the tool server, call it from `putImage`, and write the `image-call` line in `workbench-app/scripts/start.ts`.
- [x] 1.4 Test each source: a picture of an agent call (`putImage` and `addAsset`), a picture of a script, and a picture of a select step of a task.
