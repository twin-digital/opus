---
'@thrashplay/wishem-designer-driver': patch
---

`wait-reply` of the designer driver returns at once with exit code 3 when a question waits for an answer, and prints the question and its buttons. A wish has one line in the wish log (#2271).
