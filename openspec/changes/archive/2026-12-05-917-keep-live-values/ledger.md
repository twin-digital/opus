# Ledger 917 (sublead 1, tasks 1 to 5)

Start head 30c3de27. Resume point: the last line below.

T1: implementer started at head 30c3de27
T1: implementer+review done (1 Minor deferred). Shipping. Next: T2.
T2: implementer done. Deviation: D3 splits first/removals/last only when a before component has a dropped type; else one replace-definitions (spec scenarios 'A removed component type', 'An undo of a new component type' say one input). Reviewer to judge.
T2: review+fix+re-review clean; shipping. Next T3.
T3: implementer done; review next.
T3: implemented, 2 fix rounds; STOP: T3-I4 (Important) open after two fix rounds, escalated. The tests guard the warn rule by a verb list; four plain wordings pass. Option for the lead: fail each sentence with "designer" that is not on the allowlist. T3 work pushed as is.
T4, T5: not started. Resume at T3 decision, then T4.
Sublead 2: rulings C1-C3 done (fixer + re-review T3, 2 Minor fixed, one unit test added for a new type and its component). Next: T4.
T4: implementer+review done (1 Minor deferred, node 24 and 26 pass). Shipping. Next: T5.
T5: implementer+review+fixer+re-review clean; shipping. T1-T5 done.
