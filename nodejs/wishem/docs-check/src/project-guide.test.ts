import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GUIDE_FOLDER } from '@thrashplay/wishem-agent/guide'
import { PROJECT_GUIDE_FILE } from '@thrashplay/wishem-agent/project-guide'
import { describe, expect, it } from 'vitest'
import { sharedParts } from './shared-parts.js'

const GUIDE = 'PROJECT-GUIDE.md'
const REQUIRED_PARTS = [
  'ids',
  'field-types',
  'model-files',
  'script-files',
  'view-files',
  'view-sidecar',
  'prop-map',
  'input-map',
]

interface MarkdownFile {
  readonly name: string
  readonly text: string
}

/**
 * The failures of the rule "A shared part has the same text in the guide and in a guide topic". One text for each.
 */
const sharedFailures = (
  guide: MarkdownFile,
  topics: readonly MarkdownFile[],
  required: readonly string[],
): string[] => {
  const failures: string[] = []
  let guideParts: ReturnType<typeof sharedParts>
  try {
    guideParts = sharedParts(guide.text, guide.name)
  } catch (error) {
    return [(error as Error).message]
  }
  const topicParts = new Map<string, { topic: string; text: string }[]>()
  for (const topic of topics) {
    try {
      for (const [name, part] of sharedParts(topic.text, topic.name)) {
        topicParts.set(name, [...(topicParts.get(name) ?? []), { topic: topic.name, text: part.text }])
      }
    } catch (error) {
      failures.push((error as Error).message)
    }
  }
  for (const name of required) {
    if (!guideParts.has(name)) {
      failures.push(`${guide.name} has no shared part ${name}`)
    }
  }
  for (const [name, part] of guideParts) {
    const holders = topicParts.get(name) ?? []
    if (holders.length !== 1) {
      failures.push(
        `the shared part ${name} of ${guide.name} is in ${holders.length} guide topics (${holders.map((holder) => holder.topic).join(', ')}), and it must be in exactly one`,
      )
      continue
    }
    const [holder] = holders
    const guideLines = part.text.trim().split('\n')
    const topicLines = holder.text.trim().split('\n')
    const length = Math.max(guideLines.length, topicLines.length)
    for (let index = 0; index < length; index += 1) {
      if (guideLines[index] !== topicLines[index]) {
        failures.push(
          `the shared part ${name} is not the same in ${guide.name} and ${holder.topic}: ` +
            `line ${index + 1} of the part is "${guideLines[index] ?? '(none)'}" in the guide and "${topicLines[index] ?? '(none)'}" in the topic`,
        )
        break
      }
    }
  }
  for (const [name, holders] of topicParts) {
    if (!guideParts.has(name)) {
      failures.push(
        `the shared part ${name} of ${holders.map((holder) => holder.topic).join(', ')} is not in ${guide.name}`,
      )
    }
  }
  return failures
}

const PATH_OF_COMPUTER =
  /(?<![\w.-])\/(?:home|Users|root|tmp|var)\/|(?<![\w.-])\/workspace|(?<![A-Za-z0-9])[A-Za-z]:[\\/]/

/**
 * The failures of the rule "The guide names no path of a computer". One text for each line.
 */
const pathFailures = (guide: MarkdownFile): string[] =>
  guide.text
    .split(/\r?\n/)
    .flatMap((content, index) =>
      PATH_OF_COMPUTER.test(content) ?
        [`${guide.name}:${index + 1}: the line names a path of a computer: ${content}`]
      : [],
    )

const part = (name: string, text: string) => `<!-- shared: ${name} -->\n${text}\n<!-- /shared -->\n`

describe('the rule of the shared parts', () => {
  const guide = { name: GUIDE, text: `# Guide\n\n${part('prop-map', 'A name matches the rule.\nTwo names can map.')}` }
  const topic = {
    name: 'sidecars.md',
    text: `# Topic\n\nText.\n\n${part('prop-map', 'A name matches the rule.\nTwo names can map.')}`,
  }

  it('passes for two equal texts', () => {
    expect(sharedFailures(guide, [topic], ['prop-map'])).toEqual([])
  })

  it('fails for a changed word, and names the part, the two files, and the first line that is different', () => {
    const changed = { name: 'sidecars.md', text: topic.text.replace('Two names', 'Three names') }
    const failures = sharedFailures(guide, [changed], ['prop-map'])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('prop-map')
    expect(failures[0]).toContain(GUIDE)
    expect(failures[0]).toContain('sidecars.md')
    expect(failures[0]).toContain('line 2 of the part')
    expect(failures[0]).toContain('Two names can map.')
    expect(failures[0]).toContain('Three names can map.')
  })

  it('fails for a part that only a topic has, and names the part and the topic', () => {
    const failures = sharedFailures({ name: GUIDE, text: '# Guide\n' }, [topic], [])
    expect(failures).toEqual([`the shared part prop-map of sidecars.md is not in ${GUIDE}`])
  })

  it('fails for a part that only the guide has, and names the part', () => {
    const failures = sharedFailures(guide, [{ name: 'sidecars.md', text: '# Topic\n' }], [])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('prop-map')
    expect(failures[0]).toContain('is in 0 guide topics')
  })

  it('fails for a part that two topics have', () => {
    const failures = sharedFailures(guide, [topic, { name: 'view-api.md', text: topic.text }], [])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('sidecars.md, view-api.md')
  })

  it('fails for a start marker with no end marker, and names the file', () => {
    const broken = { name: 'sidecars.md', text: '# Topic\n<!-- shared: prop-map -->\nText.\n' }
    expect(sharedFailures(guide, [broken], [])).toContain('sidecars.md:2: the shared part prop-map has no end marker')
  })

  it('fails for a required name that the guide does not have', () => {
    expect(sharedFailures({ name: GUIDE, text: '# Guide\n' }, [], ['ids'])).toEqual([`${GUIDE} has no shared part ids`])
  })
})

describe('the rule of the paths of a computer', () => {
  it('fails for a path of a computer, and gives the line', () => {
    const failures = pathFailures({ name: GUIDE, text: 'One.\nThe game is in /home/sam/my-game/product.\n' })
    expect(failures).toEqual([
      `${GUIDE}:2: the line names a path of a computer: The game is in /home/sam/my-game/product.`,
    ])
  })

  it.each(['/Users/sam/game', '/root/game', '/workspace', '/tmp/game', '/var/game', 'C:\\game', 'D:/game'])(
    'fails for %s',
    (path) => {
      expect(pathFailures({ name: GUIDE, text: `Open ${path} now.` })).toHaveLength(1)
    },
  )

  it.each(['product/model/state.json', 'See https://example.com/a for more.', 'a/var/b', 'the file /@wishem/guide'])(
    'passes for %s',
    (text) => {
      expect(pathFailures({ name: GUIDE, text })).toEqual([])
    },
  )
})

describe('the guide of a project', () => {
  const guide: MarkdownFile = { name: GUIDE, text: readFileSync(PROJECT_GUIDE_FILE, 'utf8') }
  const topics: MarkdownFile[] = readdirSync(GUIDE_FOLDER)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(GUIDE_FOLDER, name), 'utf8') }))

  it('has each shared part of D2 in the same text as in its topic', () => {
    expect(sharedFailures(guide, topics, REQUIRED_PARTS)).toEqual([])
  })

  it('names no path of a computer', () => {
    expect(pathFailures(guide)).toEqual([])
  })
})
