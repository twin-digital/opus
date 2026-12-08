import { cpSync, mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import type { Model } from '@thrashplay/wishem-core'
import type { TaskEntry, TaskRequest } from '@thrashplay/wishem-update'

const FIXTURE = fileURLToPath(new URL('./fixtures/tasks', import.meta.url))

export const COMPONENT = 'c_11111111-1111-4111-8111-111111111111'
export const ENTITY = 'e_11111111-1111-4111-8111-111111111111'

const WIDGET = 'ct_11111111-1111-4111-8111-111111111111'
const SPRITE = 'ct_33333333-3333-4333-8333-333333333333'
const TARGET_FIELD = 'fld_44444444-4444-4444-8444-444444444444'
const SPRITE_NAME = 'fld_55555555-5555-4555-8555-555555555555'
const C_SPRITE = 'c_33333333-3333-4333-8333-333333333333'

/**
 * A workbench model whose component refers to a component of the product model.
 */
export const workbench: Model = {
  assets: [],
  definitions: [
    {
      id: WIDGET,
      label: 'Widget',
      fields: [{ id: TARGET_FIELD, label: 'target', type: 'component', requires: [{ name: 'name', type: 'string' }] }],
    },
  ],
  entities: [
    {
      id: ENTITY,
      enabled: true,
      components: [{ id: COMPONENT, type: WIDGET, enabled: true, fields: { [TARGET_FIELD]: C_SPRITE } }],
    },
  ],
}

export const product: Model = {
  assets: [],
  definitions: [{ id: SPRITE, label: 'Sprite', fields: [{ id: SPRITE_NAME, label: 'name', type: 'string' }] }],
  entities: [
    {
      id: 'e_22222222-2222-4222-8222-222222222222',
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: { [SPRITE_NAME]: 'slime' } }],
    },
  ],
}

/**
 * Rejects when `promise` is not settled in `ms` milliseconds.
 */
export const within = async <T>(promise: Promise<T>, ms = 10_000): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`no result in ${ms} ms`))
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Copies the fixture folder of the task scripts to a new temporary folder.
 */
export const copyTaskScripts = (): string => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-task-process-')))
  cpSync(FIXTURE, folder, { recursive: true })
  return folder
}

/**
 * The request for the event `type` of the fixture script `script` (default `Widget`), with the digest of the scripts that `folder` holds now.
 */
export const requestOf = async (
  folder: string,
  type: string,
  props: Record<string, string> = {},
  seq = 1,
  script = 'Widget',
  secrets?: readonly string[],
): Promise<TaskRequest> => {
  const { digest } = await loadScriptSet(folder)
  const mark: TaskEntry = {
    entity: ENTITY,
    script,
    event: { type, values: {} },
    props,
    version: 1,
    digest,
    timeLimit: 5,
    seq,
    path: [COMPONENT],
    pending: [],
    cycle: null,
    status: 'working',
    error: null,
    progress: null,
    made: null,
    outOfDate: false,
    ...(secrets === undefined ? {} : { secrets }),
  }
  return { component: COMPONENT, mark, state: {} }
}
