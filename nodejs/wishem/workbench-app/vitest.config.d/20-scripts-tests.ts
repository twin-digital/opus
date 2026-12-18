// the tests of the start script in scripts/ run with the tests of src/
export default {
  test: {
    include: [
      'scripts/**/*.e2e.test.ts',
      'scripts/session/**/*.test.ts',
      'scripts/session-routes.test.ts',
      'scripts/code-routes.test.ts',
      'scripts/build-runner.test.ts',
      'scripts/export-routes.test.ts',
      'scripts/guide-routes.test.ts',
      'scripts/export-runner.test.ts',
      'scripts/model-service.test.ts',
    ],
  },
}
