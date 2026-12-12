// Steps 2 to 7, 9, 10, and 11 of "The test guide" of the change 1448-import-audio-assets, on its own servers.
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import { writeAudioFiles } from '../src/test/audio-files.ts'
import { until, within } from './bytes-support.js'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { assetCount, dropFiles } from './import-support.js'
import { endServer } from './server-cleanup.js'
import { openTestLink } from './test-link.js'

const root = join(import.meta.dirname, '..')
const LAUNCHER = join(root, '..', 'workbench-archive', 'src', 'launcher', 'new-project.ts')

/**
 * The limits: the start of a server (expected under 10 s), its stop (expected under 2 s), the files of
 * `writeAudioFiles` (expected under 10 s), and each other wait (expected under 1 s).
 *
 * Test 1 has 2 starts (90 s), 2 stops with their kill (30 s), the audio files (60 s), and 44 other waits (440 s).
 * Its limit is 660 s: the sum and 20 percent. Test 2 has 1 start (45 s), 1 stop (15 s), the audio files (60 s), and
 * 30 other waits (300 s). Its limit is 500 s: the sum and 20 percent.
 */
const START_MS = 45_000
const STOP_MS = 15_000
const AUDIO_MS = 60_000
const WAIT = 10_000

const expect = baseExpect.configure({ timeout: WAIT })

const SOUND_TYPE_FILE = 'ct_3f09edcf-81a0-4b72-b545-db40349ef241.json'
const LIST_WAV = 'The product imports only image/png, image/jpeg, image/webp, and audio/wav files.'
const NO_SOUND =
  'The product has no component type for sounds. Make the wish "Add a sound type for OGG, MP3, and WAV files", and then import the file again.'

interface ProjectPaths {
  root: string
  workbenchModel: string
  workbenchViews: string
  productModel: string
  productViews: string
  productTests: string
}

interface Server {
  child: ChildProcess
  output: () => string
}

const startServer = async (args: string[], started: Server[]): Promise<Server> => {
  const { port } = new URL(e2eUrl('import-audio'))
  const child = spawn('node', ['scripts/start.ts', ...args, '--port', port, '--hub-port', '0', '--no-view-types'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
  let text = ''
  const server = { child, output: () => text }
  started.push(server)
  let timer: NodeJS.Timeout | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`No start of the server in ${String(START_MS)} ms:\n${text}`))
      }, START_MS)
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        if (/^wishem: workbench at \S+$/m.test(text)) {
          resolve()
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      child.once('close', () => {
        reject(new Error(`The server stopped:\n${text}`))
      })
    })
  } finally {
    clearTimeout(timer)
  }
  return server
}

const stopAll = async (started: Server[]) => {
  for (const server of started.splice(0)) {
    await endServer(server.child, server.output, STOP_MS)
  }
}

/**
 * A new project made by the code of the launcher of `wishem new`, with the arguments of `wishem workbench`.
 */
const newProjectIn = async (folder: string): Promise<{ args: string[]; model: string }> => {
  // The launcher is not a dependency of this package, so the path is a value that TypeScript does not follow.
  const { newProject } = (await import(LAUNCHER)) as { newProject: (folder: string) => Promise<ProjectPaths> }
  const project = await newProject(join(folder, 'project'))
  const args = [
    ...['--model', project.workbenchModel, '--views', project.workbenchViews, '--product', project.productModel],
    ...['--product-scripts', join(project.root, 'product', 'scripts')],
    ...['--product-views', project.productViews, '--product-tests', project.productTests],
    ...['--scripts', join(project.root, 'workbench', 'scripts')],
  ]
  return { args, model: project.productModel }
}

/**
 * A link with an input port. A link that opens after the limit is closed.
 */
const openGuideLink = async (): Promise<RemoteLink> => {
  const socket = new WebSocket(e2eLink('import-audio'))
  const opening = webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'guide', kind: 'input' }]))
  try {
    return await within('open of the workbench', opening, WAIT)
  } catch (error) {
    socket.close()
    void opening.then(
      (late) => {
        late.close()
      },
      () => undefined,
    )
    throw error
  }
}

