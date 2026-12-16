import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { readLive } from './read-live.js'
import { join } from 'node:path'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { hubInputs, webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { COLOR_FIELD, COLOR_TYPE, COUNT_FIELD, COUNTER_TYPE } from '@thrashplay/wishem-sample-product'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { writeOnce } from './write-script.js'
import { openTestLink } from './test-link.js'

const productFolder = join(import.meta.dirname, '..', '.e2e-run-product')
const statePath = join(productFolder, 'state.json')
const originalPath = join(import.meta.dirname, '..', '..', 'sample-product', 'model', 'state.json')
const countViewPath = join(import.meta.dirname, '..', '.e2e-run-views', 'Count.tsx')
const badgeViewPath = join(countViewPath, '..', 'Badge.tsx')
const LINK = e2eLink('run')
const NO_PRODUCT_PAGE = `${e2eUrl('workbench')}/`
const CONTROLS = ['Run', 'Stop', 'Pause', 'Resume', 'Step', 'Step back']

const theme = ['light', 'dark'] as const

// eslint-disable-next-line wishem/no-fixed-wait -- the hub watcher gives no event for the restore, or a quiet window
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const poll = async (check: () => boolean, ms = 10_000) => {
  await expect.poll(check, { timeout: ms, intervals: [25] }).toBe(true)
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
 * Stops `play` and restores the model of the product.
 */
const reset = async () => {
  const { link, port, entry } = await workbenchLink()
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await port.submit(constructInputs.stop('play'))
      await poll(() => entry()?.status === 'stopped')
    }
    await writeFile(statePath, await readFile(originalPath, 'utf8'))
    // The hub reads the file through a watcher.
    await wait(300)
  } finally {
    link.close()
  }
}

/**
 * Starts `play` with a link client, paused at the tick 0.
 */
const startPaused = async () => {
  const { link, port, entry } = await workbenchLink()
  try {
    expect(await port.submit(constructInputs.start('play', { running: false }))).toMatchObject({ ok: true })
    await poll(() => entry()?.status === 'running' && entry()?.link !== undefined)
  } finally {
    link.close()
  }
}

