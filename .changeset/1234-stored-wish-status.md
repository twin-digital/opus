---
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-workbench-app': patch
---

Keep the stored wish of a component type and the status of its script true to the code. A wish from the wish box can replace the stored wish of the agent, and needs to when it changes the code of such a script. A write of new code with no new stored wish keeps the earlier code mark, so the status is `Hand-written`.
