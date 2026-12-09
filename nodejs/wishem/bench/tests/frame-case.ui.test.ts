import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runFrameCase } from '../src/frame-case.ts'
import { resultFileName } from '../src/results.ts'

// The case limits the start of the page to 60 s and the wait for the samples to 35 s. A run takes about 5 s.
const TEST_MS = 150_000

const endpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT

for (const mode of ['production', 'development'] as const) {
  await test(`the frame case of 50 ms with the ${mode} page`, { timeout: TEST_MS }, async () => {
    assert.ok(endpoint, 'WISHEM_BROWSER_WS_ENDPOINT is set. Run the test with "test:ui".')

    const options = { mode, stepMs: 50, ticks: 30, discard: 5, endpoint }
    const { result, drawn, dev, lost, drawnBeforeProbe, drawnX } = await runFrameCase(options)

    assert.equal(result.notValid, 0)
    assert.deepEqual({ lost, drawnBeforeProbe }, { lost: 0, drawnBeforeProbe: 0 })
    assert.equal(result.samples.main.length, 30)
    assert.notEqual(result.samples.second.length, 0, 'the frame commits')
    assert.notEqual(result.motion.length, 0, 'the motion samples')
    assert.ok(
      result.motion.length > result.samples.main.length,
      `${String(result.motion.length)} motion samples for ${String(result.samples.main.length)} ticks`,
    )
    assert.ok(drawnX > 30, `the drawn x took ${String(drawnX)} values for 30 ticks`)
    assert.equal(
      result.samples.main.every((sample) => sample > 0),
      true,
      'each sample is a time',
    )
    assert.equal(
      result.samples.second.every((sample) => sample >= 0),
      true,
      'each frame commit is a time',
    )
    assert.deepEqual(drawn, { tiles: 800, movers: 9 })
    assert.equal(dev, mode === 'development', 'the page is the build of the mode')
    assert.equal(resultFileName(result), `frame-${mode}-50.json`)
    assert.deepEqual(result.counts, { entities: 95, tiles: 6570, moved: 9 })
    assert.match(result.environment.browser ?? '', /^Chromium \d+\./)
    assert.equal(result.loadAverage.length, 3)
    const open = process.getActiveResourcesInfo().filter((resource) => resource === 'TCPServerWrap')
    assert.deepEqual(open, [], 'the construct and the page server are closed')
  })
}
