// Runs in the child process of `script-errors.test.ts`. The first argument names the case.
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { connect, createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

// Node.js strips types but does not map the `.js` paths of the sources to `.ts`.
registerHooks({
  resolve: (specifier, context, next) => {
    if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL !== undefined) {
      const target = new URL(specifier.replace(/\.js$/, '.ts'), context.parentURL)
      if (existsSync(fileURLToPath(target))) {
        return next(target.href, context)
      }
    }
    return next(specifier, context)
  },
})

const entry = './script-errors.ts'
const { handleScriptErrors, inScript, outOfScript } = (await import(entry)) as typeof import('./script-errors.js')

const [, , scenario, folder] = process.argv

/** An object whose traps throw. */
const hostile = () =>
  new Proxy(
    {},
    {
      getPrototypeOf: () => {
        throw new Error('trap')
      },
      get: () => {
        throw new Error('trap')
      },
    },
  )

let pending = 0
let seen = 0
let wantEnd = false

/** Ends after two turns of the event loop, so that an error of the next turn can still arrive. */
const exitSoon = () => {
  setImmediate(() => {
    setImmediate(() => {
      process.exit(0)
    })
  })
}

const tryEnd = () => {
  if (wantEnd && pending === 0) {
    wantEnd = false
    exitSoon()
  }
}

const throwLater = (text: string) => {
  pending++
  setTimeout(() => {
    try {
      throw new Error(text)
    } finally {
      pending--
      tryEnd()
    }
  }, 0)
}

/** Ends the process with exit code 0 when no error that a case started is left. */
const endSoon = () => {
  wantEnd = true
  tryEnd()
}

const script = (name: string) => ({ name })

const withLines = (onLine: (line: string) => void = () => undefined) => {
  handleScriptErrors((line) => {
    process.stdout.write(`LINE ${line}\n`)
    onLine(line)
    endSoon()
  })
}

const closedPort = () =>
  new Promise<number>((resolve) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number }
      server.close(() => {
        resolve(port)
      })
    })
  })

switch (scenario) {
  case 'own-rejection':
    withLines()
    void Promise.reject(new Error('own boom'))
    break
  case 'own-timer':
    withLines()
    throwLater('own boom')
    break
  case 'own-hostile':
    withLines()
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    void Promise.reject(hostile())
    break
  case 'own-after-scope':
    // The first error has a scope. The second error has none.
    withLines(() => {
      throwLater('own boom')
    })
    inScript(script('A'), () => {
      void Promise.reject(new Error('scope boom'))
    })
    break
  case 'scope-rejection':
    withLines()
    inScript(script('A'), () => {
      void Promise.reject(new Error('boom'))
    })
    break
  case 'scope-timer':
    withLines()
    inScript(script('A'), () => {
      throwLater('timer boom')
    })
    break
  case 'scope-socket': {
    const port = await closedPort()
    withLines()
    inScript(script('A'), () => {
      connect(port, '127.0.0.1')
    })
    break
  }
  case 'scope-two-errors':
    withLines()
    inScript(script('A'), () => {
      void Promise.reject(new Error('first'))
      throwLater('second')
    })
    break
  case 'scope-two-scopes':
    handleScriptErrors((line) => {
      process.stdout.write(`LINE ${line}\n`)
      if (++seen === 2) {
        exitSoon()
      }
    })
    inScript(script('A'), () => {
      void Promise.reject(new Error('first'))
    })
    inScript(script('B'), () => {
      void Promise.reject(new Error('second'))
    })
    break
  case 'scope-hostile':
    withLines()
    inScript(script('A'), () => {
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      void Promise.reject(hostile())
    })
    break
  case 'scope-trap-rejection':
    withLines()
    inScript(script('A'), () => {
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      void Promise.reject(
        new Proxy(
          {},
          {
            getPrototypeOf: () => {
              void Promise.reject(new Error('from the trap'))
              throw new Error('trap')
            },
          },
        ),
      )
    })
    break
  case 'scope-long':
    withLines()
    inScript(script('A'), () => {
      void Promise.reject(new Error('x'.repeat(100_000)))
    })
    break
  case 'log-in-scope':
    // The work that the line function starts must not have the scope.
    withLines(() => {
      throwLater('log boom')
    })
    inScript(script('A'), () => {
      void Promise.reject(new Error('scope boom'))
    })
    break
  case 'out-of-scope':
    withLines()
    inScript(script('A'), () => {
      outOfScript(() => {
        throwLater('given boom')
      })
    })
    break
  case 'load-folder': {
    // The top-level code of a script file starts an error. Its scope is the name of the script.
    const loader = './node.ts'
    const { loadScriptSet } = (await import(loader)) as typeof import('./node.js')
    withLines()
    await loadScriptSet(folder)
    break
  }
  default:
    throw new Error(`unknown case ${scenario}`)
}
