# Ledger — 550-release-workflow (plan only)

Planner (opus): commit 92e75814, 4 tasks, Q1-Q6 in design Open questions. Empty changeset e0a1b60f. finish-check ok. Draft PR #850. Plan review dispatched (opus).
Ruling: the Question issue waits for the plan review, so that it gives the final options — cost if wrong: a later Question issue.
Plan review (opus): With fixes. 4 Important (I1 split make and publish jobs, read vs write token; I2 the target repo of publish; I3 turbo inputs of the release tests; I4 a second hold point after run.mjs prints its page line, SIGTERM and SIGINT), 18 Minor (plan-review.txt). Ruling: the revision takes the 4 Important and each Minor, because the plan has no code yet — cost if wrong: one more revision. Revision dispatched (opus, fresh, openspec-update-change).
Revision (opus): 4da7e40e, 22 of 22 findings fixed; Q7 added. Scoped re-review dispatched (sonnet).
Revision re-review (sonnet): I1-I4 FIXED, no Minor left. New: N1 Important (stale text: the draft is made a prerelease after the checks, at spec.md:123, proposal.md:28, design.md:672, 792, tasks.md:43, and a break-test mutation), N2-N4 Minor. Ruling: one small text fix (sonnet) for N1-N4 and one scoped re-review (sonnet), because N1 is a contradiction of text in a plan with no code — cost if wrong: one more text round.
Question #851 made (Q1-Q7), milestone 12, project 6.
Text fix (sonnet): c9741a9b (N1-N4). Scoped re-review dispatched (sonnet).
Text fix re-review (sonnet): N1, N2, N4 FIXED; N3 PARTLY (reference D3 should be D2), fixed by the lead agent in d11e2cfe. PR #850 ready. Question #851.
