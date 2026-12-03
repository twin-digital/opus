T1-M1 | M | doc comments in three files are single-line | deferred | follow-up #1175
T1-M2 | M | any FolderError of codeFileExists gives the foreign-path text | deferred | spec silent on unreadable folder; follow-up #1175
T2-M1 | M | readTargetFolders has no caller outside tests | deferred | follow-up #1175
T2-M2 | M | guide.test.ts listed in tasks.md but not touched | deferred | no change needed by the spec; follow-up #1175
T2-M3 | M | query and removal warnings give empty result when no code part | deferred | spec silent, implementer choice kept; follow-up #1175
T3-I1 | I | post-rewind check of step 6 not shown failing | fixed | 45b9d767; re-review closed it with a break run
T3-M1 | M | weak assertion of play after rewind in step 4 | fixed | 45b9d767
T3-M2 | M | single-line doc comments in guide test and spec | deferred | follow-up #1175
T3-M3 | M | long file headers of the guide test and spec | deferred | follow-up #1175
T3-M4 | M | long sentence in designer-guide Undo | deferred | follow-up #1175
T3-M5 | M | spec scenario and design guide name Pulse for Counter, hub refuses | fixed | final review F-I2
T3-M6 | M | repeat of the long file header (M3) | deferred | follow-up #1175
F-I1 | I | a broken link, a folder, or a FIFO at a code path gave an input | fixed | lstat guard, one test for each kind
F-I2 | I | guide steps 1, 4, 6 and two spec scenarios did not give their real result | fixed | text of the final review
F-M1 | M | helper and foreign-path tests did not show that the guard stops an input | fixed | code that passes the check for the name
F-M2 | M | .e2e-write-guide/ not git-ignored | fixed | workbench-app .gitignore
F-M3 | M | each e2e-server --write-tools start leaves three folders | deferred | same class as #901 T6-M1; follow-up #1175
F-M4 | M | deferred Minors not on #1175 | fixed | the lead posts them on #1175
F-M5 | M | task boxes unchecked | fixed | each box checked
