---
issue: https://github.com/twin-digital/opus/issues/975
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

The milestone `[WSH] Static sprite pipeline` (#492) builds a chain of image steps: a generator, repair steps, measure steps, and one select step. Each step is a workbench component with a task. The task reads a list of images, works on each image, and pushes the new list into the next step. Today the agent must write the loop, the calls of `bytes.get` and `bytes.put`, and the notes by hand in each step, and each run decodes each image again. In step 5 of the milestone, a list of 4 images gets 4 more images, and the steps must not decode the 4 earlier images again. The agent also has no guide topic for such a step.

## What Changes

- The context of a task gets `eachImage(items, fn, options?)`. `fn` gets the bytes of one image. It gives new bytes, notes to add, or the reason to drop the image. `eachImage` gives the new list in the same order. It keeps `candidate`, adds the notes, and puts the new bytes. A dropped item stays in the list with the reserved note `dropped`. A later `eachImage` passes such an item through and does not call `fn` for it.
- `eachImage` keeps a cache in the task process. The key holds the script name, the digest of the script, the event, the place of the call in the run, the media type, the hash of the input image, and the values of the option fields of the step (each field that is not `image-list` and not `component`). A hit does not get, decode, or change the image. The cache lives only as long as its task process. A replay applies the recorded task results and runs no task, so it never uses the cache.
- The line of a task that called `eachImage` gives the counts, for example `wishem: the task changed of <component> ended (eachImage: 2 run, 2 from the cache)`.
- The guide gets the topic `image-filters` (title "Image filters"). It gives the three forms of a step (repair, measure, select), the item form and the note `dropped`, the push chain, the rules of `changed` and of a cycle, `eachImage` and its cache, the read and the write of PNG files with the workbench package `fast-png`, and the rule for an empty list. It has a complete example of each form. A test checks the three examples against the real types of `fast-png`. A test with real processes runs a chain of the three examples against the fake image service. The topic `tasks` and the system prompt point to the new topic.
- Question 1 of #492 (an empty list) is decided. The select step throws `No image to select: the list has no image that is not dropped.` Its task is then `failed` with that text, it pushes nothing, and the target keeps its last image.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/update/tasks`: the context of a task gives `eachImage`, its cache, and the counts in the line of a run.
- `wishem/scripts/script-contract`: the types of `eachImage`.
- `wishem/workbench/construct-manager`: a task process keeps one cache for its life, gives the digest of the script, and passes the counts to its parent.
- `wishem/agent/guide`: the topic `image-filters`, its examples and their tests, and the pointers of the topic `tasks` and of the system prompt.

## Impact

- `@thrashplay/wishem-scripts`: the types `EachImage`, `EachImageOptions`, `ImageListItem`, and `ImageResult`, and the member `eachImage` of `TaskContext`.
- `@thrashplay/wishem-update`: `runTask` gives `eachImage`. `createImageCache` is new. The outcome of a run holds the counts, and the task runner prints them.
- `@thrashplay/wishem-construct-manager`: the task process holds one cache, gives the script digest to `runTask`, and passes the counts to its parent. The relays of the tasks of product constructs pass them.
- `@thrashplay/wishem-agent`: the topic `image-filters`, one line in `tasks.md` and in the system prompt, and tests. `fast-png` becomes a devDependency (from the catalog) of `agent` and `workbench-app`.
- `@thrashplay/wishem-workbench-app`: a fixture project and a test with real processes.
- The architecture document and the READMEs of `scripts`, `update`, and `construct-manager` get the cache. No package, process, or relationship is added, so the diagrams do not change.
- The platform gets no image API. A step reads and writes PNG files with a package.
