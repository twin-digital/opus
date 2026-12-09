import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs, webSocketChannel, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { scriptsFolder } from '@thrashplay/wishem-workbench'
import { writeOnce } from './write-script.js'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

// Steps 3, 4, 5, 6, 7, and 9 of "The test guide", in one test, on the server `--scripts`.
// 25 waits of 3 seconds (3 times the expected time of at most 1 second) are 75 seconds. The timeout is 100 seconds.
const LINK = e2eLink('scripts')
const WAIT_MS = 3000
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const RENAMES = 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45'
const scriptPath = join(import.meta.dirname, '..', '.e2e-scripts', 'AppBar.ts')

test.setTimeout(100_000)

const heading = (page: Page, title: string) => page.getByRole('heading', { name: title })

const renameInPage = async (page: Page, from: string, to: string) => {
  await heading(page, from).click()
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeFocused()
  await page.keyboard.type(to)
  await page.keyboard.press('Enter')
}

/**
 * Opens a link with an output subsystem and an input subsystem, and keeps each applied input in order.
 */
const watchLink = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [
    { id: 'guide-output', kind: 'output' },
    { id: 'guide-input', kind: 'input' },
  ])
  const output = link.ports['guide-output']
  const applied: RecordedInput[] = []
  const listeners = new Set<() => void>()
  output.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
      listeners.forEach((listener) => {
        listener()
      })
    }
  })

  /**
   * Waits for the next applied input that matches, after the inputs that it gave before.
   */
  let cursor = 0
  const next = (name: string, match: (input: RecordedInput) => boolean): Promise<RecordedInput> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        listeners.delete(check)
        reject(new Error(`Timeout of ${WAIT_MS} ms while waiting for: ${name}`))
      }, WAIT_MS)
      function check() {
        while (cursor < applied.length) {
          const input = applied[cursor++]
          if (match(input)) {
            clearTimeout(timer)
            listeners.delete(check)
            resolve(input)
            return
          }
        }
      }
      listeners.add(check)
      check()
    })

  /**
   * Waits until each match has an applied input after the inputs that earlier waits took, in any order.
   * A hand edit of a script gives a `code/set-files` input and an `update/reload` input.
   */
  const together = (name: string, matches: ((input: RecordedInput) => boolean)[]): Promise<RecordedInput[]> => {
    const from = cursor
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        listeners.delete(check)
        reject(new Error(`Timeout of ${WAIT_MS} ms while waiting for: ${name}`))
      }, WAIT_MS)
      function check() {
        const found = matches.map((match) => applied.slice(from).find(match))
        if (found.every((input) => input !== undefined)) {
          clearTimeout(timer)
          listeners.delete(check)
          cursor = applied.length
          resolve(found)
        }
      }
      listeners.add(check)
      check()
    })
  }

  const values = () => {
    const model = output.read().store as Model
    const fields = model.entities[0].components[0].fields
    return { title: fields[TITLE], renames: fields[RENAMES] }
  }
  const update = () => output.read().update as UpdatePart
  return { link, input: link.ports['guide-input'], next, together, values, update, applied }
}

