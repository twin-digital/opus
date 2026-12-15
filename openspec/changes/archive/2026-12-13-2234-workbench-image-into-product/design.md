# Design

## Context

The workbench construct has two byte indexes in one hub: `bytes` (the workbench store) and `product-bytes` (the store `product`). Each store refuses an input whose `bytes` value or item image has no entry in its own index (`checkBytes` in `core/src/store.ts`, `bytesProblems` in `core/src/byte-index.ts`). A byte index only grows in a session.

- A task put (`taskBytesOf` in `workbench-app/scripts/start.ts`) goes to each byte storage of the construct. So a task can write its hash into a product asset.
- `putImage` (`agent/src/tools/image-tool.ts`) goes to `context.bytes[target]` only. So a hash of `putImage` for the workbench is not in `product-bytes`.
- A pure handler of the workbench can write through a ref into the store `product`. When the hash is not in `product-bytes`, the store refuses the write, and the update subsystem holds a fault in the part `update` (`fault`, with `seq`). The fault stays until `update/resume`. A reload of the scripts does not clear it.
- A change tool calls `submit` in `agent/src/tools/change.ts`. Its result does not read the part `update`. `reply` does not read it.

The trace of trial run `r01-20261212T1500Z` is in the comment on #2234.

## Goals / Non-Goals

**Goals:**

- A hash of `putImage` for the workbench can go into a product asset from a pure handler, with no fault.
- The agent gets each held fault in the result of the tool call after which the fault is held, and in the result of `reply`.

**Non-Goals:**

- A tool of the agent that resumes a script.
- A copy of bytes by the hub from `bytes` into `product-bytes` for each write into the product. The bytes are files of the storage of each model folder, and the hub does not copy files.
- A change of the fault text of the store.

## Decisions

### D1: putImage for the workbench keeps the bytes in each byte storage

When the target is `workbench` and `context.bytes.product` exists, `putImage` calls `put` on the workbench writer, then on the product writer, with the same data, media type, and `name`. This is the rule of a task put. The result gives the hash and the entry of the workbench put.

- When the second put refuses or throws, the result is the error result of that put, as for the first put. The bytes of the first put stay. An unused byte entry is harmless, as for a task put that fails at its second store.
- When the two hashes are not equal, the result is the error result `The byte storages gave different hashes for the same image.` (A guard: the two storages use the same hash function.)
- `onImageCall` is called one time, after the two puts.
- With the target `product`, or with no product, `putImage` is as before.

Alternative: put into the product only when a later write needs it. The tool cannot know this. Rejected.

### D2: Each result of `submit` holds the fault that the part `update` holds

After an accepted input, `submit` reads the part `update` of the hub. When `fault` is not `null`, the result holds:

```ts
fault: {
  script: string
  event: string
  entity: string
  component: string
  message: string
  seq: number
}
```

`seq` is the input that caused the fault. It can be earlier than the `seq` of the result. So after a reload that keeps the fault, the result of `writeScript` names it. This is the case of the trial: four reloads had no effect, and no result said so.

Draft PR #2252 gives `fault` only when its `seq` is the `seq` of the input. This design gives it for each held fault. Task 2 takes the code and the test of #2252 and changes this rule.

An entity or a component that the fault does not have is the empty string, as in the part `update` (a fault of `update/start` has no entity and no component).

### D3: The result of `reply` holds the held fault

`reply` keeps the answer as before. When the part `update` holds a fault, the result is `{ answer, fault }` with the keys of D2. The tool description of `reply` says: when the result holds `fault`, a script is stopped; correct the script if the wish caused it, call `reply` again, and name the fault and the button Resume in the text.

The result is not an error, because the designer can resume and the answer is still correct.

### D4: The guide

- Topic `assets`, section "The tool putImage": with the target `workbench`, the bytes also go into the byte storage of the product, so a workbench script can write the hash into a product asset.
- Topic `script-api`, section of the fault: a tool result with `fault` means that a script is stopped. A reload does not clear a fault. Only the designer resumes it with Resume.
- The tool descriptions of `putImage` and `reply` in `src/mcp.ts` say the same in one sentence each.