const names = async (folder: string) => (await readdir(folder).catch(() => [] as string[])).sort()

const assets = (page: Page) => page.locator('section[aria-label="Assets"]')
const lines = (page: Page) => page.locator('[data-assets] [role="status"] li')
const options = (page: Page) => assets(page).getByRole('option')
const labels = (page: Page) => assets(page).locator('[data-asset-label]')

const audioFile = async (folder: string, name: string) => ({
  name,
  mimeType:
    name.endsWith('.ogg') ? 'audio/ogg'
    : name.endsWith('.mp3') ? 'audio/mpeg'
    : 'audio/wav',
  buffer: await readFile(join(folder, name)),
})

const dropAudio = async (page: Page, folder: string, name: string) => {
  const file = await audioFile(folder, name)
  await dropFiles(page, [{ name, type: file.mimeType, bytes: file.buffer }])
}

test('steps 2 to 7 and 11: audio files in a new project', async ({ page }) => {
  test.setTimeout(660_000)
  const folder = await mkdtemp(join(root, '.e2e-import-audio-'))
  const started: Server[] = []
  try {
    const audio = join(folder, 'audio')
    await within('the audio files', writeAudioFiles(audio), AUDIO_MS)
    const { args, model } = await newProjectIn(folder)
    expect(await names(join(model, 'definitions'))).toHaveLength(3)
    await startServer(args, started)
    await page.goto('/', { timeout: WAIT })
    await expect(page.getByRole('button', { name: 'Import files' })).toBeEnabled()

    // Step 4: two OGG files by the drop.
    await dropFiles(page, [
      { name: 'theme.ogg', type: 'audio/ogg', bytes: (await audioFile(audio, 'theme.ogg')).buffer },
      { name: 'battle.ogg', type: 'audio/ogg', bytes: (await audioFile(audio, 'battle.ogg')).buffer },
    ])
    await expect(lines(page)).toHaveText(['theme.oggImported', 'battle.oggImported'])
    await expect.poll(() => assetCount(page), { timeout: WAIT }).toBe(2)
    await expect(labels(page)).toHaveText(['theme', 'battle'])
    await expect(options(page).locator('text=no image')).toHaveCount(2)
    await expect(assets(page).locator('img')).toHaveCount(0)
    await expect.poll(() => names(join(model, 'assets')), { timeout: WAIT }).toEqual(['battle.ogg', 'theme.ogg'])

    // Step 5: an MP3 file and a WAV file by the button.
    const chooser = page.waitForEvent('filechooser', { timeout: WAIT })
    await page.getByRole('button', { name: 'Import files' }).click({ timeout: WAIT })
    await (
      await chooser
    ).setFiles([await audioFile(audio, 'step.mp3'), await audioFile(audio, 'coin.wav')], {
      timeout: WAIT,
    })
    await expect(lines(page)).toHaveText(['step.mp3Imported', 'coin.wavImported'])
    await expect.poll(() => assetCount(page), { timeout: WAIT }).toBe(4)
    await expect(labels(page)).toHaveText(['theme', 'battle', 'step', 'coin'])
    await expect
      .poll(() => names(join(model, 'assets')), { timeout: WAIT })
      .toEqual(['battle.ogg', 'coin.wav', 'step.mp3', 'theme.ogg'])

    // Step 6: the asset panel of `theme` shows a component `Sound` with its field `bytes`.
    await options(page).filter({ hasText: 'theme' }).click({ timeout: WAIT })
    const panel = page.locator('section[aria-label="theme"]')
    await expect(panel.locator('legend')).toContainText('Sound', { timeout: WAIT })
    await expect(panel.getByRole('textbox', { name: 'bytes', exact: true })).toHaveValue(/^sha256-[0-9a-f]{64}$/)

    // Step 7: a PNG with the name `x.ogg` is an image by its bytes.
    await dropAudio(page, audio, 'x.ogg')
    await expect(lines(page)).toHaveText(['x.oggImported'])
    await expect.poll(() => assetCount(page), { timeout: WAIT }).toBe(5)
    await expect(assets(page).locator('img')).toHaveCount(1)
    await expect(assets(page).locator('img')).toHaveJSProperty('complete', true)
    await expect.poll(() => names(join(model, 'assets')), { timeout: WAIT }).toContain('x.png')

    // Step 11: a new start of the workbench shows the four audio assets with their names.
    await stopAll(started)
    await startServer(args, started)
    await page.goto('/', { timeout: WAIT })
    await expect(page.getByRole('button', { name: 'Import files' })).toBeEnabled()
    await expect.poll(() => assetCount(page), { timeout: WAIT }).toBe(5)
    const shown = await labels(page).allTextContents()
    expect(shown).toEqual(expect.arrayContaining(['theme', 'battle', 'step', 'coin']))
  } finally {
    await stopAll(started)
    await rm(folder, { recursive: true, force: true })
  }
})

