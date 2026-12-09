# Triage

T1-I1 | I | the select step of image-filters uses image, not bytes | fixed | text in generators.md, dad8c24b0
T1-M1 | M | image-filters reads the list with ref, generators does not | fixed | text in generators.md, dad8c24b0
T1-M2 | M | glossary term Generator is not true after the batch | fixed | glossary text, dad8c24b0
T2-M1 | M | no automated test sees the 10 ok lines of call-tools | fixed | process test, e1ada8629
T2-M2 | M | box 2.3 checked while one package test fails | fixed | all tests pass after 49b0ba860
T3-M1 | M | no task starts after restart is not bounded | fixed | a later failed generate bounds it, e1ada8629
