---
issue: https://github.com/twin-digital/opus/issues/2505
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

An image trial needs an art judge in the app: a stage that scores a picture, or a set of pictures, against criteria that the designer does not see, and gives notes in picture terms. No stage of Wishem calls a model today. The notes must not restate the criteria and must not tell the designer which feature of Wishem to use.

## What Changes

- New host service `model` of the task context: a stage whose sidecar declares `model: true` asks a model through `context.model.ask`. The workbench process runs the Claude command (`claude -p`) with the login of the owner, as the art judge of the asset trials does. The repository holds no API key, and no secret holds a key for the model. The tokens of each call come from the `usage` of the JSON output of the command.
- The host service holds the criteria. The workbench reads them from the file that `WISHEM_JUDGE_CRITERIA` names. The host puts them in place of the marker `{{criteria}}` only in a fixed system text of the judge. A marker in any other place is refused. No stage, secret, or record of the project holds the criteria.
- A stage with `model: true` costs money in the same way as a stage with a secret: it runs only from an action of a person.
- New stage type `Judge`: it scores each input picture with a number of samples (default 3) against the criteria. The score is the mean from 0 to 100. The notes are at most 3.
- New stage type `Set judge`: it scores the named pictures of its reference setting `set` (or its input pictures when `set` is empty) as one set, with at most 5 notes that can name a picture. Its output is one contact sheet of the set.
- A leak check of each bundle of notes: fixed rules (the count, the length, the words of Wishem features) and a separate call of a cheap model against the criteria. A refused bundle goes back to the judge for a new sample, at most 2 times. Then the bundle has the score and no notes.
- Each judged picture holds the score, the notes, the spread, the tokens, the count of refused bundles, and the judge version in its notes.
- A Node.js process gets the same judge from `loadJudge()` of `./node`, and the same model host from `createModelHost` of `@thrashplay/wishem-construct-manager`.
- The package `@thrashplay/wishem-fake-image-service` gets the bin `wishem-fake-claude`, a fake of the Claude command for the tests.
- The guide topic `image-pipeline` names the judge stage types. The architecture document shows that the workbench process runs the Claude command for the model service of a task.

## Capabilities

### New Capabilities

- `wishem/update/task-model`: the host service `model` of the task context, the Claude command, the criteria of the host, and the money gate of a stage with `model: true`.
- `wishem/image-pipeline/judge-stages`: the judge stage types, the samples and the score, and the leak check.

### Modified Capabilities

- `wishem/image-generation/fake-image-service`: the bin `wishem-fake-claude`.
- `wishem/agent/guide`: the topic `image-pipeline` names the judge stage types.
- `wishem/architecture/diagrams`: the workbench process runs the Claude command for a task.

## Impact

- `nodejs/wishem/scripts` (`StageContext.model`, the sidecar field `model`), `nodejs/wishem/update` (the task context and the gate), `nodejs/wishem/construct-manager` (the model host and the IPC of the task process), `nodejs/wishem/workbench-app` (the start options), `nodejs/wishem/image-pipeline` (stages, definitions, IDs, `./node`), `nodejs/wishem/fake-image-service`, the definition files of the workbench model of the repository, the guide topic `image-pipeline`, and `nodejs/wishem/docs/architecture/`.
- The submit step of an image trial (#2508) calls `loadJudge()` with `createModelHost`.
- Blocked by #2504: both changes add types to `builtInDefinitions` and to the same definition folder.
- Blocked by #2506: both changes add types to `builtInDefinitions` and to the same definition folder (#2506 adds `Services`). The model command of a trial run (#2506) is the command that the model host runs in place of `claude` in a trial.
