import { existsSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { CommandRunner } from '../src/land.js'
import { resolveSessionTarget } from '../src/session/target.js'

const view = JSON.stringify({
  url: 'https://github.com/o/r/pull/7',
  number: 7,
  headRefName: 'plan-branch',
  files: [{ path: 'products/a/increments/001/x.yaml' }, { path: 'products/b/increments/001/x.yaml' }],
})

/** A runner that answers the calls for a pull request on a branch that the tree is not on. */
const fakeRun =
  (worktrees: string[]): CommandRunner =>
  (command, args) => {
    if (command === 'gh') {
      return view
    }
    if (args.includes('rev-parse')) {
      return 'main\n'
    }
    if (args.includes('worktree') && args.includes('add')) {
      worktrees.push(args.at(-2) ?? '')
    }
    return ''
  }

const folderOf = (worktree: string): string => worktree.replace(/\/tree$/, '')

describe('resolveSessionTarget', () => {
  it('removes the temporary folder of the worktree on release', async () => {
    const worktrees: string[] = []
    const target = await resolveSessionTarget({
      root: '/repo',
      pr: 'https://github.com/o/r/pull/7',
      run: fakeRun(worktrees),
    })

    expect(worktrees).toHaveLength(1)
    expect(existsSync(folderOf(worktrees[0]))).toBe(true)
    if ('refused' in target) {
      throw new Error('the session target was refused')
    }

    target.release()

    expect(existsSync(folderOf(worktrees[0]))).toBe(false)
  })

  it('removes the temporary folder when the choice fails', async () => {
    const worktrees: string[] = []

    await expect(
      resolveSessionTarget({
        root: '/repo',
        pr: 'https://github.com/o/r/pull/7',
        run: fakeRun(worktrees),
        choose: () => Promise.reject(new Error('no choice')),
      }),
    ).rejects.toThrow('no choice')

    expect(worktrees).toHaveLength(1)
    expect(existsSync(folderOf(worktrees[0]))).toBe(false)
  })
})
