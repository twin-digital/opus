export interface StyleGuideBuildIo {
  /**
   * Runs git in the package folder (`git status` has no pathspec and covers the whole worktree). Returns the output, or `undefined` on a failure.
   */
  git(args: string[]): string | undefined
  /**
   * Reads `dist-style-guide/.wishem-build-key`, or `undefined` when it does not exist.
   */
  readKey(): string | undefined
  writeKey(key: string): void
  removeKey(): void
  /**
   * Runs the vite build. Returns true on exit code 0.
   */
  build(): boolean
  log(line: string): void
}

export type StyleGuideBuild = 'reused' | 'built' | 'failed'

const KEY_PREFIX_LENGTH = 12

/**
 * The tree of `HEAD` when the whole worktree is clean (untracked files included).
 * `undefined` when the worktree has changes or a git command fails.
 */
export const styleGuideKey = (io: Pick<StyleGuideBuildIo, 'git'>): string | undefined => {
  const status = io.git(['status', '--porcelain'])
  if (status?.trim() !== '') {
    return undefined
  }
  const tree = io.git(['rev-parse', 'HEAD^{tree}'])?.trim()
  return tree === '' ? undefined : tree
}

/**
 * Reuses the build of the same tree, or builds. The key file exists only after a build that passed on a clean tree.
 */
export const prepareStyleGuide = (io: StyleGuideBuildIo): StyleGuideBuild => {
  const key = styleGuideKey(io)
  if (key !== undefined && io.readKey()?.trim() === key) {
    io.log(`browser-server: reused the style-guide build ${key.slice(0, KEY_PREFIX_LENGTH)}`)
    return 'reused'
  }
  io.removeKey()
  if (!io.build()) {
    return 'failed'
  }
  if (key !== undefined) {
    io.writeKey(key)
  }
  return 'built'
}
