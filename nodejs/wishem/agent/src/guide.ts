import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOPIC_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/

export const GUIDE_FOLDER: string = fileURLToPath(new URL('../guide', import.meta.url))

export interface GuideTopic {
  readonly name: string
  readonly title: string
  readonly summary: string
}

export class GuideTopicError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GuideTopicError'
  }
}

const topicNames = async (folder: string): Promise<string[]> => {
  const entries = await readdir(folder, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.slice(0, -'.md'.length))
    .filter((name) => TOPIC_NAME.test(name))
    .sort()
}

const describeTopic = (name: string, text: string): GuideTopic => {
  const lines = text.split(/\r?\n/)
  const titleIndex = lines.findIndex((line) => line.startsWith('# '))
  const title = titleIndex < 0 ? name : (lines[titleIndex] ?? '').slice(2).trim()
  const summary: string[] = []
  for (const line of titleIndex < 0 ? [] : lines.slice(titleIndex + 1)) {
    if (line.trim() === '') {
      if (summary.length > 0) {
        break
      }
    } else {
      summary.push(line.trim())
    }
  }
  return { name, title, summary: summary.join(' ') }
}

/**
 * Reads the folder at each call.
 */
export const listGuideTopics = async (folder: string = GUIDE_FOLDER): Promise<GuideTopic[]> => {
  const names = await topicNames(folder)
  return Promise.all(names.map(async (name) => describeTopic(name, await readFile(join(folder, `${name}.md`), 'utf8'))))
}

/**
 * Rejects with `GuideTopicError` for a topic that does not exist.
 */
export const readGuideTopic = async (name: string, folder: string = GUIDE_FOLDER): Promise<string> => {
  const names = await topicNames(folder)
  if (!TOPIC_NAME.test(name) || !names.includes(name)) {
    throw new GuideTopicError(`No guide topic has the name "${name}". The topics are: ${names.join(', ')}.`)
  }
  return readFile(join(folder, `${name}.md`), 'utf8')
}
