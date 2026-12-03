import { readFileSync } from 'node:fs'

export const data = readFileSync(new URL('./data.txt', import.meta.url), 'utf8')
