import { cpSync, mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import type { TaskEntry, TaskRequest } from '@thrashplay/wishem-update'

const FIXTURE = fileURLToPath(new URL('./fixtures/tasks', import.meta.url))

export const COMPONENT = 'c_11111111-1111-4111-8111-111111111111'
export const ENTITY = 'e_11111111-1111-4111-8111-111111111111'

/** Copies the fixture folder of the task scripts to a new temporary folder. */
export const copyTaskScripts = (): string => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-task-process-')))
  cpSync(FIXTURE, folder, { recursive: true })
  return folder
}

/** The request for the event `type` of the fixture script, with the digest of the scripts that `folder` holds now. */
export const requestOf = async (
  folder: string,
  type: string,
  props: Record<string, string> = {},
  seq = 1,
): Promise<TaskRequest> => {
  const { digest } = await loadScriptSet(folder)
  const mark: TaskEntry = {
    entity: ENTITY,
    script: 'Widget',
    event: { type },
    props,
    version: 1,
    digest,
    timeLimit: 5,
    seq,
    status: 'working',
    error: null,
    progress: null,
  }
  return { component: COMPONENT, mark, state: {} }
}
