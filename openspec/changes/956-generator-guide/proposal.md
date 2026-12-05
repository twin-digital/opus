---
issue: https://github.com/twin-digital/opus/issues/956
milestone: https://github.com/twin-digital/opus/milestone/29
---

# Proposal

## Why

The milestone `[WSH] Image generation` (#954) lets the agent build a generator that calls PixelLab. The agent cannot read the web, so it needs a guide topic with the API of PixelLab. The automatic tests of the milestone, and of the milestone `[WSH] Tasks` (#948), must not call the real service. They need a local service that needs a key, returns a known PNG, and logs each request. Main has neither. The brief of #954 also leaves two questions open (the size of an image and a transparent background). The topic records the decisions.

## What Changes

- A new private package `@thrashplay/wishem-fake-image-service`. It starts a local HTTP service on `127.0.0.1` with port 0 by default. The service accepts the request form of PixelLab (`POST /v2/create-image-pixflux` with a bearer key), refuses a request with no key or a wrong key, returns one known PNG, and logs each request. The log never holds the value of the key. A test can hold the responses, release them, wait for the next request as an event, and make the next response an error. The bin `wishem-fake-image-service` starts the service in a process for a test guide.
- A new guide topic `pixellab` in `@thrashplay/wishem-agent`: the endpoint, the authentication, the request, the response, the errors, and the price, with the URL and the date 2026-12-05 of each fact, and the mark "not verified" for each fact that the planner could not verify. It records decision 1 (the size of an image) and decision 2 (a transparent background) of #954. A test sends the request example of the topic to the fake service, and the service accepts it.
- The list of guide topics and the text of an unknown topic name `pixellab`.
- The architecture document shows the new package in the package dependency view. `@thrashplay/wishem` depends on it, and `docs-check` tests with it, as for each Wishem package.

## Capabilities

### New Capabilities

- `wishem/image-generation/fake-image-service`: the local stand-in for an image service: its request form, the key, the known PNG, the request log, the controls of a test, and the bin.

### Modified Capabilities

- `wishem/agent/guide`: the topic `pixellab`, and the list of topics with `pixellab`.

## Impact

- New package `nodejs/wishem/fake-image-service`.
- `agent`: `guide/pixellab.md`, `src/guide-topics.test.ts`, a new test `src/guide-pixellab.test.ts`, `README.md`; a new development dependency on the fake service.
- `workbench-app`: the expected error text in `src/call-tools.guide.test.ts`.
- `workbench-archive` (`@thrashplay/wishem`) and `docs-check`: one new dependency each.
- Docs: `docs/architecture/render.mjs`, `packages-{light,dark}.svg`, the architecture README, `nodejs/wishem/CLAUDE.md`, `docs/glossary.md`, the root README list.
- No new runtime unit of Wishem, no change of the container diagram or of the system context diagram, no new input, and no new port number.
