// Test preload: blocks the event loop at SIGTERM, so the construct process does not stop.
process.on('SIGTERM', () => {
  for (;;) {
    // Stays here until SIGKILL.
  }
})
