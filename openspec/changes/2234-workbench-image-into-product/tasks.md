# Tasks

Task 3 needs Task 2. Task 1 and Task 2 are independent.

Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The changesets follow `~/.claude/rules/changesets.md`.

## Task 1: putImage for the workbench keeps the bytes in the product

Read: "Context", D1, "Failure Modes", "Package Impact", O1; spec wishem/agent/tool-server "putImage for the workbench also keeps the bytes in the product".

Files: `nodejs/wishem/agent/src/tools/image-tool.ts`, `nodejs/wishem/agent/src/tools/image-tool.test.ts`, `nodejs/wishem/workbench-app/src/start.workbench-image.test.ts` (new), `nodejs/wishem/workbench-app/tests/fixtures/refs-write/scripts/Generator.ts`, `.changeset/2234-01-put-image-workbench-into-product.md`, `.changeset/2234-04-workbench-app-agent-results.md`
Interfaces: none for the other tasks.

- [ ] 1.1 In the fixture `refs-write`, change the `changed` handler of `Generator.ts`: when `prompt` starts with `sha256-`, it writes `prompt` itself into `target.image`; other values keep the map `IMAGES`. Verify that `start.refs.test.ts` still passes.
- [ ] 1.2 Write the failing test `start.workbench-image.test.ts`, on the model of `start.refs.test.ts` and `start.put-image.test.ts` (the real construct, the fixture `refs-write`, the tool server). Test A (the trial): `putImage` for `workbench` with `pixels`, then set `prompt` of the Generator to the hash; expect no fault in the part `update`, the hash in the product sprite, and an entry in `product-bytes`. Test B (done item 2 as written): add a product asset with an image, let the Generator write the image of a different product asset, remove the first asset with `removeAsset`, set `prompt` again; expect no fault. Show that test A fails with the fault text `… the byte index "product-bytes" has no bytes with that hash`. Test B may pass before the code: record its first result in the report.
- [ ] 1.3 Write failing unit tests in `image-tool.test.ts`: with the two writers, a `workbench` call puts into each with the same data, media type, and name, in the order workbench then product; a `product` call puts only into the product; a workbench call with no product writer puts only into the workbench; a refused or throwing second put gives its error result; two different hashes give the error text of D1; `onImageCall` is called one time. Verify they fail.
- [ ] 1.4 Implement D1 in `image-tool.ts`. Verify the tests of 1.2 and 1.3 pass with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-agent test` and the one workbench-app test file. Run the workbench-app test 5 times: 3 plain runs and 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`.
- [ ] 1.5 Add the changesets `2234-01` (agent, minor) and `2234-04` (workbench-app, patch: it runs the tool server of the agent). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint --filter @thrashplay/wishem-agent --filter @thrashplay/wishem-workbench-app` passes.

## Task 2: Each result of submit gives the held fault

Read: "Context", D2, "Interfaces", "Examples"; spec wishem/agent/tool-server "A tool result gives the held fault".

Files: `nodejs/wishem/agent/src/tools/change.ts`, `nodejs/wishem/agent/src/tools/change.test.ts`, `nodejs/wishem/agent/src/tools/write-code.test.ts`, `.changeset/2234-02-held-fault-in-tool-result.md`
Interfaces: produces `HeldFault` and `heldFault(port)` (Task 3 uses them in `reply`).

- [ ] 2.1 Take the test of commit `82b443e06` (branch `2234-bug`, draft PR #2252) into `change.test.ts`. Change it to expect `seq` in `fault`. Add failing tests: a fault of an earlier input gives `fault` with that `seq` in the result of a later `setField`; a `writeScript` result while the part `update` holds a fault gives `fault`; a part `update` with `fault: null`, or no part `update`, gives no key `fault`. Verify they fail.
- [ ] 2.2 Implement D2: export `HeldFault` and `heldFault` from `change.ts`, and add `fault` to each accepted result of `submit`. Verify the tests of 2.1 pass with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-agent test`.
- [ ] 2.3 Add the changeset `2234-02` (agent, minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint --filter @thrashplay/wishem-agent` passes.

## Task 3: reply gives the held fault, and the guide tells the agent

Read: D3, D4, "Interfaces"; spec wishem/agent/tool-server "The result of reply gives the held fault"; spec wishem/agent/guide "The topic assets says that a workbench image of putImage can go into the product", "The topic script-api gives the fault in a tool result".

Files: `nodejs/wishem/agent/src/tools/reply.ts`, `nodejs/wishem/agent/src/tools/reply.test.ts`, `nodejs/wishem/agent/src/mcp.ts`, `nodejs/wishem/agent/guide/assets.md`, `nodejs/wishem/agent/guide/script-api.md`, `nodejs/wishem/agent/src/guide-topics.test.ts`, `.changeset/2234-03-reply-held-fault.md`
Interfaces: consumes `heldFault` of Task 2.

- [ ] 3.1 Write failing tests: in `reply.test.ts`, the two scenarios of "The result of reply gives the held fault"; in `guide-topics.test.ts`, the scenario of each of the two guide requirements, and that the descriptions of `putImage` and `reply` in `mcp.ts` hold the sentences of D4 and D3. Verify they fail.
- [ ] 3.2 Implement D3 in `reply.ts`, and D4 in `assets.md`, `script-api.md`, and `mcp.ts`. Verify the tests of 3.1, `guide-examples.test.ts`, and `guide.test.ts` pass with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-agent test`.
- [ ] 3.3 Add the changeset `2234-03` (agent, minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent` passes.
