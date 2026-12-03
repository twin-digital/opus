---
'@thrashplay/wishem-workbench-app': patch
---

Refuse a view file that the code part does not hold as state (a link, a file above the limit, not UTF-8, U+0000): the page server does not serve it, the product view list leaves it out, and the start script prints one line that names the file and the reason.
