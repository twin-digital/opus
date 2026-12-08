import { expect, test } from '@playwright/test'
import type { Model } from '@thrashplay/wishem-core'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { COUNT_FIELD } from '@thrashplay/wishem-sample-product'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

// Step 11 of "The test guide": a product view on the stage sends a custom event to the product construct.
// The waits of a test add up to 85 seconds or less (`play` starts in about 1 second): the timeout is 90 seconds.
const LINK = e2eLink('stage-send')
const WAIT_MS = 10_000

test.setTimeout(90_000)

/**
 * Waits for the known event of a link: `check` holds after a started or applied event.
 */
const until = (port: Port, name: string, check: () => boolean): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unsubscribe()
      reject(new Error(`Timeout of ${WAIT_MS} ms while waiting for: ${name}`))
    }, WAIT_MS)
    const done = () => {
      if (check()) {
        clearTimeout(timer)
        unsubscribe()
        resolve()
        return true
      }
      return false
    }
    const unsubscribe = port.subscribe(() => {
      done()
    })
    done()
  })

const countOf = (port: Port): number => {
  const model = port.read().store as Model | undefined
  const value = model?.entities.flatMap(({ components }) => components).find((c) => COUNT_FIELD in c.fields)?.fields[
    COUNT_FIELD
  ]
  return typeof value === 'number' ? value : -1
}

test('step 11: a product view on the stage sends reset and the count goes back to 0', async ({ page }) => {
  const workbench = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const manager: Port = workbench.ports.guide
  const entry = () => (manager.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  let probe: Awaited<ReturnType<typeof openTestLink>> | undefined
  try {
    await page.goto('/')
    const area = page.getByRole('complementary', { name: 'Run' })
    const stage = area.getByRole('region', { name: 'Stage' })
    const control = (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })

    await control('Run').click()
    // Wait 1: `play` runs and its link is known.
    await until(manager, 'play runs with a link', () => entry()?.status === 'running' && entry()?.link !== undefined)
    probe = await openTestLink(await webSocketChannel(new WebSocket(entry()?.link ?? '')), [
      { id: 'probe', kind: 'output' },
    ])
    const play = probe.ports.probe
    // Wait 2: the applied event of the stage link with a count of 5 or more.
    await until(play, 'a count of 5 or more', () => countOf(play) >= 5)

    await control('Pause').click()
    // Wait 3: the clock of `play` is paused.
    await until(play, 'play paused', () => (play.read().time as { running: boolean } | undefined)?.running === false)

    // Wait 4: the stage shows the paused count.
    const shown = stage.locator('p', { hasText: /^Count \d+$/ })
    await expect(shown).toHaveText(/^Count ([5-9]|\d{2,})$/, { timeout: WAIT_MS })
    const before = Number(/\d+/.exec((await shown.textContent()) ?? '')?.[0])
    expect(before).toBeGreaterThanOrEqual(5)

    await stage.getByRole('button', { name: 'Reset count' }).click()
    // Wait 5: the stage shows the count 0, which differs from the count before the press.
    await expect(shown).toHaveText('Count 0', { timeout: WAIT_MS })
    expect(countOf(play)).toBe(0)
  } finally {
    probe?.close()
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await manager.submit(constructInputs.stop('play'))
      await until(manager, 'play stopped', () => entry()?.status === 'stopped').catch(() => undefined)
    }
    workbench.close()
  }
})

test('step 11: a product view on the stage that sets a field gets a visible message and no change', async ({
  page,
}) => {
  const workbench = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const manager: Port = workbench.ports.guide
  const entry = () => (manager.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  let probe: Awaited<ReturnType<typeof openTestLink>> | undefined
  try {
    await page.goto('/')
    const area = page.getByRole('complementary', { name: 'Run' })
    const stage = area.getByRole('region', { name: 'Stage' })
    const message = area.getByRole('status', { name: 'Stage message' })
    const control = (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
    await control('Run').click()
    await until(manager, 'play runs with a link', () => entry()?.status === 'running' && entry()?.link !== undefined)
    probe = await openTestLink(await webSocketChannel(new WebSocket(entry()?.link ?? '')), [
      { id: 'probe', kind: 'output' },
    ])
    const play = probe.ports.probe
    await until(play, 'a count of 1 or more', () => countOf(play) >= 1)
    await control('Pause').click()
    await until(play, 'play paused', () => (play.read().time as { running: boolean } | undefined)?.running === false)
    await expect(message).toBeEmpty()
    const paused = countOf(play)

    const setCount = stage.getByRole('button', { name: 'Set count', exact: true })
    await setCount.click()
    await expect(message).toHaveText(
      'The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.',
      { timeout: WAIT_MS },
    )
    await setCount.click()
    // The game keeps the focus.
    await expect(setCount).toBeFocused()
    // The next applied tick of play shows that the two refusals did not change the count.
    await control('Step').click()
    await until(play, 'a tick after the second press', () => countOf(play) === paused + 1)
    await expect(stage.locator('p', { hasText: /^Count \d+$/ })).toHaveText(`Count ${paused + 1}`, {
      timeout: WAIT_MS,
    })
    await expect(message.locator('> *')).toHaveCount(1)
  } finally {
    probe?.close()
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await manager.submit(constructInputs.stop('play'))
      await until(manager, 'play stopped', () => entry()?.status === 'stopped').catch(() => undefined)
    }
    workbench.close()
  }
})

test('a product view on the stage sends add with a value', async ({ page }) => {
  const workbench = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const manager: Port = workbench.ports.guide
  const entry = () => (manager.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  let probe: Awaited<ReturnType<typeof openTestLink>> | undefined
  try {
    await page.goto('/')
    const area = page.getByRole('complementary', { name: 'Run' })
    const stage = area.getByRole('region', { name: 'Stage' })
    const control = (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
    await control('Run').click()
    await until(manager, 'play runs with a link', () => entry()?.status === 'running' && entry()?.link !== undefined)
    probe = await openTestLink(await webSocketChannel(new WebSocket(entry()?.link ?? '')), [
      { id: 'probe', kind: 'output' },
    ])
    const play = probe.ports.probe
    await until(play, 'a count of 1 or more', () => countOf(play) >= 1)
    await control('Pause').click()
    await until(play, 'play paused', () => (play.read().time as { running: boolean } | undefined)?.running === false)
    const before = countOf(play)
    const shown = stage.locator('p', { hasText: /^Count \d+$/ })
    await expect(shown).toHaveText(`Count ${before}`, { timeout: WAIT_MS })

    const sends: unknown[] = []
    play.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'update/send') {
        sends.push(event.input.payload)
      }
    })
    await stage.getByRole('button', { name: 'Add 5', exact: true }).click()
    await expect(shown).toHaveText(`Count ${before + 5}`, { timeout: WAIT_MS })
    await until(play, 'the count plus 5', () => countOf(play) === before + 5)
    expect(sends).toEqual([{ component: expect.any(String), name: 'add', values: { by: 5 } }])
    await expect(area.getByRole('status', { name: 'Stage message' })).toBeEmpty()
  } finally {
    probe?.close()
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await manager.submit(constructInputs.stop('play'))
      await until(manager, 'play stopped', () => entry()?.status === 'stopped').catch(() => undefined)
    }
    workbench.close()
  }
})
