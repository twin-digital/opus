// Usage: node pull-playwright-image.mjs
// Pulls the Playwright image of the `test:ui` tasks with Docker. Each CI job `ui-part` runs it before the tests.
// The image template comes from the browser server, and the version from the installed `@playwright/test`.
// Exit code: that of `docker pull`.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { isMain } from './main-guard.mjs'

/** Returns the template of the image name in the source of a browser server. It has the placeholder `${version}`. */
export const imageTemplate = (source) => {
  const template = /const image = `([^`]+)`/.exec(source)?.[1]
  if (template === undefined) throw new Error('the browser server has no image template')
  return template
}

/** Returns the image name for the repository at `root`. */
export const playwrightImage = (root) => {
  const require = createRequire(join(root, 'nodejs/wishem/workbench-app/package.json'))
  const { version } = JSON.parse(readFileSync(require.resolve('@playwright/test/package.json'), 'utf8'))
  const source = readFileSync(join(root, 'nodejs/wishem/browser-server/src/browser-server.ts'), 'utf8')
  return imageTemplate(source).replaceAll('${version}', version)
}

export const pull = (image, spawn = spawnSync) =>
  spawn('docker', ['pull', '--quiet', image], { stdio: 'inherit' }).status ?? 1

if (isMain(import.meta.url)) {
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' })
  process.exit(pull(playwrightImage(top.status === 0 ? top.stdout.trim() : process.cwd())))
}
