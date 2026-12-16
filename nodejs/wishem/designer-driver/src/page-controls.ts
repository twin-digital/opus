import type { Locator, Page } from '@playwright/test'
import { setTimeout as sleep } from 'node:timers/promises'
import type { CallResult } from './index.js'

const LOCATOR_MS = 5000
const MAX_KEYS = 500
const APPLY_MS = 3000
const APPLY_POLL_MS = 50

const CANDIDATES = 'input, textarea, select, [role="slider"], [role="combobox"]'

export type ControlKind = 'text' | 'textarea' | 'number' | 'select' | 'combobox' | 'slider' | 'color'

export interface ControlInfo {
  index: number
  name: string
  kind: ControlKind
  value: string
  disabled: boolean
  native: boolean
}

/**
 * Reads the visible controls that a person can fill, in the page. The function holds no closure: Playwright
 * serializes it. A control that is hidden, has no name, or is not a field (button, check box) is not in the result.
 */
export const readControls = (elements: Element[]): ControlInfo[] => {
  const TEXT_TYPES = ['text', 'search', 'email', 'url', 'tel', 'password', '']
  const text = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim()
  const nameOf = (element: Element): string => {
    const ids = element.getAttribute('aria-labelledby')
    if (ids !== null) {
      const joined = text(
        ids
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' '),
      )
      if (joined !== '') {
        return joined
      }
    }
    const aria = text(element.getAttribute('aria-label'))
    if (aria !== '') {
      return aria
    }
    const labels = (element as { labels?: NodeListOf<HTMLLabelElement> | null }).labels
    return labels === null || labels === undefined ? '' : text([...labels].map((label) => label.textContent).join(' '))
  }
  const result: ControlInfo[] = []
  elements.forEach((element, index) => {
    const tag = element.tagName.toLowerCase()
    const role = element.getAttribute('role')
    const type = element instanceof HTMLInputElement ? element.type : ''
    let kind: ControlKind | undefined
    if (tag === 'select') {
      kind = 'select'
    } else if (tag === 'textarea') {
      kind = 'textarea'
    } else if (role === 'slider' || type === 'range') {
      kind = 'slider'
    } else if (type === 'color') {
      kind = 'color'
    } else if (role === 'combobox') {
      kind = 'combobox'
    } else if (
      type === 'number' ||
      (tag === 'input' && ['decimal', 'numeric'].includes((element as HTMLInputElement).inputMode))
    ) {
      kind = 'number'
    } else if (tag === 'input' && TEXT_TYPES.includes(type)) {
      kind = 'text'
    }
    const name = nameOf(element)
    if (
      kind === undefined ||
      name === '' ||
      element.closest('[aria-hidden="true"]') !== null ||
      !element.checkVisibility()
    ) {
      return
    }
    const native = tag === 'input' || tag === 'textarea' || tag === 'select'
    let value: string
    if (element instanceof HTMLSelectElement) {
      value = element.selectedOptions.item(0)?.text ?? ''
    } else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      value = element.value
    } else if (role === 'slider') {
      value = element.getAttribute('aria-valuetext') ?? element.getAttribute('aria-valuenow') ?? ''
    } else {
      value = text(element.textContent)
    }
    const disabled = (element as HTMLInputElement).disabled || element.getAttribute('aria-disabled') === 'true'
    result.push({ index, name, kind, value, disabled, native })
  })
  return result
}

const fail = (command: string, message: string): CallResult => ({ exitCode: 1, out: '', err: `${command}: ${message}` })

const oneLine = (value: string) => value.replaceAll('\n', '\\n')

const scopeOf = async (
  page: Page,
  command: string,
  name: unknown,
): Promise<{ scope: Locator | Page } | { problem: CallResult }> => {
  if (typeof name !== 'string') {
    return { scope: page }
  }
  const scopes = page.locator(`[aria-label="${name.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"]`)
  const count = await scopes.count()
  if (count > 1) {
    return { problem: fail(command, `${String(count)} elements have the name "${name}"`) }
  }
  return { scope: scopes.first() }
}

const read = (scope: Locator | Page) => scope.locator(CANDIDATES).evaluateAll(readControls)

/**
 * The reason that `fill` does not set, or `undefined` when the one control is enabled.
 */
export const fillProblem = (label: string, matches: { disabled: boolean }[]): string | undefined => {
  if (matches.length === 0) {
    return `no control has the name "${label}"`
  }
  if (matches.length > 1) {
    return `${String(matches.length)} controls have the name "${label}"; use --in`
  }
  return matches[0]?.disabled ? `the control "${label}" is not enabled` : undefined
}

/**
 * True when the value of the control after the change is the value that was asked.
 */
export const sameValue = (kind: ControlKind, asked: string, after: string): boolean => {
  if (kind === 'number' || kind === 'slider') {
    const a = Number(asked)
    return after === asked || (asked.trim() !== '' && Number.isFinite(a) && a === Number(after))
  }
  if (kind === 'color') {
    return after.toLowerCase() === asked.toLowerCase()
  }
  return after === asked
}

/**
 * Reads until `done` accepts the value or APPLY_MS ends. A view that holds the value in the model changes the
 * control late.
 */
