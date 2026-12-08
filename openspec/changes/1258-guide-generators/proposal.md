---
issue: https://github.com/twin-digital/opus/issues/1258
milestone: https://github.com/twin-digital/opus/milestone/29
---

# Proposal

## Why

The milestone Image generation (#954) wants the agent to build a generator from a wish, in the same form each time. Wishem ships no generator, so the agent needs a guide topic that gives the pattern and a complete example. The platform parts are on `main`: tasks and secrets (#948), the list of asset references and workbench assets (#955), the fake image service and the topic `pixellab` (#956), and a task result that adds assets (#1557).

## What Changes

- A new guide topic `generators` in `@thrashplay/wishem-agent`. It gives the pattern of the brief of #954: the generator component in the workbench, each result as a candidate (a workbench asset with an image component and a Generation component), the fields `outputs` and `picked`, the push through a `component` reference, the new product asset at the first result, out of date, and no call of the service at a rewind or a replay.
- The topic gives a complete example for the fake image service: the tool calls that add the component types, write the script with the task `generate` and the sidecar with the secret `pixellab`, write the React view, and add the generator. The code of the script and of the view are their own `ts` and `tsx` blocks.
- The example follows the rule of the `wish` argument (#1234): the `writeScript` call of a wish from the wish box gives `wish`. The topic also gives the change of a generator from the panel of its type, with no `wish`.
- A test checks that the `ts` and `tsx` blocks pass the real check process.
- A test with real processes runs the calls of the topic through the tool server of a workbench, with the fake image service and the key in the secret store. It does two generations, a change of the prompt, a rewind, and a replay. It runs on Node.js 24 and on Node.js 26.
- The test tool `call-tools.ts` of `workbench-app` gets `--topic <name>` and `--service <url>`, so that a person can build the example generator in a running workbench. A reference to an earlier result can be inside a text (`{{$n.path}}`).
- The system prompt tells the agent to read the topic `generators` before it builds a generator. The topic list of the README of `agent` and the glossary get the new terms.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/guide`: the topic `generators`, its pattern, its example and the checks of the example, the rule of `wish` in the example, the system prompt line, and the new name in the list of topics.
- `wishem/workbench/start`: `call-tools.ts` takes `--topic` and `--service`, and a reference to an earlier result can be inside a text.

## Impact

- Packages: `@thrashplay/wishem-agent` (the topic, the system prompt, the tests, the README), `@thrashplay/wishem-workbench-app` (`call-tools.ts`, the references, the test with real processes, its fixture, the README), and the dependents of `agent`: `@thrashplay/wishem` and `@thrashplay/wishem-docs-check`, and the dependent of `workbench-app`: `@thrashplay/wishem-three-renderers`. All are private.
- The blueprint: `nodejs/wishem/docs/glossary.md` gets **Generator**, **Candidate**, and **Generation component**.
- No new package, process, relationship, or import between packages.
- Not in scope: a generator that Wishem ships; the batch size and the list setting of #974 (design D8 names the seam); question 3 of #954, a failed push (#957); a second service.
