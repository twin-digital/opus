# Ledger of #901 (sublead 1)

Start head 69ed1e7b, merged origin/main 18d315e7. Tasks 1 to 6.

Task 1: complete (ab728e1c..4ab2338e; review .superpowers/t1-review-report.txt, re-review clean). Note: agent tests do not call host-nodejs describeBytes (no dependency); reviewer ran it by script and it passes. Implementer hand-wrote an XML tokenizer in image.ts (no parser in repo).
Task 2: complete (bacaf908..a69a1a8b; review + re-review). Notes: tasks.md says 20 tools after T2, real count 18 (T3 adds 2, total 20). putImage result keys follow design and spec scenarios (flat mediaType/width/height). Agent tool count test names 18 until T3.
Task 3: complete (fbe7f345..407e0650; review + re-review clean). Node 26 tests run by direct vitest by reviewer (pnpm uses Node 24 by default).
Task 4: complete (1c711bae..10c815b6; review: 1 Minor deferred, no fix round). Node 26 direct vitest.
Task 5: implementer done (c5e090e1..9883b64e, report .superpowers/t5-impl-report.txt, brief for the review ready at .superpowers/t5-review.txt). STOPPED before the review: resources over limit after one wait (memory 81 %, throttling 60.9 % at 05:25Z). Resume: run the T5 review, then T6. .superpowers/ is not committed; the review brief text is regenerable from tasks.md.
Deviation (lead ruling): docs/concepts.md line 122 'The agent has no tool that adds an asset.' changed to name addAsset and putImage; the sentence beside it did not say the same.
Task 5: complete (c5e090e1..80052ba5; review 3 Minor, no fix round). call-tools.guide.test passes on Node 26 after build (no Docker needed).
Task 6: complete (9ddca76c..1b4d36f2; review 1 Minor deferred, no fix round). Workbench-app tests 88 files/1402 on Node 26 and 24; lint, typecheck ok; agent-ring spec ran in Docker Chromium (other Playwright files not run). Changeset 901-agent-asset-tools.md added (agent minor, workbench-app patch, workbench-archive patch).
Deviations for the lead: (1) design.md test guide step 4 says the stage draws the PNG ring after the rewind to S10-1; that rewind also undoes Run and Pause of step 3, so the stage shows "Not running"; the spec presses Run and Pause again before it checks the PNG ring. design.md step 4 text needs this. (2) vitest timeout of the guide test is 150 s, not 90 s (limits sum to 105 s). (3) workbench-app README has no agent-ring entry (not named by the task).
Comments for the lead to post (not posted):
#894, answer to question 3: the agent keeps both forms. putImage takes `pixels` (a grid, gives PNG; the form of a sprite, because PixiJS and Godot draw no SVG) or `svg` (checked allow list); addAsset then adds the asset; the topic `assets` of the guide tells the rule.
#877, step of the real model (add if the comment of that step is absent): in the wish box type 'make me an iron ring sprite'; the agent calls `guide` `assets`, `putImage` with `pixels`, `addAsset`, and `addEntity` or `addComponent` with a `Sprite`; the ring appears on the stage; one undo removes the last change.
