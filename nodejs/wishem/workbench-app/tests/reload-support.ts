import { expect, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isEqual } from '@thrashplay/wishem-core'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { copyOnce } from './write-script.js'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const root = join(import.meta.dirname, '..')
const sample = join(root, '..', 'sample-product')

export const COUNT_PATH = join(root, '.e2e-run-scripts', 'Count.ts')
export const COLOR_PATH = join(root, '.e2e-run-scripts', 'Color.ts')
export const ORIGINAL_COUNT = join(sample, 'scripts', 'Count.ts')
export const ORIGINAL_COLOR = join(sample, 'scripts', 'Color.ts')
export const COLOR_SIDECAR_PATH = join(root, '.e2e-run-scripts', 'Color.script.json')
export const ORIGINAL_COLOR_SIDECAR = join(sample, 'scripts', 'Color.script.json')
const statePath = join(root, '.e2e-run-product', 'state.json')
const originalState = join(sample, 'model', 'state.json')
const LINK = e2eLink('run')

/**
 * The limit of a wait for a reload: at least 3 times the expected time of less than 3 seconds.
 */
export const RELOAD = { timeout: 10_000 }
/**
 * The limit of each other wait: at least 3 times the expected time of less than 1 second.
 */
export const WAIT = { timeout: 3_000 }

/**
 * The sum of the limits of a reset: the link, the stop of `play`, the restored state, and the end of the rows of the
 * key `scripts`, 3 seconds each (less 1).
 */
export const RESET_LIMIT = 11_000

const poll = async (name: string, check: () => boolean) => {
  await expect.poll(check, { message: name, timeout: WAIT.timeout, intervals: [25] }).toBe(true)
}

/**
 * Stops `play`, restores the scripts and the model of the product.
 */
export const reset = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await port.submit(constructInputs.stop('play'))
      await poll('play stopped', () => entry()?.status === 'stopped')
    }
    await copyOnce(ORIGINAL_COUNT, COUNT_PATH)
    await copyOnce(ORIGINAL_COLOR, COLOR_PATH)
    await copyOnce(ORIGINAL_COLOR_SIDECAR, COLOR_SIDECAR_PATH)
    const state = await readFile(originalState, 'utf8')
    await writeFile(statePath, state)
    // The known event: the part `product` of the link holds the restored entities.
    const { entities } = JSON.parse(state) as { entities: unknown }
    await poll('the restored state', () =>
      isEqual((port.read().product as { entities: unknown } | undefined)?.entities, entities),
    )
    // The known event: the check of the restored scripts leaves no row of the key `scripts`.
    await poll(
      'no row of the key scripts',
      () => ((port.read().problems as { scripts?: unknown[] } | undefined)?.scripts?.length ?? 0) === 0,
    )
  } finally {
    link.close()
  }
}

export const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  return {
    area,
    /**
     * The run bar. Its attribute `data-scripts-version` has the version of the scripts that the construct runs.
     */
    bar: area.locator('[data-scripts-version]'),
    stage: area.getByRole('region', { name: 'Stage' }),
    status: area.getByRole('status', { name: 'Run state' }),
    line: area.getByRole('alert'),
    picture: area.getByRole('region', { name: 'Stage' }).getByRole('img', { name: /^Color #/ }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
  }
}

/**
 * The count that the stage shows.
 */
export const countOf = async (stage: Locator) => Number(/Count:? (\d+)/.exec((await stage.textContent()) ?? '')?.[1])

/**
 * The color that the picture of the stage shows.
 */
export const colorOf = async (page: Page) =>
  /Color (#[0-9a-f]{6})/.exec((await parts(page).picture.getAttribute('aria-label')) ?? '')?.[1]

/**
 * The version of the scripts that the run bar shows.
 */
export const versionOf = async (page: Page) => Number(await parts(page).bar.getAttribute('data-scripts-version', WAIT))

/**
 * Runs `change`, and waits until the run bar shows the next version of the scripts (the known event of a reload).
 */
export const reloadWith = async (page: Page, change: () => Promise<void>) => {
  const before = await versionOf(page)
  await change()
  await expect(parts(page).bar).toHaveAttribute('data-scripts-version', String(before + 1), RELOAD)
}
