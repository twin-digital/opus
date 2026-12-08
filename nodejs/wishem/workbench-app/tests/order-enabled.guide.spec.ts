import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { readLive } from './read-live.js'
import { join } from 'node:path'
import { isEqual } from '@thrashplay/wishem-core'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import {
  hubInputs,
  openLink,
  webSocketChannel,
  type Input,
  type Port,
  type RecordedInput,
} from '@thrashplay/wishem-hub'
import { COLOR_COMPONENT, COLOR_FIELD, COLOR_TYPE, COUNTER_COMPONENT } from '@thrashplay/wishem-sample-product'
import { e2eLink } from './e2e-urls.js'

const statePath = join(import.meta.dirname, '..', '.e2e-run-product', 'state.json')
const originalPath = join(import.meta.dirname, '..', '..', 'sample-product', 'model', 'state.json')
const LINK = e2eLink('run')
const SECOND_COLOR = 'c_5e0c2f6a-1d4b-4c8e-9a7f-3b2d1e0f9a8c'
const SECOND_COLOR_VALUE = '#b91c1c'
const ORDER = [COUNTER_COMPONENT, COLOR_COMPONENT, SECOND_COLOR]

// Each wait has its own limit: at least 3 times the expected time, and less than the test timeout.
const WAIT = { timeout: 15_000 }

test.use({ actionTimeout: 15_000, navigationTimeout: 15_000 })
test.describe.configure({ timeout: 90_000 })

interface StateFile {
  entities: {
    enabled: boolean
    components: { id: string; type: string; enabled: boolean; fields: Record<string, unknown> }[]
  }[]
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const poll = async (name: string, check: () => boolean, ms = 15_000) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`Timeout of ${ms} ms while waiting for: ${name}`)
    }
    await wait(25)
  }
}

/**
 * Gives a promise its own time limit, below the test timeout.
 */
const within = async <T>(name: string, promise: Promise<T>, ms = 15_000) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Timeout of ${ms} ms while waiting for: ${name}`))
    }, ms)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

let links = 0

/**
 * A link client of the workbench, with an input port.
 */
const workbenchLink = async () => {
  // Each link has its own ID: the hub frees the ID of a closed link after it sees the close.
  links += 1
  const id = `order-guide-${String(process.pid)}-${String(links)}`
  const link = await within(
    'the link to the workbench',
    openLink(await webSocketChannel(new WebSocket(LINK)), [{ id, kind: 'input' }]),
  )
  const port: Port = link.ports[id]
  const submit = (input: Input) => within(`the result of the input ${input.type}`, port.submit(input))
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  return { link, port, entry, submit }
}

const readState = async () => JSON.parse(await readLive(statePath)) as StateFile

/**
 * The flags of `state.json`: the flag of the entity, and the flags of its components as `true true false`.
 */
const flags = async () => {
  const entity = (await readState()).entities[0]
  return { entity: entity.enabled, components: entity.components.map((component) => component.enabled).join(' ') }
}

/**
 * Writes the state of the guide: the sample model with a second `Color` component.
 */
const writeGuideState = async () => {
  const state = JSON.parse(await readFile(originalPath, 'utf8')) as StateFile
  state.entities[0].components.push({
    id: SECOND_COLOR,
    type: COLOR_TYPE,
    enabled: true,
    fields: { [COLOR_FIELD]: SECOND_COLOR_VALUE },
  })
  await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`)
}

/**
 * Stops `play` and restores the original `state.json`.
 */
const reset = async () => {
  const { link, port, entry, submit } = await workbenchLink()
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await submit(constructInputs.stop('play'))
      await poll('the construct play is stopped', () => entry()?.status === 'stopped')
    }
    const original = await readFile(originalPath, 'utf8')
    await writeFile(statePath, original)
    // The host reads the file by a watcher: wait until the hub holds the original entities.
    const { entities } = JSON.parse(original) as StateFile
    await poll('the product store of the hub holds the original entities', () =>
      isEqual((port.read().product as { entities: unknown } | undefined)?.entities, entities),
    )
  } finally {
    link.close()
  }
}

