import { spawn } from 'node:child_process'

/**
 * Kills the process group `group` when this process ends, also after a SIGKILL. For tests that spawn detached processes.
 */
export const reapWhenParentDies = (group: number): void => {
  const script =
    'while kill -0 "$1" 2>/dev/null && kill -0 -- "-$2" 2>/dev/null; do sleep 1; done; kill -KILL -- "-$2" 2>/dev/null'
  spawn('bash', ['-c', script, 'bash', String(process.pid), String(group)], { detached: true, stdio: 'ignore' }).unref()
}
