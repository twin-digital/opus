// Spike #2299: does utilityProcess apply the permission model?
const fs = require('node:fs')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const attempt = (run) => {
  try {
    run()
    return 'allowed'
  } catch (error) {
    return error.code ?? error.message
  }
}
const outside = process.platform === 'win32' ? 'C:\\Windows\\win.ini' : '/etc/hostname'
console.log(
  'spike-utility ' +
    JSON.stringify({
      execArgv: process.execArgv,
      permission: typeof process.permission,
      read_outside: attempt(() => fs.readFileSync(outside)),
      write: attempt(() => fs.writeFileSync(`${os.tmpdir()}/spike-utility-write`, 'x')),
      child: attempt(() => {
        const result = spawnSync(process.execPath, ['-v'], { env: { ELECTRON_RUN_AS_NODE: '1' } })
        if (result.error) throw result.error
      }),
    }),
)
process.exit(0)