const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  const stage = area.getByRole('region', { name: 'Stage' })
  return {
    stage,
    status: area.getByRole('status', { name: 'Run state' }),
    marked: stage.locator('[data-wishem-component]'),
    pictures: stage.getByRole('img', { name: /^Color #/ }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
    tick: async () => Number(/Tick (\d+)/.exec((await area.getByText(/^Tick \d+$/).textContent()) ?? '')?.[1]),
  }
}

const count = async (stage: Locator) => Number(/Count:? (\d+)/.exec((await stage.textContent()) ?? '')?.[1])

const colors = async (pictures: Locator) =>
  (await pictures.evaluateAll((all) => all.map((picture) => picture.getAttribute('aria-label')))).map((label) =>
    label?.replace('Color ', ''),
  )

const markIds = async (marked: Locator) =>
  marked.evaluateAll((all) => all.map((element) => (element as HTMLElement).dataset.wishemComponent))

const checkbox = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true })
/**
 * Clicks the check box. The box keeps its state until the model changes, so the test waits for the new state.
 */
const toggle = async (page: Page, name: string, enabled: boolean) => {
  await checkbox(page, name).click()
  if (enabled) {
    await expect(checkbox(page, name)).toBeChecked(WAIT)
  } else {
    await expect(checkbox(page, name)).not.toBeChecked(WAIT)
  }
}
const disabledBadge = (page: Page) => page.getByRole('navigation', { name: 'Entities' }).getByText('Disabled')
const ENTITY_BOX = 'Entity enabled'
const COUNTER_BOX = 'Counter c_3b9f1d2e enabled'
const FIRST_COLOR_BOX = 'Color c_8e2a5c71 enabled'
const SECOND_COLOR_BOX = 'Color c_5e0c2f6a enabled'

/**
 * Opens the page with the guide state, selects the entity, then runs and pauses the product.
 */
const openPaused = async (page: Page) => {
  await writeGuideState()
  await page.goto('/')
  const { status, control, tick } = parts(page)
  const item = page.getByRole('button', { name: /Counter, Color, Color/ })
  await expect(item).toBeVisible(WAIT)
  await item.click()
  await control('Run').click()
  await expect(status).toHaveText('Running', WAIT)
  // After one tick, the two colors are equal.
  await expect.poll(tick, WAIT).toBeGreaterThan(0)
  await control('Pause').click()
  await expect(status).toHaveText('Paused', WAIT)
}

test.beforeEach(async () => {
  await reset()
})

test.afterEach(async () => {
  await reset()
})

test('steps 2, 4, 5: the panel lists the components in order, and the stage draws one picture for each', async ({
  page,
}) => {
  await openPaused(page)
  const { stage, marked, pictures, tick } = parts(page)
  for (const name of [ENTITY_BOX, COUNTER_BOX, FIRST_COLOR_BOX, SECOND_COLOR_BOX]) {
    await expect(checkbox(page, name)).toBeChecked(WAIT)
  }
  await expect(page.getByRole('group', { name: /^Counter c_3b9f1d2e/ })).toBeVisible(WAIT)
  await expect(page.getByRole('group', { name: /^Color c_5e0c2f6a/ })).toBeVisible(WAIT)
  await expect(marked).toHaveCount(3, WAIT)
  // The inspector lists one group for each component, in order.
  const legends = await page
    .getByRole('group', { name: /^(Counter|Color) c_/ })
    .evaluateAll((all) =>
      all.map((group) => /c_[0-9a-f]{8}/.exec(group.querySelector('legend')?.textContent ?? '')?.[0]),
    )
  expect(legends).toEqual(ORDER.map((id) => id.slice(0, 10)))
  expect(await markIds(marked)).toEqual(ORDER)
  expect((await readState()).entities[0].components.map((component) => component.id)).toEqual(ORDER)
  await expect(pictures).toHaveCount(2, WAIT)
  expect(await count(stage)).toBe(await tick())
})

test('steps 6, 7: a disabled component has no picture, and the Color script does not change it', async ({ page }) => {
  await openPaused(page)
  const { stage, marked, pictures, control, tick } = parts(page)
  await expect(pictures).toHaveCount(2, WAIT)
  const before = await colors(pictures)
  expect(before[0]).toBe(before[1])
  await toggle(page, SECOND_COLOR_BOX, false)
  await expect(pictures).toHaveCount(1, WAIT)
  await expect(marked).toHaveCount(2, WAIT)
  expect(await markIds(marked)).toEqual([COUNTER_COMPONENT, COLOR_COMPONENT])
  await expect.poll(async () => (await flags()).components, WAIT).toBe('true true false')

  const paused = await tick()
  const pausedCount = await count(stage)
  await control('Step').click()
  await expect.poll(tick, WAIT).toBe(paused + 1)
  await expect.poll(async () => count(stage), WAIT).toBe(pausedCount + 1)
  const changed = (await colors(pictures))[0]
  expect(changed).not.toBe(before[0])
  await toggle(page, SECOND_COLOR_BOX, true)
  await expect(pictures).toHaveCount(2, WAIT)
  // The disabled component keeps the color of before the step.
  expect(await colors(pictures)).toEqual([changed, before[1]])
  expect(await markIds(marked)).toEqual(ORDER)

  await control('Step').click()
  await expect.poll(tick, WAIT).toBe(paused + 2)
  await expect.poll(async () => new Set(await colors(pictures)).size, WAIT).toBe(1)
  expect((await colors(pictures))[0]).not.toBe(changed)
  await expect.poll(async () => (await flags()).components, WAIT).toBe('true true true')
})

