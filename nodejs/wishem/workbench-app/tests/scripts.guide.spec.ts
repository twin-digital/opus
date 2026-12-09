import { expect, test, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { TIME_ID, type TimePart } from '@thrashplay/wishem-clock'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import type { Model } from '@thrashplay/wishem-core'
import { COLOR_FIELD, COLOR_TYPE } from '@thrashplay/wishem-sample-product'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { copyOnce, writeOnce } from './write-script.js'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const scriptsFolder = join(import.meta.dirname, '..', '.e2e-run-scripts')
const colorPath = join(scriptsFolder, 'Color.ts')
const originalColor = join(import.meta.dirname, '..', '..', 'sample-product', 'scripts', 'Color.ts')
const statePath = join(import.meta.dirname, '..', '.e2e-run-product', 'state.json')
const originalState = join(import.meta.dirname, '..', '..', 'sample-product', 'model', 'state.json')
const LINK = e2eLink('run')
const COLOR_BOX = 'Color c_8e2a5c71 enabled'
const FAULT_LINE = 'The script Color failed at the event time/advance: boom. Correct the script, then press Resume.'

/**
 * The script `Color` throws from the third tick.
 */
const THROWING = `import type { Handlers } from './Color.script.gen.js'

const COLORS = ['#1d4ed8', '#b91c1c', '#15803d', '#a16207']

export default {
  'time/advance': (_props, { event }) => {
    if (event.ticks >= 3) {
      throw new Error('boom')
    }
    return { color: COLORS[event.ticks % COLORS.length] }
  },
} satisfies Handlers
`

// Each wait has its own limit: at least 3 times the expected time, and less than the test timeout.
const WAIT = { timeout: 15_000 }

test.use({ actionTimeout: 15_000, navigationTimeout: 15_000 })
test.describe.configure({ timeout: 60_000 })

// eslint-disable-next-line wishem/no-fixed-wait -- the hub watcher gives no event for the restore
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const poll = async (name: string, check: () => boolean, ms = 15_000) => {
  await expect.poll(check, { message: name, timeout: ms, intervals: [25] }).toBe(true)
}

/**
 * A link client of the workbench, with an input port.
 */
const workbenchLink = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  return { link, port, entry }
}

/**
 * Stops `play`, restores the script `Color`, and restores the model of the product.
 */
const reset = async () => {
  const { link, port, entry } = await workbenchLink()
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await port.submit(constructInputs.stop('play'))
      await poll('play stopped', () => entry()?.status === 'stopped')
    }
    await copyOnce(originalColor, colorPath)
    await writeFile(statePath, await readFile(originalState, 'utf8'))
    // The hub reads the file through a watcher.
    await wait(300)
  } finally {
    link.close()
  }
}

/**
 * The part `update` of the stage link of `play`, read from a second link.
 */
const openStage = async () => {
  const { link, entry } = await workbenchLink()
  try {
    const stage = await openTestLink(await webSocketChannel(new WebSocket(entry()?.link ?? '')), [
      { id: 'guide-stage', kind: 'output' },
    ])
    const read = () => stage.ports['guide-stage'].read()
    return {
      stage,
      update: () => read().update as UpdatePart | undefined,
      /**
       * The tick count of the part `time` of `play`.
       */
      ticks: () => (read()[TIME_ID] as TimePart | undefined)?.ticks,
      /**
       * The color field of the store of `play`. The stage draws no picture of a disabled component.
       */
      color: () =>
        (read().store as Model).entities[0].components.find((component) => component.type === COLOR_TYPE)?.fields[
          COLOR_FIELD
        ],
    }
  } finally {
    link.close()
  }
}

