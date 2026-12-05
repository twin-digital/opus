# Design record

This file holds the text that no implementer needs: the split of #956, the research of PixelLab, and the alternatives.

## The split of #956

The outline of 2026-12-05 found that the example generator of #956 needs a script with a task and a secret that a script can read. Main has neither:

- No code of `nodejs/wishem` has `task(`, `secrets`, `taskOf`, or `bytes.put`.
- The spec `wishem/scripts/script-contract` has "A script reaches no file, no process, and no secret", and the rule of #839 forbids the network in a script.
- The milestone `[WSH] Tasks` (#948) has the open sub-issues #949, #950, #951, and #952, and no change on `main`.

No smaller form of the example keeps each item of #956 true: a handler that calls the service breaks the script contract and the Agreed item of #954 "a rewind and a replay never call the service". The lead agent accepted the split: #956 keeps the fake image service, the topic `pixellab`, and decisions 1 and 2; the topic `generators`, its example, and its two tests moved to #1258 (blocked by #949, #950, #951, #952). The change keeps the name `956-generator-guide`.

## The research of PixelLab

On 2026-12-05 the planner, the plan review, and the plan fix read these public pages. They sent no project content, called no endpoint of the API, and used no key.

- `https://api.pixellab.ai/v2/openapi.json`: the operations `create-image-pixflux` and `create-image-pixen`, their schemas, the statuses, and the text of the API.
- `https://www.pixellab.ai/pixellab-api`: the table of the estimated prices.
- `https://www.pixellab.ai/llms.txt`: the rule of the default endpoint of a section.

A page reader gave text in parts, and a model made the summary of each part. The fake service and the topic use only the names that the schema parts give. Before #957 calls the real service, the owner or #957 checks the request of the topic against one real call.

## The choice of the endpoint

The topic gives `create-image-pixen`. It takes a text description, `image_size` (each side a multiple of 4, from 16 to 768), and `no_background`, and it answers with the image in the response. It meets decision 1 (each side from 32 to 400) and decision 2 (a transparent sprite).

| Endpoint                  | Price at 64 by 64 | Response             | Transparent                                                  | Sides                          |
| ------------------------- | ----------------- | -------------------- | ------------------------------------------------------------ | ------------------------------ |
| `create-image-pixen`      | $0.00718          | the image            | up to 65,536 px of area; no price published                  | multiple of 4; square under 32 |
| `create-image-pixflux`    | $0.00793          | the image            | price $0.0084; above 200 by 200 the result can have no alpha | any integer from 16 to 400     |
| `generate-image-v2` (Pro) | from $0.08        | a job (not verified) | not verified                                                 | not verified                   |

The docs list `generate-image-v2` first for the section Images. It is a Pro endpoint with a price of $0.08 for up to 256 by 256 pixels, and (not verified) a job to poll. The topic does not use it, because a job needs a second call and a poll that the first generator does not need. `create-image-pixen` is the second endpoint of the section, and it is cheaper than `create-image-pixflux` at 64 by 64. `create-image-pixflux` has an init image and a palette, which the topic does not use. A guide topic is easy to change, so the choice needs no decision of the owner.

## Alternatives

- **The fake service as a test helper of `agent`.** Rejected: #949 tests the task runner in `update` or `construct-manager`, and a test package should not import the test files of `agent`. A package of its own costs one card in the package view and one dependency of `@thrashplay/wishem`.
- **A generic fake API (`POST /image` with a plain PNG body).** Rejected: the code of a generator for the fake service would then differ from the code for PixelLab, and the example of #1258 would not teach the call that the agent needs.
- **A PNG of the requested size.** Rejected: a test needs one known hash. One PNG with a size that differs from the request also shows that the size comes from the PNG.
- **Control of the bin over HTTP, or a hold or delay option in the bin.** Rejected: the tests that need the controls run the service in the process of the test. The bin serves a person who does a test guide, and that person cannot hold a response.
- **The fake service in the container diagram.** Rejected: it is a test double, not a runtime unit of Wishem, as the browser server of the browser tests is not. When a generator of #1258 or #957 calls PixelLab, that change adds PixelLab as an external system to the system context diagram.
- **128 by 128 pixels by default.** Rejected: a higher price ($0.00793 against $0.00718 for `create-image-pixen`), and smaller pixels at the same drawn size. A setting of the generator changes it.
- **The reasons of decisions 1 and 2.** At the same drawn size, 64 pixels give larger pixels, which is the look of a pixel-art sprite. One source of the size (the PNG) cannot disagree with a second one. PixelLab gives a transparent background with `no_background`, so a sprite needs no filter. A filter pipeline is #492.

## Open work in the same files

- #971 (`971-agent-package-tools`, in apply) adds the topic `packages` (Task 6) and changes `guide-topics.test.ts`. It also changes `nodejs/wishem/CLAUDE.md`, `docs/architecture/README.md`, `render.mjs`, `workbench-archive/package.json`, `agent/README.md`, and `pnpm-lock.yaml`. The second change to merge rebases and writes the list `assets, model-contract, packages, pixellab, renderers, script-api, sidecars, view-api, workbench-and-product` (sorted by name) in `TOPICS`, in `call-tools.guide.test.ts`, in the README table of `agent`, and in the two MODIFIED scenarios of `wishem/agent/guide`. The archive of the second change copies them from `main` again. If #971 merges first, this change adds `packages` to these four places before its archive. A conflict in the shared files is a text conflict: keep both sides.
- #1253 (`1234-stored-wish-status`) changes `agent/src/guide-topics.test.ts`, `agent/README.md`, and the requirement of the two places of a wish in `openspec/specs/wishem/agent/guide/spec.md`. That requirement is not a MODIFIED requirement of this change. After #1253 merges, the archive of this change copies the MODIFIED requirements from `main` again.
- #1231, #1255, and #1254 change the product page, the wish box, and the product build. No shared file.
- No open bug of the type `Bug` touches the guide topics or a fake service. #1012 (the alive check of guide tests uses `/proc`) is near: `cli.guide.test.ts` checks the end of the bin with the `exit` event and its code, not with `/proc`.
