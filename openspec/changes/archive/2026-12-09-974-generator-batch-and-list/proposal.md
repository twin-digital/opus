---
issue: https://github.com/twin-digital/opus/issues/974
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

The milestone `[WSH] Static sprite pipeline` (#492) starts each pipeline with a generator that makes a batch of images and pushes them as a list into the first step. The guide topic `generators` of #1258 gives a generator that makes one image for each **Generate** and pushes one image into the product. The agent needs the batch size, the list setting, and the select step **latest** in that topic, so that it builds the generator of #492 in the same form each time.

## What Changes

- The guide topic `generators` gets the batch size: the number of images of each **Generate**, an integer from 1 to 8, default 1. Each image is one request to the service and one candidate.
- The topic gets the list setting: `this batch` (the images of the last **Generate**) or `all` (an item for each candidate in `outputs`, in the order of generation). The default is `all`.
- The generator keeps its own `image-list` field `images`, with one item `{ image, candidate, notes: {} }` for each candidate. It pushes the list of its list setting through `target` into the `image-list` field `images` of the next step.
- The topic gets the select step `Latest`: a task on `changed` that pushes the last item of its list that has no note `dropped` into the image of an asset of the product. With no `target`, its first run adds the product asset, as the generator of #1258 does.
- The topic gets the rule: when a wish asks for a generator and says nothing about a selection, the agent adds a select step `Latest`.
- The example of the topic has a batch of 4 and a select step `Latest`. The calls build both. A placeholder of the code of a call names the section of its block, because the topic has two `ts` blocks.
- The checks of the example: each block passes the real check process, and a test with real processes runs the calls against the fake image service in the mode `sequence`: a batch of 4 with `all`, a batch of 1 with `all` (the result of Image generation), out of date, dropped items that a hand edit sets, a `generate` after that edit, a batch of 2 with `this batch`, a rewind, a replay, and a stop and start.
- Question 3 of #492 (the size of the list in a view) is decided in #1354 (on `main`). This change uses its limit and adds no view of a list.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/guide`: the topic `generators` gets the batch size, the list setting, the push of a list, the select step `Latest`, the rule of a wish with no selection, and an example with a batch.
- `wishem/workbench/start`: `call-tools.ts --topic` sends the calls of the new example, and a placeholder of a code block names its section.

## Impact

- Packages: `@thrashplay/wishem-agent` (the topic, its tests), `@thrashplay/wishem-workbench-app` (`scripts/topic-calls.ts`, the test with real processes, its fixture, the README), and the dependents `@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, and `@thrashplay/wishem-three-renderers`. All are private.
- The blueprint: `nodejs/wishem/docs/glossary.md` gets **Batch size**, **List setting**, and **Select step**.
- No new package, process, relationship, or import between packages. No change of the platform: no new field type, tool, or script API.
- Depends on #1258: this change edits the topic, `topicCalls`, and the test that #1258 adds.
- Not in scope: a change of the milestone Image generation, `eachImage` and the topic `image-filters` (#975), a view of a list.