const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  return {
    area,
    /**
     * The run bar. Its attribute `data-scripts-version` has the version of the scripts that the construct runs.
     */
    bar: area.locator('[data-scripts-version]'),
    status: area.getByRole('status', { name: 'Run state' }),
    line: area.getByRole('alert'),
    picture: area.getByRole('region', { name: 'Stage' }).getByRole('img', { name: /^Color #/ }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
    tick: async () => Number(/Tick (\d+)/.exec((await area.getByText(/^Tick \d+$/).textContent()) ?? '')?.[1]),
  }
}

const item = (page: Page) =>
  page.getByRole('navigation', { name: 'Entities' }).getByRole('button', { name: /Counter, Color/ })
const colorGroup = (page: Page) => page.getByRole('group', { name: /^Color c_/ })
const counterGroup = (page: Page) => page.getByRole('group', { name: /^Counter c_/ })
const pictureColor = async (page: Page) =>
  /Color (#[0-9a-f]{6})/.exec((await parts(page).picture.getAttribute('aria-label')) ?? '')?.[1]

/**
 * Presses Stop, waits for the stop, and presses Run.
 */
const restart = async (page: Page) => {
  const { control, status } = parts(page)
  await control('Stop').click()
  await expect(status).toHaveText('Stopped', WAIT)
  await control('Run').click()
}

/**
 * Changes a script of the running construct in one step, and waits for the reload (the next `data-scripts-version`).
 */
const reloadWith = async (page: Page, change: () => Promise<void>) => {
  const { bar } = parts(page)
  const before = Number(await bar.getAttribute('data-scripts-version', WAIT))
  await change()
  await expect(bar).toHaveAttribute('data-scripts-version', String(before + 1), WAIT)
}

test.beforeEach(async () => {
  await reset()
})

test.afterEach(async () => {
  await reset()
})

test('steps 3 to 7: the fault of a script shows in the controls, the list, and the inspector', async ({ page }) => {
  try {
    await page.goto('/')
    const { status, line, control, tick, picture } = parts(page)

    // Step 3: the color changes at each tick.
    await control('Run').click()
    await expect(status).toHaveText('Running', WAIT)
    await expect(picture).toBeVisible(WAIT)
    const seen = new Set<string | undefined>()
    await expect.poll(async () => seen.add(await pictureColor(page)).size, WAIT).toBeGreaterThan(1)
    await expect(line).toHaveCount(0)

    // Step 4: a script that throws at the third tick.
    await reloadWith(page, () => writeOnce(colorPath, THROWING))
    await restart(page)
    await expect(status).toHaveText('Paused', WAIT)
    await expect(line).toHaveText(FAULT_LINE, WAIT)
    expect(await tick()).toBe(3)
    await expect(parts(page).control('Step')).toHaveAttribute('aria-disabled', 'true')
    await expect(parts(page).control('Resume')).not.toHaveAttribute('aria-disabled', 'true')
    await expect(item(page)).toContainText('Script error')
    await item(page).click()
    const callout = colorGroup(page).getByText('Script error', { exact: true })
    await expect(callout).toBeVisible(WAIT)
    await expect(colorGroup(page)).toContainText('The script Color failed at the event time/advance: boom')
    await expect(counterGroup(page).getByText('Script error', { exact: true })).toHaveCount(0)

    // Step 5: Resume clears the fault, and the same code throws again.
    const { stage, update } = await openStage()
    try {
      const first = update()?.fault?.seq
      expect(first).toBeGreaterThan(0)
      await control('Resume').click()
      await poll('a new fault', () => (update()?.fault?.seq ?? 0) > (first ?? 0))
      await expect(status).toHaveText('Paused', WAIT)
      await expect(line).toHaveText(FAULT_LINE, WAIT)
      await expect(callout).toBeVisible(WAIT)
    } finally {
      stage.close()
    }

    // Step 6: the corrected script runs with no fault.
    await reloadWith(page, () => copyOnce(originalColor, colorPath))
    await restart(page)
    await expect(status).toHaveText('Running', WAIT)
    await expect(line).toHaveCount(0)
    await expect(callout).toHaveCount(0)
    await expect(item(page)).not.toContainText('Script error')
    const colors = new Set<string | undefined>()
    await expect.poll(async () => colors.add(await pictureColor(page)).size, WAIT).toBeGreaterThan(1)

    // Step 7: a disabled component gets no tick.
    await control('Pause').click()
    await expect(status).toHaveText('Paused', WAIT)
    const live = await openStage()
    try {
      const paused = await tick()
      await poll('the stage link at the tick of the page', () => live.ticks() === paused)
      const x = live.color()
      expect(x).toMatch(/^#[0-9a-f]{6}$/)
      await expect.poll(() => pictureColor(page), WAIT).toBe(x)
      const box = page.getByRole('checkbox', { name: COLOR_BOX, exact: true })
      await box.click()
      await expect(box).not.toBeChecked(WAIT)
      for (let step = 0; step < 2; step++) {
        const before = await tick()
        await control('Step').click()
        await expect.poll(tick, WAIT).toBe(before + 1)
        await poll('the stage link at the new tick', () => live.ticks() === before + 1)
        expect(live.color()).toBe(x)
      }
      await box.click()
      await expect(box).toBeChecked(WAIT)
      await expect.poll(() => pictureColor(page), WAIT).toBe(x)
      const before = await tick()
      await control('Step').click()
      await expect.poll(tick, WAIT).toBe(before + 1)
      await poll('the stage link at the new tick', () => live.ticks() === before + 1)
      await expect.poll(() => pictureColor(page), WAIT).not.toBe(x)
      expect(live.color()).not.toBe(x)
    } finally {
      live.stage.close()
    }
  } finally {
    await copyOnce(originalColor, colorPath)
  }
})
