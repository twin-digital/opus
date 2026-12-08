export default {
  // Gives the value that a task of `Keyed` kept in a global of the task process.
  recall: () => ({ note: (globalThis as { kept?: string }).kept ?? null }),
  // Texts that are equal to values that the parent refuses.
  'unusable-texts': () => ({ notes: ['fake-key\u20285f2c', 'fake-key\u00855f2c', 'fake-key-5f2c\ud800'] }),
}