test('steps 3 to 9: the workbench scripts rename, send, reload, fault, resume, and rewind', async ({ page }) => {
  test.expect.configure({ timeout: WAIT_MS })
  const original = await readFile(join(scriptsFolder, 'AppBar.ts'), 'utf8')
  expect(original).toContain('+ 1 }')
  const { link, input, next, together, values, update } = await watchLink()
  try {
    await page.goto('/')
    await expect(heading(page, 'Wishem')).toBeVisible()
    const reset = page.getByRole('button', { name: 'Reset title' })
    await expect(reset).toBeVisible()

    // Step 3: rename. Input 2.
    const rename = next('the rename', (applied) => applied.type === 'store/set-field')
    await renameInPage(page, 'Wishem', 'Wishem studio')
    const renamed = await rename
    expect(renamed.seq).toBe(2)
    await expect(heading(page, 'Wishem studio')).toBeVisible()
    expect(values()).toEqual({ title: 'Wishem studio', renames: 1 })

    // Step 4: Reset title. Input 3.
    const sent = next('update/send', (applied) => applied.type === 'update/send')
    await reset.click()
    expect((await sent).seq).toBe(3)
    await expect(heading(page, 'Wishem')).toBeVisible()
    expect(values()).toEqual({ title: 'Wishem', renames: 1 })

    // Step 5: `+ 10`, then rename. Inputs 4 and 5 are the set-files and the reload, in any order. Input 6 is the rename.
    const reloaded = (version: number) =>
      next(`reload to version ${version}`, (applied) => {
        const payload = applied.payload as { version?: number } | null
        return applied.type === 'update/reload' && payload?.version === version
      })
    const isReload = (version: number) => (applied: RecordedInput) =>
      applied.type === 'update/reload' && (applied.payload as { version?: number } | null)?.version === version
    const isSetFiles = (applied: RecordedInput) => applied.type === 'code/set-files'
    const edited = async (text: string, version: number, first: number) => {
      const both = together(`set-files and reload to version ${version}`, [isSetFiles, isReload(version)])
      await writeOnce(scriptPath, text)
      expect((await both).map((applied) => applied.seq).sort((a, b) => a - b)).toEqual([first, first + 1])
    }
    await edited(original.replace('+ 1 }', '+ 10 }'), 2, 4)
    const second = next('the second rename', (applied) => applied.type === 'store/set-field')
    await renameInPage(page, 'Wishem', 'Studio two')
    expect((await second).seq).toBe(6)
    await expect(heading(page, 'Studio two')).toBeVisible()
    expect(values()).toEqual({ title: 'Studio two', renames: 11 })

    // Step 6: `changed` throws. Inputs 7 and 8, then the rename 9. The press of Reset title gives no input.
    await edited(
      original.replace('+ 1 }', '+ 10 }').replace('changed: (', "changed: () => { throw new Error('boom') }, old: ("),
      3,
      7,
    )
    const third = next('the third rename', (applied) => applied.type === 'store/set-field')
    await renameInPage(page, 'Studio two', 'Studio three')
    expect((await third).seq).toBe(9)
    const callout = page.getByRole('alert').filter({ hasText: 'Script error' })
    await expect(callout).toContainText(
      'The script AppBar failed at the event changed: boom. Correct the script, then press Resume.',
    )
    await expect(callout).toContainText('AppBar C_5D1F8A3E')
    expect(values()).toEqual({ title: 'Studio three', renames: 11 })
    expect(update().fault).toMatchObject({ script: 'AppBar', event: 'changed', message: 'boom' })
    await reset.click()
    await expect(
      page.getByText('The title is not reset. A fault of the script AppBar holds the construct.'),
    ).toBeVisible()

    // Step 7: the original script, Resume, Reset title. Inputs 10 and 11, then 12 and 13.
    await edited(original, 4, 10)
    await expect(callout).toContainText('The construct has the new code. Press Resume to continue.')
    const resumed = next('update/resume', (applied) => applied.type === 'update/resume')
    await callout.getByRole('button', { name: 'Resume' }).click()
    expect((await resumed).seq).toBe(12)
    await expect(callout).toHaveCount(0)
    const again = next('update/send after the resume', (applied) => applied.type === 'update/send')
    await reset.click()
    expect((await again).seq).toBe(13)
    await expect(heading(page, 'Wishem')).toBeVisible()
    const before = values()
    expect(before).toEqual({ title: 'Wishem', renames: 12 })

    // Step 9: edit the script, then rewind to the input of step 3. The rewind restores the file, and the watch loads it
    // as the version 6. The sequence numbers are those of the results.
    await edited(original.replace('+ 1 }', '+ 20 }'), 5, 14)
    const restored = reloaded(6)
    const rewound = await input.submit(hubInputs.rewind(renamed.seq))
    expect(rewound).toMatchObject({ ok: true })
    expect((await restored).seq).toBeGreaterThan((rewound as { seq: number }).seq)
    expect(await readFile(scriptPath, 'utf8')).toBe(original)
    const after = values()
    expect(after).toEqual({ title: 'Wishem studio', renames: 1 })
    expect(after).not.toEqual(before)
    await expect(heading(page, 'Wishem studio')).toBeVisible()
  } finally {
    await writeOnce(scriptPath, original)
    link.close()
  }
})
