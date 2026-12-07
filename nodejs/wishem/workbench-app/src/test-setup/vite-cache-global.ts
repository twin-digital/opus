import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Vitest global setup. Makes the folder that holds the Vite cache folders of the test files, and
 * removes it at the end of the run, after each worker and child process stops.
 */
export default function setupViteCacheRoot(): () => void {
  const root = mkdtempSync(join(tmpdir(), 'wishem-test-vite-caches-'))
  process.env.WISHEM_VITE_CACHE_ROOT = root

  return () => {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}
