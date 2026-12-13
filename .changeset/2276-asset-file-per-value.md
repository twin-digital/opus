---
'@thrashplay/wishem-host-nodejs': minor
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-workbench-app': patch
---

Each image value of the model has its own asset file. Two values with equal bytes use two asset files, for example `assets/ring.png` and `assets/ring-2.png`. A save of one asset file changes only the values of that file.

The agent guide and the README of the command describe this behavior. In the workbench application, only a test changes.
