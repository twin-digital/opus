/**
 * Seconds between two checks of the idle watcher.
 */
const IDLE_STEP_SECONDS = 5

/**
 * The shell text that runs `command` and stops it when no client holds a connection to `port` for `limitSeconds`.
 * The shell ends when the command ends.
 */
export const idleWatcher = (command: string, port: number, limitSeconds: number, stepSeconds = IDLE_STEP_SECONDS) =>
  [
    `${command} & pid=$!`,
    'idle=0',
    'while kill -0 $pid 2>/dev/null; do',
    `  sleep ${String(stepSeconds)}`,
    `  if awk '$4=="01" && $2 ~ /:${port.toString(16).toUpperCase().padStart(4, '0')}$/ {found=1} END {exit !found}' /proc/net/tcp /proc/net/tcp6 2>/dev/null; then idle=0; else idle=$((idle+${String(stepSeconds)})); fi`,
    `  if [ $idle -ge ${String(limitSeconds)} ]; then kill $pid; break; fi`,
    'done',
  ].join('\n')