## Interfaces

Package `@thrashplay/wishem-agent`, `src/tools/change.ts`:

```ts
/** A fault that the part `update` holds. */
export interface HeldFault {
  readonly script: string
  readonly event: string
  readonly entity: string
  readonly component: string
  readonly message: string
  readonly seq: number
}

/** The fault that the part `update` of the hub holds, or `undefined`. */
export const heldFault: (port: ToolContext['port']) => HeldFault | undefined
```

The value of an accepted `submit` result gets the optional key `fault: HeldFault`. The value of a `reply` result gets the optional key `fault: HeldFault`.

## Examples

The result of `setField` after a pure handler faulted at that input:

```json
{
  "ok": true,
  "seq": 88,
  "fault": {
    "script": "ArtGenerator",
    "event": "changed",
    "entity": "e_4c1d6a50-2b6e-4f1a-9a57-0d3c9e1f7a21",
    "component": "c_27a3bee6-48d5-4d70-811e-4d3f90bc32ea",
    "message": "Asset a_67b9b1ac-58d2-497b-8e53-4675050626e4 has the value \"sha256-27f7…\" for the field \"bytes\" of \"Image\", and the byte index \"product-bytes\" has no bytes with that hash",
    "seq": 88
  }
}
```

The result of `writeScript` that reloads the script while the fault stays: the same `fault`, with `"seq": 88`, and the result `seq` is 95.

## Failure Modes

| Failure                                                                    | Result                                                      | Recovery                                                                                            |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The product put of D1 refuses (for example the hub stops)                  | Error result of the product put; the workbench bytes stay   | The agent calls `putImage` again. A put is idempotent: the same bytes give the same hash and entry. |
| The product put of D1 throws                                               | Error result `The byte storage could not keep the image: …` | As above.                                                                                           |
| The two puts give different hashes                                         | Error result of D1                                          | None needed: a guard for a fault of the storage.                                                    |
| The part `update` is not in the joined state (a construct with no scripts) | No `fault` key                                              | None.                                                                                               |
| A rewind removes the fault after the result                                | The result named a fault that is gone                       | The next result has no `fault`.                                                                     |

Both puts are idempotent. `submit` and `reply` read the state only.

## Package Impact

| Package                            | Published | Bump  | Why                                                                                                                                                                                                 |
| ---------------------------------- | --------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | `putImage` for the workbench keeps the bytes in the product (changeset `2234-01`); `fault` in each result of `submit` (`2234-02`); `fault` in the result of `reply` and the guide text (`2234-03`). |
| `@thrashplay/wishem-workbench-app` | private   | patch | It runs the tool server of the agent, so its agent gets the new results (changeset `2234-04`, the dependent bump). Its new tests and fixture change no code of `src/`.                              |

## The test guide

The steps run the real workbench, its script process, and its tool server with `scripts/call-tools.ts`. Run each command from the root of the worktree, in one shell. Each expected result is the result after the change.

The automated tests of the steps:

- Step 3: test A of `workbench-app/src/start.workbench-image.test.ts` (Task 1).
- Steps 4 and 5: `workbench-app/src/start.held-fault.test.ts` (Task 2).
- Step 6: the reply case of `workbench-app/src/start.held-fault.test.ts` (Task 3).

