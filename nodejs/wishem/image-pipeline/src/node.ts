/// <reference types="node" />
import { fileURLToPath } from 'node:url'

/**
 * The folder of the scripts of the stage types of Wishem: the value of `builtInScripts`.
 */
export const stagesFolder = fileURLToPath(new URL('../stages', import.meta.url))
