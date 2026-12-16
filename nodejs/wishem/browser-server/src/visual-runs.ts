export interface VisualRunOptions {
  ignoreSnapshots?: boolean
  grepInvert?: RegExp
}

/**
 * Gives the options of a Playwright config for a run of the UI tests.
 * With `CI` set, it gives no option, and each screenshot test compares its screenshot.
 * With no `CI`, it ignores each screenshot comparison and skips each test whose title ends with `: screenshot`.
 */
export const visualRunOptions = (env: NodeJS.ProcessEnv): VisualRunOptions =>
  env.CI ? {} : { ignoreSnapshots: true, grepInvert: /: screenshot$/ }