const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  return {
    area,
    stage: area.getByRole('region', { name: 'Stage' }),
    status: area.getByRole('status', { name: 'Run state' }),
    picture: area.getByRole('region', { name: 'Stage' }).getByRole('img', { name: /^Color #/ }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
    tick: async () => Number(/Tick (\d+)/.exec((await area.getByText(/^Tick \d+$/).textContent()) ?? '')?.[1]),
  }
}

const count = async (stage: Locator) => Number(/Count:? (\d+)/.exec((await stage.textContent()) ?? '')?.[1])

const expectEnabled = async (page: Page, enabled: string[]) => {
  for (const name of CONTROLS) {
    const button = parts(page).control(name)
    if (enabled.includes(name)) {
      await expect(button).not.toHaveAttribute('aria-disabled', 'true')
    } else if ((await button.count()) > 0) {
      await expect(button).toHaveAttribute('aria-disabled', 'true')
    }
  }
}

test.beforeEach(async () => {
  await reset()
})

test.afterEach(async () => {
  await reset()
})

test('step 2: the page before a run shows the run bar and the zero state of the stage', async ({ page }) => {
  await page.goto('/')
  const { status, stage, area } = parts(page)
  await expect(status).toHaveText('Stopped')
  await expect(stage).toContainText('Stopped. Press Run to start the product.')
  await expect(area).not.toContainText('Tick')
  await expectEnabled(page, ['Run'])
  await expect(page.getByRole('navigation', { name: 'Entities' })).toBeVisible()
})

test('the region Wishes is at most 360 pixels high at 1280 by 720 and the stage is in view', async ({ page }) => {
  await page.goto('/')
  const dock = page.getByRole('complementary', { name: 'Wishes' })
  await expect(dock).toBeVisible()
  expect((await dock.boundingBox())?.height ?? Infinity).toBeLessThanOrEqual(360)
  await expect(parts(page).stage).toBeInViewport()
  await expect(page.getByRole('navigation', { name: 'Entities' })).toBeInViewport()
})

test('steps 3, 4, 5: run, pause, step, and step back', async ({ page }) => {
  await page.goto('/')
  const { status, stage, picture, control, tick } = parts(page)
  await control('Run').click()
  await expect(status).toHaveText('Running')
  await expectEnabled(page, ['Stop', 'Pause'])
  await expect(picture).toBeVisible()
  await expect.poll(async () => count(stage)).toBeGreaterThan(10)
  expect(await tick()).toBeGreaterThan(10)

  await control('Pause').click()
  await expect(status).toHaveText('Paused')
  await expectEnabled(page, ['Stop', 'Resume', 'Step', 'Step back'])
  const pausedTick = await tick()
  const pausedCount = await count(stage)
  const pausedStage = await stage.textContent()
  // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
  await page.waitForTimeout(1000)
  expect(await tick()).toBe(pausedTick)
  expect(await stage.textContent()).toBe(pausedStage)

  await control('Step').click()
  await expect.poll(tick).toBe(pausedTick + 1)
  await expect.poll(async () => count(stage)).toBe(pausedCount + 1)
  await control('Step back').click()
  await expect.poll(tick).toBe(pausedTick)
  await expect.poll(async () => count(stage)).toBe(pausedCount)
  await expect(status).toHaveText('Paused')
})

test('steps 6, 7: an edit of the model while paused, and a hand edit while running', async ({ page }) => {
  await page.goto('/')
  const { status, stage, control, tick } = parts(page)
  await control('Run').click()
  await expect(status).toHaveText('Running')
  await control('Pause').click()
  await expect(status).toHaveText('Paused')
  const pausedTick = await tick()

  await page.getByRole('button', { name: /^Counter, Color/ }).click()
  const field = page.getByRole('group', { name: 'Counter' }).getByRole('textbox', { name: 'count' })
  await field.fill('100')
  await field.press('Enter')
  await expect.poll(async () => count(stage)).toBe(100)
  expect(await tick()).toBe(pausedTick)
  await control('Step').click()
  await expect.poll(async () => count(stage)).toBe(101)
  await control('Step back').click()
  await expect.poll(async () => count(stage)).toBe(100)
  await expect(status).toHaveText('Paused')
  expect(await readLive(statePath)).toMatch(new RegExp(`"${COUNT_FIELD}": *100`))

  await control('Resume').click()
  await expect(status).toHaveText('Running')
  const text = await readLive(statePath)
  await writeFile(statePath, text.replace(new RegExp(`("${COUNT_FIELD}": *)100`), '$1500'))
  await expect.poll(async () => count(stage)).toBeGreaterThanOrEqual(500)
  await expect(status).toHaveText('Running')
})

test('step 6: a clear of the color while play is paused keeps the count and sends clear-field', async ({ page }) => {
  await page.goto('/')
  const { status, stage, control, tick } = parts(page)
  await control('Run').click()
  await expect(status).toHaveText('Running')
  await expect.poll(async () => count(stage)).toBeGreaterThan(10)
  await control('Pause').click()
  await expect(status).toHaveText('Paused')
  const pausedTick = await tick()
  const pausedCount = await count(stage)

  const { link, entry } = await workbenchLink()
  const play = await openTestLink(await webSocketChannel(new WebSocket(entry()?.link ?? '')), [
    { id: 'guide-play', kind: 'input' },
  ])
  const applied: RecordedInput[] = []
  play.ports['guide-play'].subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  try {
    await page.getByRole('button', { name: /^Counter, Color/ }).click()
    await page.getByRole('button', { name: 'Clear color', exact: true }).click()
    await expect.poll(() => applied.filter((input) => input.type === 'store/clear-field').length).toBe(1)
    const input = applied.find((recorded) => recorded.type === 'store/clear-field')
    expect(input?.source).toBe('construct-manager')
    const model = play.ports['guide-play'].read().store as StateFile
    const fieldsOf = (type: string) =>
      model.entities[0].components.find((component) => component.type === type)?.fields ?? {}
    expect(fieldsOf(COLOR_TYPE)).toEqual({})
    expect(fieldsOf(COLOR_TYPE)).not.toHaveProperty(COLOR_FIELD)
    expect(fieldsOf(COUNTER_TYPE)[COUNT_FIELD]).toBe(pausedCount)
    expect(applied.filter((recorded) => recorded.type === 'store/replace-model')).toHaveLength(0)
    expect(await tick()).toBe(pausedTick)
    expect(await count(stage)).toBe(pausedCount)
  } finally {
    play.close()
    link.close()
  }
})

const SAMPLE = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const SECOND = 'e_2b8f4c6d-1a3e-4f5b-9c7d-8e0f1a2b3c4d'
const THIRD = 'e_3c9a5d7e-2b4f-4a6c-8d8e-9f1a2b3c4d5e'

interface StateFile {
  entities: { id: string; components: { id: string; type: string; fields: Record<string, unknown> }[] }[]
}

const fieldsOfType = (entity: StateFile['entities'][number] | undefined, type: string) =>
  entity?.components.find((component) => component.type === type)?.fields

const WAIT = { timeout: 10_000 }

const counterEntity = (id: string, value: number) => ({
  id,
  enabled: true,
  components: [{ id: `c_${id.slice(2)}`, type: COUNTER_TYPE, enabled: true, fields: { [COUNT_FIELD]: value } }],
})

test('steps 2, 3, 5, 6, 7: an edit of the entities while paused keeps the count and the tick, and a rewind adds the entity', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.goto('/')
  const { status, stage, control, tick } = parts(page)
  await control('Run').click()
  await expect(status).toHaveText('Running')
  await expect.poll(async () => count(stage)).toBeGreaterThan(10)
  await control('Pause').click()
  await expect(status).toHaveText('Paused')
  const pausedTick = await tick()
  const pausedCount = await count(stage)

  const { link, port, entry } = await workbenchLink()
  const workbenchApplied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      workbenchApplied.push(event.input)
    }
  })
  const play = await openTestLink(await webSocketChannel(new WebSocket(entry()?.link ?? '')), [
    { id: 'guide-play', kind: 'input' },
  ])
  const applied: RecordedInput[] = []
  play.ports['guide-play'].subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  const ofType = (type: string) => applied.filter((input) => input.type === type)
  const stored = () => (play.ports['guide-play'].read().store as StateFile).entities
  const edit = async (change: (entities: StateFile['entities']) => StateFile['entities']) => {
    const state = JSON.parse(await readLive(statePath)) as StateFile
    state.entities = change(state.entities)
    await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`)
  }
  const expectUnchanged = async () => {
    expect(applied.filter((input) => input.type === 'store/replace-model')).toHaveLength(0)
    expect(
      fieldsOfType(
        stored().find((entity) => entity.id === SAMPLE),
        COUNTER_TYPE,
      )?.[COUNT_FIELD],
    ).toBe(pausedCount)
    expect(await tick()).toBe(pausedTick)
  }
  try {
    // Step 3: an entity at the end.
    await edit((entities) => [...entities, counterEntity(SECOND, 1000)])
    await expect.poll(() => ofType('store/add-entity').length, WAIT).toBe(1)
    expect(ofType('store/add-entity')[0].source).toBe('construct-manager')
    expect(stored().map((entity) => entity.id)).toEqual([SAMPLE, SECOND])
    await expectUnchanged()

    // Step 5: an entity at the start.
    await edit((entities) => [counterEntity(THIRD, 500), ...entities])
    await expect.poll(() => ofType('store/add-entity').length, WAIT).toBe(2)
    expect(ofType('store/add-entity')[1].source).toBe('construct-manager')
    expect(ofType('store/add-entity')[1].payload).toMatchObject({ index: 0 })
    expect(stored().map((entity) => entity.id)).toEqual([THIRD, SAMPLE, SECOND])
    await expectUnchanged()

    // Step 6: a removal.
    await edit((entities) => entities.filter((entity) => entity.id !== SECOND))
    await expect.poll(() => ofType('store/remove-entity').length, WAIT).toBe(1)
    expect(ofType('store/remove-entity')[0].source).toBe('construct-manager')
    expect(stored().map((entity) => entity.id)).toEqual([THIRD, SAMPLE])
    await expectUnchanged()
    // The removal is the `product/replace-model` of the model with the third entity and without the second.
    const isRemoval = (input: RecordedInput) =>
      input.type === 'product/replace-model' &&
      JSON.stringify(input.payload).includes(THIRD) &&
      !JSON.stringify(input.payload).includes(SECOND)
    await expect.poll(() => workbenchApplied.some(isRemoval), WAIT).toBe(true)
    const removal = workbenchApplied.find(isRemoval)

    // Step 7: a rewind of the workbench to the input before the removal.
    expect(await port.submit(hubInputs.rewind((removal?.seq ?? 1) - 1))).toMatchObject({ ok: true })
    await expect.poll(() => ofType('store/add-entity').length, WAIT).toBe(3)
    expect(ofType('store/add-entity')[2].source).toBe('construct-manager')
    expect(stored().map((entity) => entity.id)).toEqual([THIRD, SAMPLE, SECOND])
    expect(fieldsOfType(stored()[2], COUNTER_TYPE)?.[COUNT_FIELD]).toBe(1000)
    await expectUnchanged()
    await expect
      .poll(async () => (JSON.parse(await readLive(statePath)) as StateFile).entities.map((e) => e.id), WAIT)
      .toEqual([THIRD, SAMPLE, SECOND])
    // A late replace-model would show now.
    await wait(1000)
    await expectUnchanged()
  } finally {
    play.close()
    link.close()
  }
})

test('step 8: a step back at the start is not enabled', async ({ page }) => {
  await startPaused()
  await page.goto('/')
  const { status, stage, picture, tick, area } = parts(page)
  await expect(status).toHaveText('Paused')
  await expect(picture).toBeVisible()
  expect(await tick()).toBe(0)
  await expect(area).toContainText('0.00 s')
  await expectEnabled(page, ['Stop', 'Resume', 'Step'])
  expect(await count(stage)).toBe(0)
})

test('step 14: the page with no product has no run area', async ({ page }) => {
  await page.goto(NO_PRODUCT_PAGE)
  await expect(page.getByRole('heading', { name: 'Wishem' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Entities' })).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Run' })).toHaveCount(0)
})

for (const colorScheme of theme) {
  test(`the page with play paused at the tick 0 in ${colorScheme} mode: screenshot`, async ({ page }) => {
    await startPaused()
    await page.emulateMedia({ colorScheme })
    await page.goto('/')
    await expect(parts(page).picture).toBeVisible()
    await page.evaluate(async () => document.fonts.ready)
    // The pointer would show a hover state.
    await page.mouse.move(0, 0)
    await expect(page).toHaveScreenshot(`run-paused-${colorScheme}.png`)
  })

  for (const state of ['running', 'paused'] as const) {
    test(`the page with play ${state} in ${colorScheme} mode: accessibility`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto('/')
      const { status, picture, control } = parts(page)
      await control('Run').click()
      await expect(status).toHaveText('Running')
      await expect(picture).toBeVisible()
      if (state === 'paused') {
        await control('Pause').click()
        await expect(status).toHaveText('Paused')
      }
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      expect(results.violations).toEqual([])
    })
  }
}

test('step 12: a viewport 390 pixels wide in dark mode has the run area above the panel and no horizontal scroll', async ({
  page,
}) => {
  await startPaused()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(parts(page).picture).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  const above = await page.evaluate(
    () =>
      (document.querySelector('aside[aria-label="Run"]')?.getBoundingClientRect().bottom ?? Infinity) <=
      (document.querySelector('nav[aria-label="Entities"]')?.getBoundingClientRect().top ?? 0),
  )
  expect(above).toBe(true)
  await page.evaluate(async () => document.fonts.ready)
  await page.mouse.move(0, 0)
  await expect(page).toHaveScreenshot('run-narrow-dark.png')
})

// A mark that a reload of the page removes.
const markPage = (page: Page) => page.evaluate(() => Reflect.set(window, 'wishemMark', true))
const isMarked = (page: Page) => page.evaluate(() => Reflect.get(window, 'wishemMark') === true)

// Last: each test from here edits a view file of the copy in `.e2e-run-views/`, and the dev server may keep the edit until it stops.
test('step 12: an edit of a view of the product keeps the run state', async ({ page }) => {
  await startPaused()
  await page.goto('/')
  const { status, stage, tick } = parts(page)
  await expect(status).toHaveText('Paused')
  await expect(stage).toContainText('Count 0')
  const original = await readFile(countViewPath, 'utf8')
  const edited = original.replace('Count {count}', 'Count: {count}')
  expect(edited).not.toBe(original)
  try {
    await writeFile(countViewPath, edited)
    await expect(stage).toContainText('Count: 0')
    await expect(status).toHaveText('Paused')
    expect(await tick()).toBe(0)
  } finally {
    await writeFile(countViewPath, original)
  }
})

test('a view of the product that throws shows the error box until the file is repaired', async ({ page }) => {
  await startPaused()
  await page.goto('/')
  const { status, stage, picture, control, tick } = parts(page)
  await expect(stage).toContainText('Count 0')
  const original = await readFile(countViewPath, 'utf8')
  const broken = original.replace('Count {count}', 'Count {(undefined as any).value}')
  expect(broken).not.toBe(original)
  const failure = stage.getByRole('group', { name: 'The view Count.tsx cannot be drawn.' })
  try {
    await writeOnce(countViewPath, broken)
    await expect(failure).toBeVisible()
    await expect(picture).toBeVisible()

    await page.reload()
    await expect(failure).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Entities' })).toBeVisible()
    await markPage(page)
    await control('Step').click()
    await expect.poll(tick).toBe(1)
    await expect(failure).toBeVisible()

    await writeOnce(countViewPath, original)
    await expect(stage).toContainText('Count 1')
    await expect(failure).toHaveCount(0)
    expect(await isMarked(page)).toBe(true)

    // The watcher drops a change that follows another change of the file within 50 ms.
    await expect(async () => {
      await writeOnce(countViewPath, broken)
      await expect(failure).toBeVisible({ timeout: 1000 })
    }).toPass({ timeout: 10_000 })
    await control('Stop').click()
    await expect(status).toHaveText('Stopped')
  } finally {
    await writeOnce(countViewPath, original)
  }
})

test('a component module of a product view that throws draws again after its repair', async ({ page }) => {
  await startPaused()
  await page.goto('/')
  const { stage } = parts(page)
  await expect(stage).toContainText('Count 0')
  const original = await readFile(countViewPath, 'utf8')
  const importing = `import Badge from './Badge.js'\n${original.replace('<p>Count {count}</p>', '<Badge count={count} />')}`
  expect(importing).toContain('<Badge count={count} />')
  const badge = (text: string) =>
    `const Badge = ({ count }: { count: number }) => <p>${text}</p>\nexport default Badge\n`
  const failure = stage.getByRole('group', { name: 'The view Count.tsx cannot be drawn.' })
  try {
    await writeOnce(badgeViewPath, badge('Badge {(undefined as any).value}'))
    await writeOnce(countViewPath, importing)
    await expect(failure).toBeVisible()
    await page.reload()
    await expect(failure).toBeVisible()
    await markPage(page)

    await writeOnce(badgeViewPath, badge('Badge {count}'))
    await expect(stage).toContainText('Badge 0')
    await expect(failure).toHaveCount(0)
    expect(await isMarked(page)).toBe(true)
  } finally {
    await writeOnce(countViewPath, original)
    await rm(badgeViewPath, { force: true })
  }
})
