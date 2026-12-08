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
const { handleScriptErrors, inLoadedScript, inScript, outOfScript } = (await import(
  entry
)) as typeof import('./script-errors.js')

const [, , scenario, folder] = process.argv
const [kind] = scenario.split(':')

/**
 * An object whose traps throw.
 */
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

/**
 * Ends after two turns of the event loop, so that an error of the next turn can still arrive.
 */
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

/**
 * Ends the process with exit code 0 when no error that a case started is left.
 */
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

/**
 * The reasons whose text is hostile. `message` is a value that is not a string, or a value that throws.
 */
const reasonOf = (key: string): unknown => {
  const withMessage = (message: unknown): Error => {
    const error = new Error('a')
    Object.defineProperty(error, 'message', { value: message })
    return error
  }
  const revocable = Proxy.revocable({}, {})
  revocable.revoke()
  switch (key) {
    case 'symbol-message':
      return withMessage(Symbol('m'))
    case 'object-message':
      return withMessage(Object.create(null))
    case 'throwing-to-string':
      return withMessage({
        toString: () => {
          throw new Error('to string')
        },
      })
    case 'getter-message': {
      const error = new Error('a')
      Object.defineProperty(error, 'message', {
        get: () => {
          throw new Error('getter')
        },
      })
      return error
    }
    case 'proxy':
      return hostile()
    case 'revoked-proxy':
      return revocable.proxy
    case 'hostile-name-stack': {
      const error = new Error('named')
      Object.defineProperty(error, 'name', {
        get: () => {
          throw new Error('name')
        },
      })
      Object.defineProperty(error, 'stack', {
        get: () => {
          throw new Error('stack')
        },
      })
      return error
    }
    case 'newline':
      return new Error('a\nwishem: forged\u001b[31m\r\t')
    case 'separators':
      return new Error('a\u0080b\u0085c\u009fd\u2028e\u2029f\u007fg\u0000h')
    case 'surrogate':
      return new Error(`${'x'.repeat(499)}\u{1F600}tail`)
    case 'lone-surrogate':
      return new Error('a\ud800b')
    case 'exact-limit':
      return new Error('y'.repeat(500))
    case 'over-limit':
      return new Error('y'.repeat(501))
    default:
      throw new Error(`unknown reason ${key}`)
  }
}

/**
 * The channel that carries the reason out of a script.
 */
const channels: Record<string, (reason: unknown) => void> = {
  rejection: (reason) => {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    void Promise.reject(reason)
  },
  timer: (reason) => {
    pending++
    setTimeout(() => {
      try {
        throw reason
      } finally {
        pending--
        tryEnd()
      }
    }, 0)
  },
}

/**
 * Writes a script file and its sidecar into `folder`.
 */
