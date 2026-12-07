export default {
  // Gives the value that a task of `Keyed` kept in a global of the task process.
  recall: () => ({ note: (globalThis as { kept?: string }).kept ?? null }),
}
