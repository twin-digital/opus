---
'@thrashplay/wishem-host-nodejs': minor
---

Add the option `holdProduct` of `startConstruct`: a product model that is not correct no longer stops the start. The construct holds the store `product` until the product loader reads a correct model. Add the option `held` of the storage subsystem.
