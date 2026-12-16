import type { Page } from '@playwright/test'

export interface RunState {
  status: string
  tick: string
  time: string
  enabled: string[]
  stage: string
}

export interface PanelEntity {
  name: string
  shortId: string
  selected: boolean
}

export interface PanelRow {
  group: string
  field: string
  value: string
  saving: boolean
  empty: boolean
}

export interface PageState {
  panel: boolean
  entities?: PanelEntity[]
  rows?: PanelRow[]
  alerts: string[]
  inspector?: string | undefined
  run: RunState | undefined
  tasks?: 'working' | 'idle'
  agent?: 'busy' | 'idle'
}

type PanelRead = Omit<PageState, 'run' | 'alerts'> & { alerts?: string[] }

/**
 * Reads the state of the run area: the run bar and the stage.
 */
export const readRun = (page: Page): Promise<RunState | undefined> =>
  page.evaluate(() => {
    const area = document.querySelector('aside[aria-label="Run"]')
    if (!area) {
      return undefined
    }
    const text = (element: Element | null | undefined) => (element?.textContent ?? '').trim()
    const status = text(area.querySelector('[role="status"]'))
    const ticks = [...area.querySelectorAll('[role="toolbar"] span')].map(text)
    const tick = ticks.find((value) => value.startsWith('Tick '))?.slice('Tick '.length) ?? '-'
    const time = ticks.find((value) => value.endsWith(' s')) ?? '-'
    const enabled = [...area.querySelectorAll('[role="toolbar"] button')]
      .filter((button) => button.getAttribute('aria-disabled') !== 'true')
      .map((button) => (text(button) === 'Step back' ? 'back' : text(button).toLowerCase()))
    const stage = area.querySelector('section[aria-label="Stage"]')
    const names = [...(stage?.querySelectorAll('[role="img"]') ?? [])].map(
      (element) => element.getAttribute('aria-label') ?? '',
    )
    const words = [...(stage?.querySelectorAll('p') ?? [])]
      .filter((element) => !element.classList.contains('font-mono'))
      .map(text)
    return { status, tick, time, enabled, stage: `${names.join(', ')}; ${words.join(' ')}`.trimEnd() }
  })

/**
 * Reads the state of the product panel in the page.
 */
export const readPanel = (page: Page): Promise<PanelRead> =>
  page.evaluate((): PanelRead => {
    const nav = document.querySelector('nav[aria-label="Entities"]')
    if (!nav) {
      return { panel: false }
    }
    const entities = [...nav.querySelectorAll('li button')].map((button) => {
      const name = button.querySelector('[data-entity-name]')?.textContent
      const shortId = button.querySelector('[data-entity-id]')?.textContent
      if (name == null || shortId == null) {
        throw new Error('an item of the entity list has no data-entity-name or no data-entity-id')
      }
      return { name, shortId, selected: button.getAttribute('aria-current') === 'true' }
    })
    const rows: PanelRow[] = []
    for (const fieldset of document.querySelectorAll('fieldset')) {
      const group = fieldset.querySelector('legend')?.textContent ?? ''
      for (const label of fieldset.querySelectorAll('label')) {
        const control = document.getElementById(label.htmlFor)
        if (!control) {
          continue
        }
        let value: string
        if (control instanceof HTMLInputElement && control.type === 'checkbox') {
          value = String(control.checked)
        } else if (control instanceof HTMLSelectElement) {
          value = control.selectedOptions.item(0)?.text ?? ''
        } else {
          value = (control as HTMLInputElement).value
        }
        rows.push({
          group,
          field: label.textContent,
          value,
          saving: control.getAttribute('aria-busy') === 'true',
          empty: [...(label.closest('div')?.querySelectorAll('*') ?? [])].some(
            (element) => element.children.length === 0 && element.textContent === 'no value',
          ),
        })
      }
    }
    const alerts = [...document.querySelectorAll('[role="alert"]')].map((element) => element.textContent)
    const zero = [...document.querySelectorAll('p')].find((element) => element.textContent === 'Inspector')
    const inspector = zero?.nextElementSibling?.textContent ?? undefined
    return { panel: true, entities, rows, alerts, inspector }
  })

/**
 * Reads the state of the page: the panel, the run area, and the alerts.
 */
export const readState = async (page: Page): Promise<PageState> => {
  const panel = await readPanel(page)
  const run = await readRun(page)
  const alerts =
    panel.alerts ??
    (await page.evaluate(() => [...document.querySelectorAll('[role="alert"]')].map((element) => element.textContent)))
  return { ...panel, alerts, run }
}

const formatRun = (run: RunState): string[] => [
  `run: ${run.status} tick ${run.tick} ${run.time} [${run.enabled.join(' ')}]`,
  `stage: ${run.stage}`,
]

/**
 * The lines of the `state` command, in the format of `page-driver.mjs`.
 */
export const formatState = (state: PageState): string => {
  const lines = [formatPage(state)]
  if (state.tasks !== undefined) {
    lines.push(`tasks: ${state.tasks}`)
  }
  if (state.agent !== undefined) {
    lines.push(`agent: ${state.agent}`)
  }
  return lines.join('\n')
}

const formatPage = (state: PageState): string => {
  if (!state.panel) {
    return [
      'panel: none',
      ...(state.run ? [...formatRun(state.run), ...state.alerts.map((alert) => `alert: ${alert}`)] : []),
    ].join('\n')
  }
  const lines = [
    `entities: ${(state.entities ?? []).map((entity) => `${entity.name} ${entity.shortId}${entity.selected ? ' [selected]' : ''}`).join('; ')}`,
    ...(state.rows ?? []).map(
      (row) =>
        `${row.group}.${row.field} = ${row.value}${row.saving ? ' [saving]' : ''}${row.empty ? ' [no value]' : ''}`,
    ),
    ...state.alerts.map((alert) => `alert: ${alert}`),
  ]
  if (state.inspector !== undefined) {
    lines.push(`inspector: ${state.inspector}`)
  }
  if (state.run) {
    lines.push(...formatRun(state.run))
  }
  return lines.join('\n')
}
