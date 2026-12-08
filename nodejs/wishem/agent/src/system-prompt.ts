import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/**
 * The absolute path of the system prompt of the agent.
 */
export const SYSTEM_PROMPT_FILE: string = fileURLToPath(new URL('../prompt/system.md', import.meta.url))

/**
 * Reads the file at each call, so an edit of the file gives the new text.
 */
export const readSystemPrompt = (file: string = SYSTEM_PROMPT_FILE): Promise<string> => readFile(file, 'utf8')
