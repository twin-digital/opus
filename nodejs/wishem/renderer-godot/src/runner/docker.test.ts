import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDockerCli, DOCKER_REQUIRED_MESSAGE, ensureImage, imageTag, type DockerCli } from './docker.js'

const child = vi.hoisted(() => ({ execFileSync: vi.fn(), spawn: vi.fn() }))

vi.mock('node:child_process', () => child)

let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'wishem-godot-docker-'))
  writeFileSync(join(dir, 'Dockerfile'), 'FROM scratch\n')
  writeFileSync(join(dir, 'relay.mjs'), 'console.log("relay")\n')
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('imageTag', () => {
  it('starts with the Godot version', () => {
    expect(imageTag(dir)).toMatch(/^wishem-godot:4\.7\.2-[0-9a-f]{12}$/)
  })

  it('gives the same tag for the same files', () => {
    expect(imageTag(dir)).toBe(imageTag(dir))
  })

  it('gives a different tag when one byte of a file changes', () => {
    const before = imageTag(dir)
    writeFileSync(join(dir, 'relay.mjs'), 'console.log("relaz")\n')
    expect(imageTag(dir)).not.toBe(before)
  })

  it('hashes the sorted relative names and the contents of the files with SHA-256', () => {
    mkdirSync(join(dir, 'm'))
    writeFileSync(join(dir, 'z.txt'), 'z')
    writeFileSync(join(dir, 'a.txt'), 'a')
    writeFileSync(join(dir, 'm', 'b.txt'), 'b')
    const hash = createHash('sha256')
    for (const [name, text] of [
      ['Dockerfile', 'FROM scratch\n'],
      ['a.txt', 'a'],
      ['m/b.txt', 'b'],
      ['relay.mjs', 'console.log("relay")\n'],
      ['z.txt', 'z'],
    ]) {
      hash.update(`${name}\0${text}\0`)
    }
    expect(imageTag(dir)).toBe(`wishem-godot:4.7.2-${hash.digest('hex').slice(0, 12)}`)
  })

  it('gives a different tag when a file is added in a subfolder', () => {
    const before = imageTag(dir)
    mkdirSync(join(dir, 'extra'))
    writeFileSync(join(dir, 'extra', 'a.txt'), 'a')
    expect(imageTag(dir)).not.toBe(before)
  })
})

const fakeDocker = (handler: (args: readonly string[]) => string | undefined) => {
  const calls: (readonly string[])[] = []
  const docker: DockerCli = {
    run: (args) => {
      calls.push(args)
      return handler(args)
    },
    spawn: () => {
      throw new Error('spawn is not expected')
    },
  }
  return { docker, calls }
}

describe('ensureImage', () => {
  it('does not build an image that exists', () => {
    const { docker, calls } = fakeDocker(() => '[]')
    const lines: string[] = []

    const tag = ensureImage(docker, dir, (line) => lines.push(line))

    expect(tag).toBe(imageTag(dir))
    expect(calls.some((args) => args[0] === 'build')).toBe(false)
    expect(lines).toEqual([`wishem-godot: image ${tag} is ready`])
  })

  it('builds a missing image with its tag', () => {
    const tag = imageTag(dir)
    const { docker, calls } = fakeDocker((args) => (args[0] === 'image' ? undefined : ''))
    const lines: string[] = []

    expect(ensureImage(docker, dir, (line) => lines.push(line))).toBe(tag)

    expect(calls).toContainEqual(['build', '--tag', tag, dir])
    expect(lines).toContain(`wishem-godot: building image ${tag}`)
  })

  it('throws when the build fails', () => {
    const { docker } = fakeDocker((args) => (args[0] === 'info' ? '' : undefined))
    expect(() => ensureImage(docker, dir, () => undefined)).toThrow('The build of the image failed.')
  })

  it('says in the error of a failed build that the build can stop at the limit of 15 minutes', () => {
    const { docker } = fakeDocker((args) => (args[0] === 'info' ? '' : undefined))
    expect(() => ensureImage(docker, dir, () => undefined)).toThrow('The build stops at the limit of 15 minutes.')
  })

  it('throws the message of the spec when docker info fails', () => {
    expect(DOCKER_REQUIRED_MESSAGE).toBe('wishem-godot: Docker is required. `docker info` failed.')
    const { docker, calls } = fakeDocker(() => undefined)

    expect(() => ensureImage(docker, dir, () => undefined)).toThrow(DOCKER_REQUIRED_MESSAGE)
    expect(calls).toEqual([['info']])
  })
})

describe('createDockerCli', () => {
  beforeEach(() => {
    child.execFileSync.mockReset()
    child.spawn.mockReset()
  })

  it('runs docker with the arguments and gives the output as text', () => {
    child.execFileSync.mockReturnValue('out')
    expect(createDockerCli().run(['ps', '-a'])).toBe('out')
    expect(child.execFileSync).toHaveBeenCalledWith(
      'docker',
      ['ps', '-a'],
      expect.objectContaining({ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }),
    )
  })

  it('limits each command to 30 s, and a build to 15 min', () => {
    createDockerCli().run(['cp', 'a', 'b'])
    createDockerCli().run(['build', '--tag', 't', 'dir'])
    expect(child.execFileSync.mock.calls[0][2]).toMatchObject({ timeout: 30_000 })
    expect(child.execFileSync.mock.calls[1][2]).toMatchObject({ timeout: 900_000 })
  })

  it('shows the error output of a build only', () => {
    createDockerCli().run(['cp', 'a', 'b'])
    createDockerCli().run(['build', 'dir'])
    expect(child.execFileSync.mock.calls[0][2]).toMatchObject({ stdio: ['ignore', 'pipe', 'ignore'] })
    expect(child.execFileSync.mock.calls[1][2]).toMatchObject({ stdio: ['ignore', 'pipe', 'inherit'] })
  })

  it('gives undefined when the command fails', () => {
    child.execFileSync.mockImplementation(() => {
      throw new Error('failed')
    })
    expect(createDockerCli().run(['info'])).toBeUndefined()
  })

  it('spawns docker with piped streams', () => {
    createDockerCli().spawn(['start', '--attach', 'c'])
    expect(child.spawn).toHaveBeenCalledWith('docker', ['start', '--attach', 'c'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })
  })
})
