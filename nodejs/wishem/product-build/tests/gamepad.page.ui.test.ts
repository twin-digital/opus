// The gamepad of the input map on the page of the extracted build of the fixture `input-map`, in a browser.
import { cpSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  MOVE_X_FIELD,
  MOVE_Y_FIELD,
  PAD_FIELD,
  RUNNER_COMPONENT,
  SWINGS_FIELD,
  SWORD_FIELD,
  X_FIELD,
} from '@thrashplay/wishem-sample-product'
import {
  addresses,
  cleanup,
  extract,
  openClient,
  SAMPLE,
  start,
  tempFolder,
  waitFor,
  WISHEM,
  within,
} from './support.ts'
import type { Applied, Client, Proc } from './support.ts'

/**
 * Expected times: a build about 2 s, a start of run.mjs about 1 s, a page picture about 1 s, a gamepad change under
 * 100 ms. Each wait has its own limit, and the sum of the limits of a test is less than its timeout.
 */
const WAIT_MS = 10_000
const PAD_MS = 5_000
const SHOW_MS = 30_000
const BUILD_MS = 90_000

const FIXTURE = join(SAMPLE, 'fixtures', 'input-map')
const FAKE = join(SAMPLE, '..', 'renderer-react', 'test-support', 'fake-gamepad.js')
const EXPECTED = JSON.parse(readFileSync(join(FIXTURE, 'expected-fields-gamepad.json'), 'utf8')) as Record<
  string,
  unknown
>

let root = ''

test.beforeAll(async () => {
  test.setTimeout(150_000)
  const copy = join(await tempFolder(), 'input-map')
  cpSync(FIXTURE, copy, { recursive: true })
  const out = join(await tempFolder(), 'runner')
  const build = start(process.execPath, [
    WISHEM,
    'build',
    '--product',
    join(copy, 'model'),
    '--product-scripts',
    join(copy, 'scripts'),
    '--product-views',
    join(copy, 'views'),
    '--name',
    'runner',
    '--out',
    out,
  ])
  try {
    expect(await within('the build', build.exit, BUILD_MS), build.stderr.join('\n')).toBe(0)
  } finally {
    build.kill('SIGKILL')
  }
  const run = await tempFolder()
  extract(`${out}.tar.gz`, run)
  root = join(run, 'runner')
})

test.afterAll(cleanup)

interface Session {
  proc: Proc
  client: Client
}

interface FakeState {
  axes?: number[]
  pressed?: string[]
}

const fake = (page: Page, method: 'connect' | 'set' | 'disconnect', state?: FakeState) =>
  within(
    `the call ${method} of the fake gamepad`,
    page.evaluate(
      ({ name, argument }) => {
        const pad = (globalThis as unknown as { wishemFakeGamepad: Record<string, (value?: unknown) => void> })
          .wishemFakeGamepad
        pad[name](argument)
      },
      { name: method, argument: state },
    ),
    PAD_MS,
  )

/**
 * Waits for `count` animation frames of the page.
 */
const frames = (page: Page, count: number) =>
  within(
    `${String(count)} frames`,
    page.evaluate(
      (left) =>
        new Promise<void>((resolve) => {
          const next = (remaining: number) => {
            if (remaining <= 0) {
              resolve()
            } else {
              requestAnimationFrame(() => {
                next(remaining - 1)
              })
            }
          }
          next(left)
        }),
      count,
    ),
    PAD_MS,
  )

/**
 * Starts run.mjs, opens the page with the fake gamepad, and runs `steps` before and after `Start`. Stops the process
 * also when a step fails.
 */
