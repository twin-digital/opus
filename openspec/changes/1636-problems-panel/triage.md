T2-M1 | M | the writer writes for a problems/set while a job runs or after a failed write | deferred | follow-up: the finisher opens the issue; the case is narrow
T2-M2 | M | the not-running refusal and the catch of read() do not report problems | deferred | follow-up: the finisher opens the issue
T2-M3 | M | only 2 of 8 row tests check that no row text holds the temporary folder | deferred | follow-up: the finisher opens the issue
T2-M4 | M | the test of step 2 was written after the code | deferred | follow-up: process note only, the break run compensates
T3-M1 | M | the JSDoc of Tabs has a line with no leading asterisk | fixed | text-only fix in the ledger commit
T3-M2 | M | CLAUDE.md package list of ui does not name Table | fixed | text-only fix in the ledger commit
T3-M3 | M | the implementer report points to the final reply for its choices | rejected | not a defect of the code; the choices are in the ledger
T4-I1 | I | the Line cell 1024:512 overflows its 5rem column | fixed | Line column 7rem in ProblemsPanel and TableSpecimens; re-review closed it
T4-M1 | M | ProblemsPanel forces min-w 56rem, design says 40rem | deferred | follow-up: the 40rem table is unreadable in the narrow dock; the design needs a change
T4-M2 | M | Dock panel padding is pt-2 pb-3, design says p-4 | deferred | follow-up: needed to fit the 320 px dock; the design needs a change
T4-M3 | M | doc comment of ProblemsPanel has a line over 120 characters | fixed | rewrapped in the fix commit
T4-I2 | I | the wish dock narrow test expects 320 where the region is 288 | fixed | the test expects 288 in the Dock frame; commit 014970157; one-line test change, no re-review
T4-M4 | M | only the Line cell has an overflow test | deferred | follow-up: File and Thing columns have no overflow test
