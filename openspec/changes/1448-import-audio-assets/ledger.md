# Ledger

- T1 done: commit 566e9f56b, review T1-review.txt, 0 C, 0 I, 1 M.
- T2 done: commit 9319cc858, review T2-review.txt, 0 C, 0 I, 2 M.
- T3 done: commit 2e51110c5, review T3-review.txt, 0 C, 0 I, 1 M.
- T4 done: commits 244762cf6 and fix 4396c6e10, T4-review.txt, T4-rereview.txt; UI specs not run (lead runs). Next: T5, T6.
- T5 done: commit bb8ae5504, T5-review.txt, 0 C, 0 I, 3 M. Next: T6.
- T6 implemented: commit 828632689, T6-review.txt: 1 C, 1 I (changeset package names). STOP: escalated. Fix: in .changeset/1448-06-agent-import-types.md use @thrashplay/wishem and add @thrashplay/wishem-three-renderers.
- 9cc77c57f (lead): the changeset of T6 names @thrashplay/wishem and @thrashplay/wishem-three-renderers. T6-C1 and T6-I1 are fixed in this commit.
- d06766f4f: T4-M2 fixed (architecture render.mjs and its SVGs). The overlay text "Drop PNG files to add assets to the product" is not in the plan: reported, not changed.
- 44a00e023: the audio guide spec names its link function openGuideLink (the check e2e-link-ids.test.ts forbids openLink in a spec).
- T5 reviewed: bb8ae5504. The gate run needs --test-groups 2 (a shard of 6 gives vitest-config a group with only an excluded fixture and 0 tests).
- Ruling: (LEAD-3, opus a8cb3f4cd3b64b786) the gate of #1448 stays fail at b9bb2aa23: no waiver, no edit of receipts or gate.json. It waits for a flow-change PR that adds 'fixtures' to SKIP_DIRS in check-change.mjs. After it merges: rebase #1448, run check-change run --ui --test-groups 3 at the new HEAD, then review-gate.
- Gate pass at 2e182f8e5: review-gate.mjs reports GATE pass (changesets, receipt, guide, git status). The earlier ruling that the gate stays fail no longer holds.
- Final review at 2e182f8e5: 0 C, 3 I, 4 M. I-1 (architecture document), I-2 (ui-select map entry), I-3 (changesets), FR-M2, and FR-M3 are fixed on the branch. FR-M1 and FR-M4 stay open.
