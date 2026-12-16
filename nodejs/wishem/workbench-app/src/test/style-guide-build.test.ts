// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { prepareStyleGuide, styleGuideKey, type StyleGuideBuildIo } from './style-guide-build.js'

const TREE = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678'

interface FakeOptions {
  status?: string | undefined
  tree?: string | undefined
  key?: string | undefined
  buildOk?: boolean
}

const fake = (options: FakeOptions = {}) => {
  const state = {
    key: 'key' in options ? options.key : undefined,
    builds: 0,
    gitCalls: [] as string[][],
    logs: [] as string[],
    writes: [] as string[],
    removes: 0,
  }
  const io: StyleGuideBuildIo = {
    git: (args) => {
      state.gitCalls.push(args)
      if (args[0] === 'status') {
        return 'status' in options ? options.status : ''
      }
      return 'tree' in options ? options.tree : `${TREE}\n`
    },
    readKey: () => state.key,
    writeKey: (key) => {
      state.writes.push(key)
      state.key = key
    },
    removeKey: () => {
      state.removes += 1
      state.key = undefined
    },
    build: () => {
      state.builds += 1
      return options.buildOk ?? true
    },
    log: (line) => state.logs.push(line),
  }
  return { io, state }
}

describe('styleGuideKey', () => {
  it('asks git for the status of the whole worktree and for the tree of HEAD', () => {
    const { io, state } = fake()
    expect(styleGuideKey(io)).toBe(TREE)
    expect(state.gitCalls).toEqual([
      ['status', '--porcelain'],
      ['rev-parse', 'HEAD^{tree}'],
    ])
  })
})

describe('prepareStyleGuide', () => {
  it('builds a clean tree with no key file and writes the key', () => {
    const { io, state } = fake()
    expect(prepareStyleGuide(io)).toBe('built')
    expect(state.builds).toBe(1)
    expect(state.writes).toEqual([TREE])
  })

  it('a second call with the same key makes no build', () => {
    const { io, state } = fake()
    prepareStyleGuide(io)
    expect(prepareStyleGuide(io)).toBe('reused')
    expect(state.builds).toBe(1)
    expect(state.logs).toEqual([`browser-server: reused the style-guide build ${TREE.slice(0, 12)}`])
  })

  it('builds again with a different key', () => {
    const { io, state } = fake({ key: 'f'.repeat(40) })
    expect(prepareStyleGuide(io)).toBe('built')
    expect(state.builds).toBe(1)
    expect(state.writes).toEqual([TREE])
  })

  it('a dirty worktree always builds and writes no key', () => {
    const { io, state } = fake({ status: ' M src/a.ts\n', key: TREE })
    expect(prepareStyleGuide(io)).toBe('built')
    expect(prepareStyleGuide(io)).toBe('built')
    expect(state.builds).toBe(2)
    expect(state.writes).toEqual([])
    expect(state.key).toBeUndefined()
  })

  it('a failed git status gives no key', () => {
    const { io, state } = fake({ status: undefined })
    expect(prepareStyleGuide(io)).toBe('built')
    expect(state.writes).toEqual([])
  })

  it('a failed rev-parse gives no key', () => {
    const { io, state } = fake({ tree: undefined })
    expect(prepareStyleGuide(io)).toBe('built')
    expect(state.writes).toEqual([])
  })

  it('a failed build gives failed, writes no key, and leaves no old key', () => {
    const { io, state } = fake({ key: 'f'.repeat(40), buildOk: false })
    expect(prepareStyleGuide(io)).toBe('failed')
    expect(state.writes).toEqual([])
    expect(state.key).toBeUndefined()
  })
})
