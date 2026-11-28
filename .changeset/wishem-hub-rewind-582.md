---
'@thrashplay/wishem-hub': patch
'@thrashplay/wishem-host-nodejs': patch
'@thrashplay/wishem-clock': patch
---

`createHub` checks the form of each input of a record, and a `ReplayError` keeps the error of a model subsystem as its `cause`. The tests of the clock replay wait for an event.
