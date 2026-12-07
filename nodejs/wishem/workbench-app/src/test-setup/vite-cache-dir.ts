import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'

// The global setup removes the folder at the end of the run.
process.env.WISHEM_VITE_CACHE_DIR = mkdtempSync(join(process.env.WISHEM_VITE_CACHE_ROOT as string, 'cache-'))
