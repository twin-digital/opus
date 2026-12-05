# Design record

This file holds the text that no implementer needs: the split of #956, the research of PixelLab, and the alternatives.

## The split of #956

The outline of 2026-12-05 found that the example generator of #956 needs a script with a task and a secret that a script can read. Main has neither:

- No code of `nodejs/wishem` has `task(`, `secrets`, `taskOf`, or `bytes.put`.
- The spec `wishem/scripts/script-contract` has "A script reaches no file, no process, and no secret", and the rule of #839 forbids the network in a script.
- The milestone `[WSH] Tasks` (#948) has the open sub-issues #949, #950, #951, and #952, and no change on `main`.

No smaller form of the example keeps each item of #956 true: a handler that calls the service breaks the script contract and the Agreed item of #954 "a rewind and a replay never call the service". The lead agent accepted the split: #956 keeps the fake image service, the topic `pixellab`, and decisions 1 and 2; the topic `generators`, its example, and its two tests moved to #1258 (blocked by #949, #950, #951, #952). The change keeps the name `956-generator-guide`.

## The research of PixelLab

On 2026-12-05 the planner read these public pages. It sent no project content, called no endpoint of the API, and used no key.

- `https://api.pixellab.ai/v1/docs`: the page has only the title `Pixel Lab API` for a reader with no script. No fact.
- A web search for the documentation of pixflux: it found `https://api.pixellab.ai/v2/openapi.json` and `https://www.pixellab.ai/pixellab-api`.
- `https://api.pixellab.ai/v2/openapi.json` (668100 characters): read in three parts (from 0, from 300000, and from 600000). It gave the authentication text and the `curl` example, the operation `create-image-pixflux` and its responses, the schemas `CreateImagePixfluxRequest`, `CreateImagePixfluxResponse`, `Base64Image`, `Usage`, the image size schema, `HTTPBearer`, and `servers` (`/v2`).
- `https://www.pixellab.ai/pixellab-api`: the table of the estimated prices.

The reader gives a summary made by a model, not the raw text. A name or a number can be wrong in a summary. The fake service and the topic use only the names that two parts agree on, or that the schema part gives. Before #957 calls the real service, the owner or #957 checks the request of the topic against one real call.

Other endpoints exist (`create-image-pixen`, `create-image-bitforge`, `generate-image-v2` with a job, and others). The topic gives only pixflux: it answers with the image (no job to poll), it gives a transparent background, and it is the endpoint of the prices of the brief of #954.

## Alternatives

- **The fake service as a test helper of `agent`.** Rejected: #949 tests the task runner in `update` or `construct-manager`, and a test package should not import the test files of `agent`. A package of its own costs one card in the package view and one dependency of `@thrashplay/wishem`.
- **A generic fake API (`POST /image` with a plain PNG body).** Rejected: the code of a generator for the fake service would then differ from the code for PixelLab, and the example of #1258 would not teach the call that the agent needs.
- **A PNG of the requested size.** Rejected: a test needs one known hash. One PNG with a size that differs from the request also shows that the size comes from the PNG.
- **Control of the bin over HTTP (hold, failNext).** Rejected: the tests that need the controls run the service in the process of the test. The bin serves a person who does a test guide.
- **The fake service in the container diagram.** Rejected: it is a test double, not a runtime unit of Wishem, as the browser server of the browser tests is not. When a generator of #1258 or #957 calls PixelLab, that change adds PixelLab as an external system to the system context diagram.
- **128 by 128 pixels by default.** Rejected: the same price, and smaller pixels at the same drawn size. A setting of the generator changes it.
- **A filter for the background.** Rejected: PixelLab gives a transparent background with `no_background`. A filter pipeline is #492.

## Open work in the same files

- #971 (`971-agent-package-tools`, in apply) adds the topic `packages` (Task 6) and changes `guide-topics.test.ts`. Its plan does not change `call-tools.guide.test.ts` or the two scenarios of the topic list. The second change to merge rebases and writes the list `assets, model-contract, packages, pixellab, renderers, script-api, sidecars, view-api, workbench-and-product` (sorted by name) in `TOPICS`, in `call-tools.guide.test.ts`, in the README table of `agent`, and in the two MODIFIED scenarios of `wishem/agent/guide` (the archive of the second change copies them from `main` again). If #971 merges first, this change adds `packages` to these four places before its archive.
- #1253 (`1234-stored-wish-status`) changes the guide spec requirement of the two places of a wish, the write tools, and `designer-guide.md`. No shared requirement or file of this change.
- #1231, #1255, and #1254 change the product page, the wish box, and the product build. No shared file.
- No open bug of the type `Bug` touches the guide topics or a fake service. #1012 (the alive check of guide tests uses `/proc`) is near: `cli.guide.test.ts` checks the end of the bin with the `exit` event and its code, not with `/proc`.