test('steps 8, 9: a disabled entity has no picture and no count change, and a hand edit of its flag shows', async ({
  page,
}) => {
  await openPaused(page)
  const { stage, marked, control, tick } = parts(page)
  const paused = await tick()
  const pausedCount = await count(stage)
  await toggle(page, ENTITY_BOX, false)
  await expect(marked).toHaveCount(0, WAIT)
  await expect(disabledBadge(page)).toBeVisible(WAIT)
  await control('Step').click()
  await expect.poll(tick, WAIT).toBe(paused + 1)
  await control('Step').click()
  await expect.poll(tick, WAIT).toBe(paused + 2)
  await expect(marked).toHaveCount(0, WAIT)
  await toggle(page, ENTITY_BOX, true)
  await expect(marked).toHaveCount(3, WAIT)
  // The Count script did not run for the disabled entity.
  await expect.poll(async () => count(stage), WAIT).toBe(pausedCount)
  await expect(disabledBadge(page)).toHaveCount(0, WAIT)

  const state = await readState()
  state.entities[0].enabled = false
  await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`)
  await expect(checkbox(page, ENTITY_BOX)).not.toBeChecked(WAIT)
  await expect(disabledBadge(page)).toBeVisible(WAIT)
  await expect(marked).toHaveCount(0, WAIT)
})

test('step 10: a stop and a start of play keep the flags', async ({ page }) => {
  await openPaused(page)
  const { status, marked, pictures, control } = parts(page)
  await toggle(page, SECOND_COLOR_BOX, false)
  await expect.poll(async () => (await flags()).components, WAIT).toBe('true true false')
  await control('Stop').click()
  await expect(status).toHaveText('Stopped', WAIT)
  await control('Run').click()
  await expect(status).toHaveText('Running', WAIT)
  await control('Pause').click()
  await expect(status).toHaveText('Paused', WAIT)
  await expect(marked).toHaveCount(2, WAIT)
  await expect(pictures).toHaveCount(1, WAIT)
  await expect(checkbox(page, SECOND_COLOR_BOX)).not.toBeChecked(WAIT)
  await expect(checkbox(page, FIRST_COLOR_BOX)).toBeChecked(WAIT)
  expect((await flags()).components).toBe('true true false')

  await toggle(page, ENTITY_BOX, false)
  await expect(marked).toHaveCount(0, WAIT)
  await control('Stop').click()
  await expect(status).toHaveText('Stopped', WAIT)
  await control('Run').click()
  await expect(status).toHaveText('Running', WAIT)
  await expect(marked).toHaveCount(0, WAIT)
  await expect(checkbox(page, ENTITY_BOX)).not.toBeChecked(WAIT)
  expect(await flags()).toEqual({ entity: false, components: 'true true false' })
})

test('a rewind of the workbench before the change of a flag restores the flag', async ({ page }) => {
  await openPaused(page)
  const { marked, pictures } = parts(page)
  const { link, port, submit } = await workbenchLink()
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  try {
    await toggle(page, SECOND_COLOR_BOX, false)
    await expect(pictures).toHaveCount(1, WAIT)
    await expect.poll(async () => (await flags()).components, WAIT).toBe('true true false')
    const isChange = (input: RecordedInput) => input.type === 'product/set-component-enabled'
    await expect.poll(() => applied.some(isChange), WAIT).toBe(true)
    const change = applied.find(isChange)

    expect(await submit(hubInputs.rewind((change?.seq ?? 1) - 1))).toMatchObject({ ok: true })
    // The restored flag (true) differs from the current flag (false).
    await expect(checkbox(page, SECOND_COLOR_BOX)).toBeChecked(WAIT)
    await expect(marked).toHaveCount(3, WAIT)
    expect(await markIds(marked)).toEqual(ORDER)
    await expect(pictures).toHaveCount(2, WAIT)
    await expect.poll(async () => (await flags()).components, WAIT).toBe('true true true')
  } finally {
    link.close()
  }
})