test('steps 9 and 10: a change of the definition file of Sound in the running workbench', async ({ page }) => {
  test.setTimeout(500_000)
  const folder = await mkdtemp(join(root, '.e2e-import-audio-'))
  const started: Server[] = []
  const links: RemoteLink[] = []
  let restore: (() => Promise<void>) | undefined
  try {
    const audio = join(folder, 'audio')
    await within('the audio files', writeAudioFiles(audio), AUDIO_MS)
    const { args, model } = await newProjectIn(folder)
    const file = join(model, 'definitions', SOUND_TYPE_FILE)
    const original = await readFile(file, 'utf8')
    expect(original).toContain('"audio/*"')
    await startServer(args, started)
    const link = await openGuideLink()
    links.push(link)
    const port = link.ports.guide
    const definitions = () => (port.read().product as Model | undefined)?.definitions ?? []
    const soundAccept = () => definitions().find((definition) => definition.label === 'Sound')?.fields[0]?.accept
    await until(port, 'the type Sound of the part product', () => soundAccept()?.join() === 'audio/*', WAIT)

    await page.goto('/', { timeout: WAIT })
    await expect(page.getByRole('button', { name: 'Import files' })).toBeEnabled()
    const before = await names(join(model, 'assets'))
    const blobs = await names(join(model, '.wishem', 'blobs'))

    // The edit is one step: a file outside the model folder, and a rename.
    const temporary = join(folder, 'definition.edit')
    const put = async (text: string) => {
      await writeFile(temporary, text)
      await rename(temporary, file)
    }
    restore = async () => {
      await put(original)
    }

    // Step 9: the type Sound accepts only `audio/wav`, and an OGG file gets the list.
    try {
      await put(original.replace('"audio/*"', '"audio/wav"'))
      await until(port, 'audio/wav in the part product', () => soundAccept()?.join() === 'audio/wav', WAIT)
      await dropAudio(page, audio, 'theme.ogg')
      await expect(lines(page)).toHaveText([`theme.ogg${LIST_WAV}`])
      expect(await names(join(model, 'assets'))).toEqual(before)
      expect(await names(join(model, '.wishem', 'blobs'))).toEqual(blobs)
    } finally {
      await put(original)
    }
    await until(port, 'audio/* in the part product', () => soundAccept()?.join() === 'audio/*', WAIT)

    // Step 10: with no file of Sound, a WAV file gets the text of no sound type.
    try {
      await rm(file)
      await until(
        port,
        'no type Sound in the part product',
        () => !definitions().some((definition) => definition.label === 'Sound'),
        WAIT,
      )
      await dropAudio(page, audio, 'coin.wav')
      await expect(lines(page)).toHaveText([`coin.wav${NO_SOUND}`])
      expect(await names(join(model, 'assets'))).toEqual(before)
      expect(await names(join(model, '.wishem', 'blobs'))).toEqual(blobs)
    } finally {
      await put(original)
    }
    await until(port, 'the type Sound is back', () => soundAccept()?.join() === 'audio/*', WAIT)
    await dropAudio(page, audio, 'coin.wav')
    await expect(lines(page)).toHaveText(['coin.wavImported'])
  } finally {
    // A failure before the end leaves the definition file as it was.
    await restore?.().catch(() => undefined)
    for (const link of links) {
      link.close()
    }
    await stopAll(started)
    await rm(folder, { recursive: true, force: true })
  }
})
