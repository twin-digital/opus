T1-I1 | I | rewind tests could not fail under the in-place break | fixed | second first file removed by last input; 5 tests fail under the break; re-review clean
T1-M1 | M | name limit of 128 counts code points, not pinned by a test | deferred | follow-up #1175: the unit (code points or bytes) is for the lead to decide
T1-M2 | M | one-line doc comments in code.ts | fixed | all made multi-line; re-review clean
T2-I1 | I | boundary test used an invalid second helper name | fixed | valid pair a.js and a.json; fails under the break; re-review clean
T2-I2 | I | no test for a sidecar with no code file | fixed | test added, fails under a break; re-review clean
T2-M1 | M | one-line doc comments | fixed | all made multi-line; re-review clean
T2-M2 | M | invisible BOM literal in a test | fixed | written as the BOM escape; re-review clean
T2-M3 | M | readScriptDigests reads code files of a folder with no script | deferred | follow-up #1175: spec gap in D3 and script-contract, for the lead to decide
T3-I1 | I | bytes of held files did not count toward the 4 MiB read | fixed | every byte counts; test with spy; re-review clean
T3-M1 | M | FIFO child test ran dist, not src | fixed | child runs src with type stripping; Node.js 24 and 26
T3-M2 | M | races cells with no expectation passed at once | fixed | cells filtered; dead ternary removed
T3-M3 | M | put-back test asserted only inside a condition | fixed | asserts the condition; fails under break R3
T3-M4 | M | hardLinks false table did not assert old text kept | fixed | assertions added for inplace, rename, rmnew
T3-M5 | M | one-line doc comments | fixed | all made multi-line
T3-M6 | M | temporary file opened with default mode before chmod | fixed | mode passed to open; spy test
T3-M7 | M | lstat error of one file marked the whole role unreadable | fixed | the file is held with the error text; test
T3-M8 | M | readCodeFileSync return shape and held content are a choice | deferred | follow-up #1175: spec silent, lead confirms
T3-M9 | M | aside is the moved path, a choice | deferred | follow-up #1175: D6 silent, lead confirms
T3-M10 | M | removal fires placed and done; later file of a person keeps result done | deferred | follow-up #1175: D6 silent, no save lost, lead confirms
T3-M11 | M | invalid files use the budget, so a later valid file can be held | deferred | follow-up #1175: D4 silent, lead confirms
T3-I2 | I | repairCodeFolders could throw on an lstat outside a try | fixed | every fs call covered; hostile-input tests; re-review clean
T3-M12 | M | line for a moved file that cannot be kept reuses the put back line | deferred | follow-up #1175: spec gives no text, lead chooses the wording
T3-M13 | M | failed unlink of a same-file moved name says cannot put back | deferred | follow-up #1175: spec silent on the line, lead chooses the wording
T3-M14 | M | failed unlink of a tmp gives a line that the list does not name | deferred | follow-up #1175: spec gives no text, lead adds the line
T3-M15 | M | children run dist and the test task does not build first | deferred | follow-up #1175: tasks.md decides dist, lead confirms or adds the dependency
T3-M16 | M | wait of a child had no settle path on an early exit | fixed | rejects on disconnect; two tests
T3-M17 | M | runAll kept starting children after a failure | fixed | stops and kills in finally; test with two breaks
T3-M18 | M | bigint inode test did not meet its mock | fixed | mock fits the code; fails under Number compare
T3-M19 | M | kill test asserted at most one line | fixed | exact line counts
T3-M20 | M | cleanup in finally of hasHardLinks could throw | fixed | cleanup in a try; mock test
T3-M21 | M | M17 test waits 300 ms for a time | deferred | follow-up #1175: cannot give a false pass; await the slow scenario end
T3-M22 | M | M17 test waits for the hanging child with no own limit | deferred | follow-up #1175: afterEach kills it, no process left
