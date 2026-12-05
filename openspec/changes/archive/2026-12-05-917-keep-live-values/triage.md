T1-M1 | M | ReplaceDefinitionsPayload export is out of alphabetical order | fixed | ruling C3, export moved
T2-I1 | I | no test for the requires comparison of fieldKept | fixed | tests added for each comparison, re-review clean
T2-M1 | M | design D3 says first always holds dropped types, spec says one input | fixed | ruling C2, design D3 and spec follow the code
T2-M2 | M | doc comment paragraph reads as part of step 9 | fixed | paragraph moved before the step list
T3-I1 | I | no test for a warn rule in script-api.md | fixed | tests added; superseded by the rule of the second fix
T3-I2 | I | system prompt test misses other warn wordings | fixed | tests widened; superseded by the rule of the second fix
T3-M1 | M | no test for the D5 sentences on removed and new values | fixed | test added, killed by mutation
T3-M2 | M | D5 wording has an unclear pronoun and omits accept and requires | fixed | ruling C3, D5, guide and spec reworded
T3-I3 | I | warn wordings outside the verb list still pass | fixed | wide verb rule and allowlist added
T3-I4 | I | four plain warn-the-designer wordings still pass | fixed | ruling C1: guard scoped to the removed sentences of main and the new text; lead closed it as Minor
T3-M3 | M | removed sentence on addEntity and others missing from the test list | fixed | sentence added to the list
T3-M4 | M | each removed sentence checked only in its own file | fixed | each sentence checked in script-api.md and in the system prompt
T4-M1 | M | count checks run before the last input of the batch is awaited | deferred | follow-up (lead files the issue)
T5-I1 | I | test reads the model of the workbench, not the store of play | fixed | reads of play added; re-review clean, 7 mutations killed
T5-I2 | I | count read of play before play applied the inputs | fixed | wait on an event of play before each read; re-review clean
