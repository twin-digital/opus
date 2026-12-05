// A test pnpm (WISHEM_TEST_PNPM): holds like test-pnpm.mjs when `--force` is an argument, else ends with exit code 0.
if (process.argv.includes('--force')) {
  await import('./test-pnpm.mjs')
} else {
  process.exit(0)
}
