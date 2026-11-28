// Use with `node --import`. Registers the resolve hook of `ts-resolve-hook.ts`.
import { register } from 'node:module'

register('./ts-resolve-hook.ts', import.meta.url)