const withPage = async (page: Page, steps: (session: Session, press: () => Promise<void>) => Promise<void>) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text())
    }
  })
  await page.addInitScript({ path: FAKE })
  const proc = start(process.execPath, ['run.mjs', '--port', '0'], root)
  let client: Client | undefined
  try {
    const found = await waitFor('the link line', () => addresses(proc.lines), WAIT_MS)
    client = await within('the link client', openClient(found.link), WAIT_MS)
    await page.goto(found.page, { timeout: WAIT_MS })
    const button = page.getByRole('button', { name: 'Start' })
    await expect(button).toBeFocused({ timeout: SHOW_MS })
    const press = async () => {
      await within('the key press of Enter', page.keyboard.press('Enter'), PAD_MS)
      await expect(button).toBeHidden({ timeout: WAIT_MS })
      await expect(page.locator('#root-views')).toBeFocused({ timeout: WAIT_MS })
    }
    await steps({ proc, client }, press)
    expect(errors).toEqual([])
  } finally {
    client?.close()
    proc.kill('SIGINT')
    try {
      await within('the stop', proc.exit, WAIT_MS)
    } finally {
      proc.kill('SIGKILL')
    }
  }
}

const valuesOf = (event: Applied) => (event.payload as { values: unknown }).values

const sends = (client: Client) =>
  client
    .inputs()
    .filter(({ type }) => type === 'update/send')
    .map(valuesOf)

const fieldsOf = (client: Client) => {
  const fields = client.fields(RUNNER_COMPONENT)
  return {
    moveX: fields[MOVE_X_FIELD],
    moveY: fields[MOVE_Y_FIELD],
    sword: fields[SWORD_FIELD],
    swings: fields[SWINGS_FIELD],
    pad: fields[PAD_FIELD],
  }
}

/**
 * Waits until the fields hold `expected` (members that are not given are not compared).
 */
const expectFields = (client: Client, expected: Partial<ReturnType<typeof fieldsOf>>) =>
  expect.poll(() => fieldsOf(client), { timeout: PAD_MS }).toMatchObject(expected)

test('the cover takes no gamepad, and the stick after Start gives a send with gamepad true', async ({ page }) => {
  test.setTimeout(180_000)
  await withPage(page, async ({ client }, press) => {
    await fake(page, 'connect')
    await fake(page, 'set', { axes: [1, 0, 0, 0] })
    await expect.poll(() => client.fields(RUNNER_COMPONENT)[X_FIELD], { timeout: PAD_MS }).toBeDefined()
    await frames(page, 10)
    expect(sends(client)).toEqual([])
    expect(fieldsOf(client).pad).toBeFalsy()

    await press()

    await expect.poll(() => sends(client).length, { timeout: PAD_MS }).toBe(1)
    expect(sends(client)).toEqual([{ moveX: 1, moveY: 0, sword: false, gamepad: true }])
    await expectFields(client, { moveX: 1, pad: true })
    const x = (): unknown => client.fields(RUNNER_COMPONENT)[X_FIELD]
    const before = Number(x())
    await expect.poll(() => Number(x()), { timeout: PAD_MS }).toBeGreaterThan(before)
  })
})

test('the same gamepad steps give the fields of the stage, and the disconnect releases', async ({ page }) => {
  test.setTimeout(180_000)
  await withPage(page, async ({ client }, press) => {
    await press()
    await fake(page, 'connect')
    await expectFields(client, { pad: true })
    await fake(page, 'set', { axes: [0.6, 0, 0, 0] })
    await expectFields(client, { moveX: 0.5 })
    await fake(page, 'set', { pressed: ['DpadLeft'] })
    await expectFields(client, { moveX: -1 })
    await fake(page, 'set', { pressed: [] })
    await expectFields(client, { moveX: 0.5 })
    for (const [swings, button] of [
      [1, 'FaceDown'],
      [2, 'FaceLeft'],
    ] as const) {
      await fake(page, 'set', { pressed: [button] })
      await expectFields(client, { sword: true, swings })
      await fake(page, 'set', { pressed: [] })
      await expectFields(client, { sword: false, swings })
    }
    await fake(page, 'set', { axes: [0, 0, 0, 0] })
    await expectFields(client, { moveX: 0 })
    expect(fieldsOf(client)).toEqual(EXPECTED)

    await fake(page, 'set', { axes: [1, 0, 0, 0] })
    await expectFields(client, { moveX: 1, pad: true })
    await fake(page, 'disconnect')
    await expectFields(client, { moveX: 0, moveY: 0, pad: false })
    expect(sends(client).at(-1)).toEqual({ moveX: 0, moveY: 0, sword: false, gamepad: false })
  })
})
