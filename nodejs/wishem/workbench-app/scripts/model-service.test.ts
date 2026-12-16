// @vitest-environment node
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { judgeFixedTexts } from '@thrashplay/wishem-image-pipeline/node'
import { criteriaMarkOf } from '@thrashplay/wishem-scripts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModelServiceError, startModelService } from './model-service.ts'
import type { ModelHost } from '@thrashplay/wishem-construct-manager/node'

const FAKE_BIN = pathToFileURL(
  fileURLToPath(
    new URL('../node_modules/@thrashplay/wishem-fake-image-service/bin/wishem-fake-claude.js', import.meta.url),
  ),
).href

// The expected time of one fake ask is 0.5 s. The wait is more than 3 times that.
const ASK_MS = 10_000
const TEST_MS = 30_000

const CRITERIA_FILE_TEXT = 'fake criteria:\n  a red square\tscores high\n'
const CRITERIA = 'fake criteria: a red square scores high '

describe('the model service of the workbench', { timeout: TEST_MS }, () => {
  let root = ''
  let command = ''
  let criteriaFile = ''
  let modelLog = ''
  let fakeLog = ''
  let host: ModelHost | undefined
  const lines: string[] = []

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'model-service-test-'))
    command = join(root, 'fake.mjs')
    criteriaFile = join(root, 'criteria.txt')
    modelLog = join(root, 'model.jsonl')
    fakeLog = join(root, 'fake.jsonl')
    await writeFile(command, `#!/usr/bin/env node\nawait import(${JSON.stringify(FAKE_BIN)})\n`)
    await chmod(command, 0o755)
    await writeFile(criteriaFile, CRITERIA_FILE_TEXT)
    vi.stubEnv('WISHEM_FAKE_CLAUDE_LOG', fakeLog)
    lines.length = 0
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await host?.stop()
    host = undefined
    await rm(root, { recursive: true, force: true })
  })

  const start = async (env: Record<string, string>) => {
    host = await startModelService({ env, log: (line) => lines.push(line) })
    return host
  }

  const ask = (service: ModelHost, system: string, text = 'hello') =>
    service.ask({ model: 'fake-model', system, text, images: [new Uint8Array([1])] })

  it('has no criteria with no variable, and fails an ask of a fixed text', async () => {
    const service = await start({})
    expect(service.criteriaMark).toBe('none')
    const [fixed] = await judgeFixedTexts()
    await expect(ask(service, fixed)).rejects.toThrow('The model service has no criteria.')
  })

  it('reads the criteria file with each run of white space as one space', async () => {
    const service = await start({ WISHEM_JUDGE_CRITERIA: criteriaFile })
    expect(service.criteriaMark).toBe(criteriaMarkOf(CRITERIA))
    expect(lines.join('\n')).not.toContain('red square')
  })

  it('stops with a file that is not an absolute path or that is not readable', async () => {
    await expect(start({ WISHEM_JUDGE_CRITERIA: 'criteria.txt' })).rejects.toThrow(ModelServiceError)
    await expect(start({ WISHEM_JUDGE_CRITERIA: join(root, 'none.txt') })).rejects.toThrow(ModelServiceError)
  })

  it('runs WISHEM_MODEL_COMMAND with the fixed texts of the judge, and logs a refusal in WISHEM_MODEL_LOG', async () => {
    const [fixed] = await judgeFixedTexts()
    const service = await start({
      WISHEM_JUDGE_CRITERIA: criteriaFile,
      WISHEM_MODEL_COMMAND: command,
      WISHEM_MODEL_LOG: modelLog,
    })
    const answer = await Promise.race([
      ask(service, fixed),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => {
          reject(new Error('no answer'))
        }, ASK_MS),
      ),
    ])
    expect(answer.tokens).toBe(1150)
    const fake = (await readFile(fakeLog, 'utf8')).trim().split('\n')
    expect(fake).toHaveLength(1)

    await expect(ask(service, 'a plain text', 'a text with {{criteria}}')).rejects.toThrow(
      'The criteria marker is not in a fixed text.',
    )
    const log = await readFile(modelLog, 'utf8')
    expect(log).toContain('criteria-refused')
    expect(log).not.toContain('red square')
    expect((await readFile(fakeLog, 'utf8')).trim().split('\n')).toHaveLength(1)
  })
})
