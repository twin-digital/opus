---
'@thrashplay/wishem-three-renderers': patch
---

The React page server comes from the shared page server package. It has a hold point for tests during the start. It sets the signal handlers before the start. It removes the SIGTERM listeners that Vite adds.
