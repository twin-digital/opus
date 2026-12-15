---
issue: https://github.com/twin-digital/opus/issues/2504
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

An image trial gives the designer objective requirements: the size, clean alpha, one shared palette, a margin and a fill, one main shape, an animation pair, and a damage series. Wishem has no stage that checks a picture against such a rule. The designer must be able to add a check to a pipeline, and the final check of a trial run must use the same code.

## What Changes

- New pure check functions, with no Node.js API, in `@thrashplay/wishem-image-pipeline`. A Node.js caller gets them from `loadChecks()` of `./node`.
- Five new picture check stage types of Wishem: `Size check`, `Alpha check`, `Palette check`, `Margin check`, and `Body check`. Each one keeps each input picture that passes and drops each other picture with the reason.
- Three new set check stage types of Wishem: `Set palette check`, `Pair check`, and `Series check`. Each one reads named pictures from its reference setting `set`, gives its input as its output, and records pass or fail with the reasons.
- No check stage type costs money. Each one runs when it is out of date.
- The requirement "The types of Wishem are in the package" names each type of `builtInDefinitions`, not a fixed count.
- The guide topic `image-pipeline` names the check stage types.

## Capabilities

### New Capabilities

- `wishem/image-pipeline/check-stages`: the check functions and the check stage types.

### Modified Capabilities

- `wishem/image-pipeline/built-in-stages`: the list of the types of Wishem is the list of `builtInDefinitions`.
- `wishem/agent/guide`: the topic `image-pipeline` names the check stage types.

## Impact

- `nodejs/wishem/image-pipeline` (stages, definitions, IDs, `./node`), the definition files of the workbench model of the repository, and the guide topic `image-pipeline` of `nodejs/wishem/agent`.
- The submit step of an image trial (#2508) calls `loadChecks()`.