export const readUntil = async <T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> => {
  const end = performance.now() + APPLY_MS
  let value = await read()
  while (!done(value) && performance.now() < end) {
    await sleep(APPLY_POLL_MS)
    value = await read()
  }
  return value
}

const sliderByKeys = async (control: Locator, target: number): Promise<void> => {
  await control.focus({ timeout: LOCATOR_MS })
  const now = async () => Number(await control.getAttribute('aria-valuenow', { timeout: LOCATOR_MS }))
  let value = await now()
  for (let step = 0; step < MAX_KEYS && Number.isFinite(value) && value !== target; step++) {
    await control.press(value < target ? 'ArrowRight' : 'ArrowLeft', { timeout: LOCATOR_MS })
    const next = await readUntil(now, (read) => read !== value)
    if (next === value) {
      return
    }
    value = next
  }
}

const POPUP_MS = 3000
const TYPED_POPUP_MS = 1000

const popupItem = async (page: Page, control: Locator, asked: string): Promise<boolean> => {
  await control.click({ timeout: LOCATOR_MS })
  const option = page.getByRole('option', { name: asked, exact: true }).first()
  try {
    await option.waitFor({ state: 'visible', timeout: POPUP_MS })
  } catch {
    await page.keyboard.press('Escape')
    return false
  }
  await option.click({ timeout: LOCATOR_MS })
  return true
}

/**
 * Selects the option with this text, else with this value. Returns the text of the option, or `undefined`.
 */
const setSelect = async (control: Locator, asked: string): Promise<string | undefined> => {
  const options = await control.evaluate((element) =>
    [...(element as HTMLSelectElement).options].map((option) => ({ text: option.text, value: option.value })),
  )
  const hit = options.find((option) => option.text === asked) ?? options.find((option) => option.value === asked)
  if (hit === undefined) {
    return undefined
  }
  await control.selectOption({ value: hit.value }, { timeout: LOCATOR_MS })
  return hit.text
}

const settle = (page: Page) =>
  page
    .waitForFunction(() => document.querySelector('[aria-busy="true"]') === null, undefined, { timeout: LOCATOR_MS })
    .catch(() => undefined)

/**
 * `fill`: sets the one visible control with the name and prints the value that it has after the change.
 */
export const fillControl = async (page: Page, body: object): Promise<CallResult> => {
  const { label, value } = body as { label: string; value: string; in?: string }
  const scoped = await scopeOf(page, 'fill', (body as { in?: unknown }).in)
  if ('problem' in scoped) {
    return scoped.problem
  }
  const matches = (await read(scoped.scope)).filter((control) => control.name === label)
  const problem = fillProblem(label, matches)
  if (problem !== undefined) {
    return fail('fill', problem)
  }
  const found = matches.at(0)
  if (found === undefined) {
    return fail('fill', `no control has the name "${label}"`)
  }
  const control = scoped.scope.locator(CANDIDATES).nth(found.index)
  const refused = (after: string) =>
    fail('fill', `the control "${label}" does not accept "${oneLine(value)}"; it has "${oneLine(after)}"`)
  const current = async () => (await control.evaluateAll(readControls))[0]?.value ?? ''
  let accepted = !(found.kind === 'color' && !/^#[0-9a-f]{6}$/i.test(value))
  let expected = value
  try {
    if (!accepted) {
      // A color field takes only #rrggbb.
    } else if (found.kind === 'select') {
      const text = await setSelect(control, value)
      accepted = text !== undefined
      expected = text ?? value
    } else if (found.kind === 'combobox' && !found.native) {
      accepted = await popupItem(page, control, value)
    } else if (found.kind === 'slider' && !found.native) {
      await sliderByKeys(control, Number(value))
    } else {
      await control.fill(value, { timeout: LOCATOR_MS })
      if (found.kind === 'combobox') {
        const option = page.getByRole('option', { name: value, exact: true }).first()
        const shown = await option.waitFor({ state: 'visible', timeout: TYPED_POPUP_MS }).then(
          () => true,
          () => false,
        )
        if (shown) {
          await option.click({ timeout: LOCATOR_MS })
        }
      }
      if (found.kind !== 'slider' && found.kind !== 'color') {
        await control.blur({ timeout: LOCATOR_MS })
      }
    }
  } catch {
    return refused(await current())
  }
  await settle(page)
  const after = accepted ? await readUntil(current, (read) => sameValue(found.kind, expected, read)) : await current()
  if (!accepted || !sameValue(found.kind, expected, after)) {
    return refused(after)
  }
  return { exitCode: 0, out: `fill: ${label} = ${oneLine(after)}\n` }
}

/**
 * `controls`: prints the name, the kind, and the value of each visible control.
 */
export const listControls = async (page: Page, body: object): Promise<CallResult> => {
  const scoped = await scopeOf(page, 'controls', (body as { in?: unknown }).in)
  if ('problem' in scoped) {
    return scoped.problem
  }
  const controls = await read(scoped.scope)
  if (controls.length === 0) {
    return { exitCode: 0, out: 'controls: none\n' }
  }
  const lines = controls.map(
    (control) =>
      `${control.name} [${control.kind}] = ${oneLine(control.value)}${control.disabled ? ' [disabled]' : ''}`,
  )
  return { exitCode: 0, out: `${lines.join('\n')}\n` }
}