const writeScript = async (name: string, code: string): Promise<void> => {
  const { writeFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  writeFileSync(
    join(folder, `${name}.script.json`),
    JSON.stringify({ componentType: 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512', props: {} }),
  )
  writeFileSync(join(folder, `${name}.ts`), code)
}

/**
 * Loads the folder of the case with the loader of the process.
 */
const loadScriptSet = async (path: string) => (await import('./node.js')).loadScriptSet(path)

const countLines = (count: number) => {
  let received = 0
  handleScriptErrors((line) => {
    process.stdout.write(`LINE ${line}\n`)
    if (++received === count) {
      exitSoon()
    }
  })
}

switch (kind) {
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
  case 'own-hostile-inspect':
    withLines()
    void Promise.reject(
      Object.assign(new Error('own boom'), {
        [Symbol.for('nodejs.util.inspect.custom')]: () => {
          throw new Error('inspect trap')
        },
      }),
    )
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
  case 'reason': {
    // `reason:<channel>:<key>`: the scenario is split at the first colon only.
    const [channel = '', key = ''] = scenario.split(':').slice(1)
    withLines()
    inScript(script('A'), () => {
      channels[channel](reasonOf(key))
    })
    break
  }
  case 'wasm-compile': {
    const { compile } = (globalThis as unknown as { WebAssembly: { compile: (bytes: Uint8Array) => Promise<unknown> } })
      .WebAssembly
    withLines()
    inScript(script('A'), () => {
      void compile(new Uint8Array([1, 2, 3]))
    })
    break
  }
  case 'online-throws':
    handleScriptErrors(() => {
      throw new Error('line boom')
    })
    inScript(script('A'), () => {
      void Promise.reject(new Error('scope boom'))
    })
    break
  case 'text-starts-error':
    // The text of the reason makes a second error inside the handler, in the same scope.
    withLines()
    inScript(script('A'), () => {
      const error = new Error('a')
      Object.defineProperty(error, 'message', {
        get: () => {
          process.emit('uncaughtException', new Error('second'), 'uncaughtException')
          return 'first'
        },
      })
      channels.rejection(error)
    })
    break
  case 'load-getter':
    await writeScript(
      'Top',
      "export default { get 'time/advance'() { void Promise.reject(new Error('getter boom')); return () => undefined } }\n",
    )
    withLines()
    await loadScriptSet(folder)
    break
  case 'load-import-text':
    await writeScript(
      'Bad',
      "throw { toString() { void Promise.reject(new Error('text boom')); return 'bad text' } }\nexport default {}\n",
    )
    withLines()
    try {
      await loadScriptSet(folder)
    } catch {
      // The load fails with a `ScriptError`.
    }
    break
  case 'load-hostile': {
    // `load-hostile:<case>`: a hostile value of the script. The process reads it in the scope of the script.
    const leak = "{ toString() { void Promise.reject(new Error('leak')); return 'txt' } }"
    const message = `(() => { const e = new Error('a'); Object.defineProperty(e, 'message', { value: ${leak} }); return e })()`
    const proxy = `new Proxy({}, { getPrototypeOf() { throw ${leak} } })`
    const cases: Record<string, string> = {
      message: `throw ${message}\nexport default {}\n`,
      proxy: `throw ${proxy}\nexport default {}\n`,
      'getter-message': `export default { get 'time/advance'() { throw ${message} } }\n`,
      'getter-proxy': `export default { get 'time/advance'() { throw ${proxy} } }\n`,
    }
    await writeScript('Bad', cases[scenario.split(':')[1] ?? ''] ?? '')
    withLines()
    try {
      await loadScriptSet(folder)
      process.stdout.write('ERR loaded\n')
    } catch (error) {
      const { ScriptError } = await import('./types.js')
      process.stdout.write(`ERR ${error instanceof ScriptError ? error.message : 'not a ScriptError'}\n`)
    }
    endSoon()
    break
  }
  case 'load-three': {
    // The top-level code, a getter of the check, and a handler of one load: one line.
    await writeScript(
      'Top',
      "void Promise.reject(new Error('top boom'))\nexport default { get 'time/advance'() { void Promise.reject(new Error('getter boom')); return () => undefined } }\n",
    )
    withLines()
    const set = await loadScriptSet(folder)
    pending++
    const [loaded] = set.scripts
    inLoadedScript(loaded, () => {
      setTimeout(() => {
        try {
          throw new Error('handler boom')
        } finally {
          pending--
          tryEnd()
        }
      }, 0)
    })
    break
  }
  case 'load-helper': {
    // Two scripts import one helper file whose top-level code starts a timer that throws.
    const { writeFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const types = ['ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512', 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0513']
    for (const [index, name] of ['Color', 'Count'].entries()) {
      writeFileSync(join(folder, `${name}.script.json`), JSON.stringify({ componentType: types[index], props: {} }))
      writeFileSync(join(folder, `${name}.ts`), "import './helper.ts'\nexport default {}\n")
    }
    writeFileSync(
      join(folder, 'helper.ts'),
      "setTimeout(() => { throw new Error('helper boom') }, 0)\nexport const x = 1\n",
    )
    withLines()
    await loadScriptSet(folder)
    break
  }
  case 'load-once': {
    // The top-level code and a handler of the same load each make an error: one line.
    await writeScript('Top', "void Promise.reject(new Error('top boom'))\nexport default {}\n")
    withLines()
    const set = await loadScriptSet(folder)
    pending++
    const [loaded] = set.scripts
    inLoadedScript(loaded, () => {
      setTimeout(() => {
        try {
          throw new Error('handler boom')
        } finally {
          pending--
          tryEnd()
        }
      }, 0)
    })
    break
  }
  case 'load-twice': {
    // A reload is a new load: a new line.
    await writeScript('Top', "void Promise.reject(new Error('top boom'))\nexport default {}\n")
    countLines(2)
    await loadScriptSet(folder)
    await loadScriptSet(folder)
    break
  }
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