1. Build the dependencies, make a copy of the fixture `refs-write`, and write the calls:

   ```bash
   node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter '@thrashplay/wishem-workbench-app^...'
   G=$(mktemp -d); F=nodejs/wishem/workbench-app/tests/fixtures/refs-write
   cp -r nodejs/wishem/workbench/model "$G/model"; cp -r $F/model/. "$G/model/"
   cp -r nodejs/wishem/sample-product/model "$G/product"; cp -r $F/product/. "$G/product/"
   cp -r $F/scripts "$G/scripts"
   cp -r nodejs/wishem/sample-product/scripts "$G/product-scripts"; cp -r $F/product-scripts/. "$G/product-scripts/"
   C=c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a; P=fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d
   T=fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f; A=c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a
   Z=sha256-0000000000000000000000000000000000000000000000000000000000000000
   cat > "$G/calls.json" <<EOF
   [
     {"tool":"setField","arguments":{"target":"workbench","component":"$C","field":"$T","value":"$A"}},
     {"tool":"putImage","arguments":{"target":"workbench","pixels":{"palette":{".":"transparent","a":"#5b6068"},"rows":[".a","a."],"scale":2}}},
     {"tool":"setField","arguments":{"target":"workbench","component":"$C","field":"$P","value":"\$2.hash"}},
     {"tool":"setField","arguments":{"target":"workbench","component":"$C","field":"$P","value":"$Z"}},
     {"tool":"readScript","arguments":{"target":"workbench","name":"Generator"}},
     {"tool":"writeScript","arguments":{"target":"workbench","name":"Generator","code":"{{\$5.code}}// Step 5.\\n"}},
     {"tool":"reply","arguments":{"text":"The script Generator is stopped. Press Resume.","changes":[{"target":"workbench","text":"The prompt and the script Generator changed."}],"assumptions":[]}}
   ]
   EOF
   ```

   Result: each command ends with no error.

2. Run the calls:

   ```bash
   timeout -s INT 90 node nodejs/wishem/workbench-app/scripts/call-tools.ts --model "$G/model" --product "$G/product" \
     --scripts "$G/scripts" --product-scripts "$G/product-scripts" --no-view-types --port 0 --hub-port 0 \
     --calls "$G/calls.json" > "$G/run.log" 2>&1; echo $?; cat "$G/run.log"
   ```

   Result: the log holds a line `ok` for each of the calls 1 to 7 and the line `wishem: the calls are done`. The workbench stays active until the time limit stops it, so the exit code is `124`.

3. Read the result of the call 3 and the files of the product:

   ```bash
   H=$(grep 'call 2 putImage' "$G/run.log" | grep -o 'sha256-[0-9a-f]\{64\}' | head -1)
   grep 'call 3 setField' "$G/run.log"; ls "$G/product/.wishem/blobs" | grep "$H"; grep -c "$H" "$G/product/state.json"
   ```

   Result: the line of the call 3 has no key `fault`. The blobs of the product hold the hash. The count is `1`: the product asset `a_5f0e1d2c` holds the hash.

4. `grep 'call 4 setField' "$G/run.log"`. Result: the line holds `fault` with `"script":"Generator"`, a `message` with `the byte index "product-bytes" has no bytes with that hash`, and a `seq` equal to the `seq` of the result.

5. `grep 'call 6 writeScript' "$G/run.log"`. Result: the line holds the `fault` of step 4 with the `seq` of the call 4, and the `seq` of the result is greater.

6. `grep 'call 7 reply' "$G/run.log"`. Result: the line holds `answer` and the `fault` of step 4.

## Owner decisions

The rulings of the plan review decide each one.

- **O1: Done items 1 and 2 of #2234.** Decided (ruling 2234-plan R1). The trace shows that the removal of an asset is not the cause. Item 1 of the issue is "The cause is reproduced in a test: `putImage` for the workbench puts an image in the workbench byte index only, and a pure handler of the workbench writes its hash through a ref into a product asset." Item 2 is "A pure handler of the workbench writes the hash of a `putImage` for the workbench into a product asset, and the script does not stop." Task 1 keeps test B, which checks the old item 2.
- **O2: A tool of the agent that resumes a script.** Decided (ruling 2234-plan R2): not in this change. With D2 and D3 the agent names the fault and the button Resume.
- **O3: A hint in the fault text of the store** when the hash is in the other byte index of the construct. Decided (ruling 2234-plan R3): not in this change. D1 closes the path of the trial, and a hint needs a new option of the store.
- **O4: Draft PR #2252.** Decided (ruling 2234-plan R4): close it when the implementation PR of #2234 opens, and keep the branch `2234-bug` until that PR is merged. Task 2 takes its code.

## Risks / Trade-offs

- D1 puts bytes into the product that no product asset may use. A task put does this already. The asset files of the product are made only for a value of an asset, so the product folder gets no new asset file from an unused put.
- D2 gives the same fault in many results until the designer resumes. This is intended: each test of the agent has no effect while the fault is held.
