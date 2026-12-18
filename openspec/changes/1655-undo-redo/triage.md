T1-I1 | I | no five-run result line in the implementer report | fixed | 2 under-load runs added by the fixer, all 5 runs pass, no code change
T1-M1 | M | polling waits in the new attach case have no own limit | deferred | follow-up in the Minor log
T2-M1 | M | report names Task 3 as owner of attach.ts, it is Task 4 | deferred | follow-up in the Minor log
T3-M1 | M | set-asset-name with empty name falls back to an entity | deferred | follow-up in the Minor log
T3-M2 | M | the cut at 24 characters is ambiguous in D5 | deferred | follow-up in the Minor log
T4-I1 | I | redoNext of the guide test can read a stale next | fixed | redoNext waits for the next step to change; 5 runs pass
T4-I2 | I | press helper of the play case can read a stale last | fixed | press waits for the report after done; 5 runs pass, re-review clean
T4-M1 | M | report gives counts, not each result line of the 5 runs | deferred | follow-up in the Minor log
T4-M2 | M | play case checks Color, not x 10 after the undo | deferred | follow-up in the Minor log
T5-I1 | I | narrow specimen is 30rem, bar scrolls sideways at 320 px | fixed | labels wrap, layout test at 320 px fails first; re-review clean
T5-M1 | M | wrap test checks class names, not a layout | deferred | follow-up in the Minor log
T6-I1 | I | asset-tools guide test counts 8 inputs, expects 5 | fixed | changes/report filtered (d7edc478f); re-review clean
T6-I2 | I | no changeset names workbench-archive | escalated | ruling r4 invalid, the package is @thrashplay/wishem, already in a 1655 changeset
T6-I3 | I | typecheck error TS2345 in ProductTool.pipeline.test.tsx line 387 | fixed | lead inline: 1-line type fix at line 272, typecheck clean
