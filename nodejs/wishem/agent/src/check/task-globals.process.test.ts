import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startTaskProcess } from '@thrashplay/wishem-construct-manager/task-process'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { AMBIENT_SCRIPT } from './host.js'

/**
 * The limit of the test: more than the sum of the three limits below.
 */
const TEST_MS = 60_000
/**
 * The start of the task process and the run. Expected under 2 s.
 */
const RUN_MS = 20_000
/**
 * The close of the task process. Expected under 1 s.
 */
const CLOSE_MS = 10_000
/**
 * The check that no process of the folder stays.
 */
const GONE_MS = 10_000

const WIDGET = 'ct_11111111-1111-4111-8111-111111111111'
const COMPONENT = 'c_11111111-1111-4111-8111-111111111111'
const ENTITY = 'e_11111111-1111-4111-8111-111111111111'

interface Member {
  owner: string
  name: string
  where: 'prototype' | 'static'
}

interface Declared {
  globals: string[]
  members: Member[]
}

const nameOf = (name: ts.PropertyName): string => (ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : '')

/**
 * The globals and the members that the declaration text declares.
 */
const declaredIn = (text: string): Declared => {
  const file = ts.createSourceFile('ambient.d.ts', text, ts.ScriptTarget.ESNext, true)
  const globals: string[] = []
  const members: Member[] = []
  const interfaces = new Map<string, string[]>()
  for (const statement of file.statements) {
    if (ts.isInterfaceDeclaration(statement)) {
      interfaces.set(
        statement.name.text,
        statement.members.map((member) => (member.name ? nameOf(member.name) : '')).filter(Boolean),
      )
    }
  }
  for (const statement of file.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      globals.push(statement.name.text)
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) {
          continue
        }
        const owner = declaration.name.text
        globals.push(owner)
        for (const name of interfaces.get(owner) ?? []) {
          members.push({ owner, name, where: 'prototype' })
        }
        if (declaration.type && ts.isTypeLiteralNode(declaration.type)) {
          for (const member of declaration.type.members) {
            const name = member.name ? nameOf(member.name) : ''
            if (name !== '' && name !== 'prototype') {
              members.push({ owner, name, where: 'static' })
            }
          }
        }
      }
    }
  }
  return { globals, members }
}

/**
 * The text of a task script that gives the declared names that the task process lacks.
 */
const scriptOf = (declared: Declared): string => `
const GLOBALS: string[] = ${JSON.stringify(declared.globals)}
const MEMBERS: { owner: string; name: string; where: string }[] = ${JSON.stringify(declared.members)}

export default {
  globals: () => {
    const scope = globalThis as Record<string, any>
    const missing: string[] = []
    for (const name of GLOBALS) {
      if (typeof scope[name] === 'undefined') {
        missing.push(name)
      }
    }
    for (const { owner, name, where } of MEMBERS) {
      const base = where === 'prototype' ? scope[owner]?.prototype : scope[owner]
      if (base === undefined || base === null || !(name in base)) {
        missing.push(owner + (where === 'prototype' ? '.prototype.' : '.') + name)
      }
    }
    return { missing }
  },
}
`

/**
 * The IDs of the processes whose command line holds `text`.
 */
const processesOf = (text: string): number[] => {
  try {
    return execFileSync('pgrep', ['-f', text], { encoding: 'utf8' }).split('\n').filter(Boolean).map(Number)
  } catch {
    return []
  }
}

const untilNone = async (text: string, limitMs: number): Promise<number[]> => {
  let found = processesOf(text)
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        found = processesOf(text)
        if (found.length > 0) {
          throw new Error('not yet')
        }
      },
      { timeout: limitMs, interval: 100 },
    )
    .catch(() => undefined)
  return found
}

/**
 * Rejects when `promise` is not settled in `ms` milliseconds.
 */
const within = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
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

describe('the globals that the check of a script declares', () => {
  it('reads the declared names from the declaration text', () => {
    const { globals, members } = declaredIn(AMBIENT_SCRIPT)
    expect(globals).toEqual(
      expect.arrayContaining(['console', 'Response', 'Headers', 'AbortController', 'AbortSignal', 'URL']),
    )
    expect(globals).toEqual(expect.arrayContaining(['URLSearchParams', 'TextEncoder', 'TextDecoder', 'atob', 'btoa']))
    expect(globals).not.toContain('fetch')
    expect(AMBIENT_SCRIPT).not.toContain('RequestInit')
    expect(members).toEqual(
      expect.arrayContaining([
        { owner: 'Response', name: 'arrayBuffer', where: 'prototype' },
        { owner: 'AbortSignal', name: 'timeout', where: 'static' },
        { owner: 'console', name: 'log', where: 'static' },
      ]),
    )
  })

  it(
    'exist in a task process',
    async () => {
      const declared = declaredIn(AMBIENT_SCRIPT)
      const folder = await realpath(await mkdtemp(join(tmpdir(), 'wishem-task-globals-')))
      const scripts = join(folder, 'scripts')
      let task: ReturnType<typeof startTaskProcess> | undefined
      try {
        await mkdir(scripts)
        await writeFile(join(scripts, 'Widget.ts'), scriptOf(declared))
        await writeFile(join(scripts, 'Widget.script.json'), JSON.stringify({ componentType: WIDGET, props: {} }))
        const { digest } = await loadScriptSet(scripts)
        task = startTaskProcess({
          folder: scripts,
          bytes: () => Promise.reject(new Error('no bytes')),
          onLine: () => undefined,
        })
        const outcome = await within(
          task.execute(
            {
              component: COMPONENT,
              mark: {
                entity: ENTITY,
                script: 'Widget',
                event: { type: 'globals', values: {} },
                props: {},
                version: 1,
                digest,
                timeLimit: 10,
                seq: 1,
                status: 'working',
                error: null,
                progress: null,
                path: [COMPONENT],
                pending: [],
                cycle: null,
                made: null,
                outOfDate: false,
              },
              state: {},
            },
            new AbortController().signal,
            () => undefined,
          ),
          RUN_MS,
        )
        expect(outcome).toEqual({ result: { missing: [] } })
      } finally {
        try {
          if (task) {
            await within(task.close(), CLOSE_MS)
          }
          expect(await untilNone(folder, GONE_MS)).toEqual([])
        } finally {
          for (const pid of processesOf(folder)) {
            try {
              process.kill(pid, 'SIGKILL')
            } catch {
              // The process is gone.
            }
          }
          await rm(folder, { recursive: true, force: true })
        }
      }
    },
    TEST_MS,
  )
})
