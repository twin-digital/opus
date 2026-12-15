---
'@thrashplay/wishem-workbench-app': minor
'@thrashplay/wishem-agent': patch
---

Add the route `GET /@wishem/pipeline-states`, the queries `ensure=1` and `to=product` of the route `POST /@wishem/pipeline-bytes`, and `ensure` and `copyToProduct` of the page host. The start attaches the history of the earlier states, gives it to the tool server, and ensures a hash in the two byte storages.
