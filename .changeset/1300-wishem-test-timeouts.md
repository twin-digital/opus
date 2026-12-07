---
'@twin-digital/vitest-config': patch
---

Give the packages in `nodejs/wishem/` a test limit of 20 s and a hook limit of 30 s, so a loaded CI runner does not time out a test that has the Vitest default limit of 5 s.
