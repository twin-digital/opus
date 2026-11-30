---
'@thrashplay/wishem-update': patch
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-scripts': patch
'@thrashplay/wishem-product-build': patch
---

A handler that returns a promise is a fault of the script with the message "The handler gives a promise." A later rejection of a native promise that a handler returns does not end the process. A `Proxy` with a `getPrototypeOf` trap or a `defineProperty` trap is an exception (issue #1037). A native promise whose `constructor` cannot be replaced and is not the built-in `Promise`, or that has a null prototype, is also an exception.
