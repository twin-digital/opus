T1-M1 | M | ReplaceDefinitionsPayload export is out of alphabetical order | deferred | follow-up (cosmetic, lead files the issue)
T2-I1 | I | no test for the requires comparison of fieldKept | fixed | tests added for each comparison, re-review clean
T2-M1 | M | design D3 says first always holds dropped types, spec says one input | deferred | follow-up: lead aligns design.md D3 with the spec scenarios
T2-M2 | M | doc comment paragraph reads as part of step 9 | fixed | paragraph moved before the step list
T3-I1 | I | no test for a warn rule in script-api.md | fixed | tests added; superseded by the rule of the second fix
T3-I2 | I | system prompt test misses other warn wordings | fixed | tests widened; superseded by the rule of the second fix
T3-M1 | M | no test for the D5 sentences on removed and new values | fixed | test added, killed by mutation
T3-M2 | M | D5 wording has an unclear pronoun and omits accept and requires | deferred | follow-up: lead decides the D5 wording (design text)
T3-I3 | I | warn wordings outside the verb list still pass | fixed | wide verb rule and allowlist added
T3-I4 | I | four plain warn-the-designer wordings still pass | escalated | open after two fix rounds; a sentence rule on the word designer needs the lead
