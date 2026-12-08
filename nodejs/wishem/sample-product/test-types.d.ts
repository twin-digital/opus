/**
 * Types for `import.meta.glob`, which Vitest provides to the tests.
 */
interface ImportMeta {
  glob: <T = unknown>(
    pattern: string,
    options?: { query?: string; import?: string; eager?: boolean },
  ) => Record<string, T>
}

/**
 * The source text of a file, for the tests that read a view as text.
 */
declare module '*?raw' {
  const text: string
  export default text
}
