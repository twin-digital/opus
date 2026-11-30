---
'@thrashplay/wishem-update': patch
'@thrashplay/wishem': patch
---

Stop the tests of the async handler from replacing a built-in of the test worker across an await or a timer. The release-assets test has longer limits for the install and for each test.
