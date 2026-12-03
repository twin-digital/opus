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
T4-I1 | I | a failed write restarted the job in a loop | fixed | failed ends the job; table of results; re-review clean
T4-I2 | I | no test for failed after a removal | fixed | two tests; fail under the move-after-done break
T4-I3 | I | no test or break for gone as aside | fixed | break run; 2 tests fail
T4-I4 | I | no mock of a file system with no case | fixed | two tests with the mock
T4-I5 | I | break readOnly ignored in step 5 cannot fail (dead guard) | escalated | step 2 break fixed; guard in step 5 is unreachable by design; plan fault for the lead
T4-M6 | M | plan says no input when a person moves a moved file back with new text | deferred | follow-up #1175: spec says only no null; code fits spec; plan text to change
T4-M7 | M | poll loop and delay as wait in real-watch tests | fixed | onSync event and a counter hold
T4-M8 | M | failed commit restarted the quiet timer | fixed | same fix as T4-I1
T4-I9 | I | 250 ms real wait could give a false pass | fixed | barrier and timer count; re-review clean
T4-I10 | I | Atomics.wait delay as hold point at placed | fixed | hold until N reads of a worker thread; limit 10 s
T4-I12 | I | foreign never cleared; a file the storage wrote stays after a rewind | fixed | written set; two tests; re-review clean
T4-I13 | I | FIFO spec says one line, storage prints two and test pinned both | fixed | spec wins; a job prints one line per held path; test pins one; re-review clean
T4-I14 | I | no test of a rewind to a file that is now a link | fixed | test added; asserts the line, not the count
T4-M15 | M | test used send, not a rewind, and had dead void lines | fixed | real rewind; dead lines removed
T4-M16 | M | read-only spy did not see fs.promises or callbacks | fixed | spy covers both; fails under a promises open break
T4-M17 | M | 30-round test could pass with no save | fixed | checks ok count and a write met
T4-M18 | M | storage-child.mjs imports dist, turbo test does not build first | deferred | follow-up #1175: same as T3-M15, lead decides the dependency
T4-M19 | M | line "the hub refused its text" is not in the plan | deferred | follow-up #1175: spec silent, lead confirms the wording
T4-M20 | M | no leftover tmp check in foreign and read-only tests | fixed | check added after each test
T4-M21 | M | no refused-edit test for the 262144-byte limit of one file | deferred | follow-up #1175: spec silent, reader hold
T4-I22 | I | taken hand edit removed the path from written | fixed | only a removal clears it; two tests; re-review clean
T4-I23 | I | test waited for one variant of the line of a held path; flaky | fixed | test takes either line, pins one new line; 8 runs pass; re-review clean
T4-I24 | I | kill tests flaky: no event proves the last hand write before the rewind | fixed | wait for the full text in the hub; 10 runs pass; re-review clean
T4-I25 | I | kill-test child ran dist, turbo test does not build first | fixed | storage-child runs src with type stripping; passes with dist moved away; re-review clean
T4-I26 | I | no test for the stop of input and writer, or for the wait on a running job | fixed | two tests; both fail under their breaks; re-review clean
T4-M27 | M | read-only stop test checked only the final listing | fixed | spy of fs write calls added; T4-M30 left
T4-M28 | M | line "the hub refused its text" is not in plan or spec | deferred | follow-up #1175: same as T4-M19
T4-M29 | M | four GAP choices of 4c are spec-silent | deferred | follow-up #1175: spec silent, lead confirms
T4-M30 | M | stop spy covers only sync calls, not promises or callbacks | deferred | follow-up #1175: test 4.5 spy covers all call forms over the whole run, also the stop
T5-I1 | I | no test of "a refused type after hub.stop()" can fail | escalated | lead ruling: plan fault; the scenario is dropped from 5.1 (hub.stop() closes the link first); the kept test has an honest name
T5-I2 | I | doc comment of handleRequest split by refusedInputs | fixed | member moved; no other instance; re-review clean
T5-M1 | M | failed-start tests do not check attached IDs | deferred | follow-up #1175: spec silent on the IDs
T5-M2 | M | line tests did not pin reason text; no test of unreadable folder line | fixed | texts pinned; ENOENT and EACCES tests; re-review clean
T5-M3 | M | order of the code parts and wraps not in the spec | deferred | follow-up #1175: spec silent, lead confirms
T5-I6 | I | missing code folder at the start printed two lines | fixed | watch line silenced for a role already reported; 3 tests fail under the break; re-review clean
T5-I7 | I | views folder missing at start and made later is read only at the next event | escalated | lead ruling: no retry of the watch; spec silent, same behavior as before; recorded on follow-up #1175 for the final review
T6-I1 | I | clause undone.has(load.digest) pinned by no test | fixed | test fails under break; 24 clauses removed one by one, 7 tests added; re-review clean
T6-I2 | I | scenario load of a mix had no test | fixed | tests in both files; fail under a break; re-review clean
T6-I3 | I | no-reload claim could not fail (equal titles) | fixed | distinct titles; checks reload inputs; fails under break; re-review clean
T6-M1 | M | reloadFailed and scan error of undone code are not dropped | deferred | follow-up #1175: spec names only loads with a digest
T6-M2 | M | spec text and scenarios differ on update/reload of restored code | deferred | follow-up #1175: spec unclear, lead confirms
T6-I4 | I | scan helper waitFor had the default 1 s limit | fixed | WAIT_LIMIT_MS passed; 7 tests pass; text-only change to a test limit, no re-review
T7-M1 | M | second digest compare in loadPart cannot fail | deferred | follow-up #1175: spec names the check, lead decides to keep
T7-M2 | M | changeset joins two changes in one file | deferred | follow-up #1175: task asks for one file, lead confirms
T7-M3 | M | update README has no entry for createVersionLibrary | deferred | follow-up #1175: task and spec silent
T7-M4 | M | child timer not cleared on spawn error; 3 children can need 90 s | deferred | follow-up #1175: no failure seen, no process left
T8-I1 | I | step 8 rewind sent before the line of the link; flaky | fixed | waits for the line; 10 runs pass; re-review clean
T8-I2 | I | command test started with --product only; half could not fail | fixed | both options; fails under break; re-review clean
T8-I3 | I | scenario hand edit of a different file had no workbench test | fixed | test by a rewind (a client cannot send set-files); fails under break; also A restart test; re-review clean
T8-I4 | I | spec says constructs/start runs restored code; manager needs stop then start | fixed | lead edit of the spec text to Run = stop then start, as construct-manager README says; plan text for the lead
T8-M1 | M | step 12 did not check Count.tsx first bytes | fixed | check added
T8-M2 | M | sum of waits of step 12 above the subtest limit | fixed | 130 s of 140 s
T8-M3 | M | id-in-use reason and no set-files in record not checked | fixed | checks added
T8-M4 | M | storage compare has a failing test only in host-nodejs | deferred | follow-up #1175: no hold reaches the window at workbench level
T8-M5 | M | command no-code-part test is a guard | deferred | follow-up #1175: nothing in command adds a code part
T8-M6 | M | scenario A restart had no workbench test | fixed | test added; fails under break
T8-M7 | M | untilNoProcess polls every 100 ms | deferred | follow-up #1175: waits for grandchildren found by ps, no handle exists
T8-M8 | M | GAPs of 8 are spec-silent (check order, e2e views copy, differences ignores .wishem, step 10 in process) | deferred | follow-up #1175: spec silent, lead confirms
T8-M9 | M | README paragraphs broke two lists | fixed | paragraphs moved, no text removed
T9-I1 | I | start* tests flaky: step 10 and step 7 races | fixed | waits on events; each file 10 of 10, others 5 of 5; re-review clean
T9-M1 | M | expect.poll hold points in code.guide.spec.ts | fixed | untilTicks and a web-first assertion; break fails at line 154
T9-M2 | M | architecture README links two specs that exist only after the archive | deferred | follow-up #1175: the archive sync creates them
T9-I3 | I | start.scripts.child SIGTERM-hold test failed once under load; cause unknown | escalated | not reproduced in 16 runs; reviewer rated it Minor in the text; lead decides
F-I1 | I | script code or helper that is a link, above the limit, or not UTF-8 runs but is not in the record | fixed | loader and readScriptDigests share readCodeFile (lstat, CODE_LIMITS, UTF-8, no U+0000); the load fails with a line that names the file; 8 tests, 6 fail before the fix
F-M1 | M | test of #1188 hides the cause of its failure | fixed | test checks the held line and gives the output in the exit check; #1188 stays open
F-M2 | M | temporary file of a cut write stays in the code folder | deferred | follow-up #1175
F-M3 | M | valid code file name can be too long for the moved name | deferred | follow-up #1175
F-M4 | M | a put back can leave the moved name | deferred | follow-up #1175
R-M1 | M | a script can import a helper that the part does not hold (sub folder, excluded name, outside file) | deferred | follow-up #1175
R-I1 | I | a view file that is a link or above the limit is served and run, but the part does not hold it | fixed | the page server refuses it (plugin wishem-view-files, one rule: readCodeFile of scripts) and productViewPairs skips it; one line names file and reason; 7 tests in view-files.test.ts and 1 in start.code.test.ts
