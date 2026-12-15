---
issue: https://github.com/twin-digital/opus/issues/2505
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

An image trial needs an art judge in the app: a stage that scores a picture, or a set of pictures, against criteria that the designer does not see, and gives notes in picture terms. No stage of Wishem calls a model today. The notes must not restate the criteria and must not tell the designer which feature of Wishem to use.

## What Changes

- A stage of Wishem calls a model through the task `fetch`, with the key of the secret `anthropic`. The tokens of each call come from the `usage` of the answer.
- New stage type `Judge`: it scores each input picture with a number of samples (default 3) against the criteria of the secret `judge-criteria`. The score is the mean from 0 to 100. The notes are at most 3.
- New stage type `Set judge`: it scores the named pictures of its reference setting `set` (or its input pictures when `set` is empty) as one set, with at most 5 notes that can name a picture. Its output is one contact sheet of the set.
- A leak check of each bundle of notes: fixed rules (the count, the length, the words of Wishem features) and a separate call of a cheap model against the criteria. A refused bundle goes back to the judge for a new sample, at most 2 times. Then the bundle has the score and no notes.
- Each judged picture holds the score, the notes, the spread, the tokens, the count of refused bundles, and the judge version in its notes.
- A Node.js process gets the same judge from `loadJudge()` of `./node`. `./node` also exports the fixed system texts of the judge, so that the gateway of a trial run (#2506) can put the criteria in place of a marker.
- The Settings panel warns on a `judge-criteria` value with a quote, a double quote, or a backtick (#2090).
- The fake image service also answers the messages path of a model service, for the tests.
- The guide topic `image-pipeline` names the judge stage types and their secrets.

## Capabilities

### New Capabilities

- `wishem/image-pipeline/judge-stages`: the model call of a stage, the judge stage types, and the leak check.

### Modified Capabilities

- `wishem/image-generation/fake-image-service`: the fake answers `POST /v1/messages`.
- `wishem/agent/guide`: the topic `image-pipeline` names the judge stage types.

## Impact

- `nodejs/wishem/image-pipeline` (stages, definitions, IDs, `./node`), `nodejs/wishem/fake-image-service`, the definition files of the workbench model of the repository, and the guide topic `image-pipeline`.
- The submit step of an image trial (#2508) calls `loadJudge()`.
- Blocked by #2504: both changes add types to `builtInDefinitions` and to the same definition folder.
- Blocked by #2506: the judge reads the model service of the type `Services` that #2506 adds.
