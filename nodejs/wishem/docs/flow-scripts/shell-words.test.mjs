import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { base, split, strip } from './shell-words.mjs'

describe('split', () => {
  it('ends a command at ; && || & and a new line', () => {
    assert.deepEqual(split('a 1; b 2 && c || d & e\nf'), [['a', '1'], ['b', '2'], ['c'], ['d'], ['e'], ['f']])
  })
  it('ends a command at a pipe', () => {
    assert.deepEqual(split('a | b -x'), [['a'], ['b', '-x']])
  })
  it('splits a $(...) substitution into its own commands', () => {
    assert.deepEqual(split('x=$(pnpm test)'), [['pnpm', 'test'], ['x=$']])
  })
  it('splits a backquote substitution into its own commands', () => {
    assert.deepEqual(split('echo `pkill y`'), [
      ['pkill', 'y'],
      ['echo', '$'],
    ])
  })
  it('keeps a double-quoted or single-quoted text as one word', () => {
    assert.deepEqual(split('echo "a b; c" \'d e | f\''), [['echo', 'a b; c', 'd e | f']])
  })
  it('keeps a quoted ")" in a substitution as text', () => {
    assert.deepEqual(split('x=$(echo ")" ; pkill a)'), [['echo', ')'], ['pkill', 'a'], ['x=$']])
    assert.deepEqual(split("x=$(echo ')' ; pkill a)"), [['echo', ')'], ['pkill', 'a'], ['x=$']])
    assert.deepEqual(split('x=$(echo "(" ; pkill a)'), [['echo', '('], ['pkill', 'a'], ['x=$']])
    assert.deepEqual(split('x=$(echo \\) ; pkill a)'), [['echo', ')'], ['pkill', 'a'], ['x=$']])
    assert.deepEqual(split('x=$(echo "a\\")" ; pkill a)'), [['echo', 'a")'], ['pkill', 'a'], ['x=$']])
    assert.deepEqual(split('x=$(echo "$(echo ")")" ; pkill a)').at(-2), ['pkill', 'a'])
  })
  it('keeps an empty quoted word', () => {
    assert.deepEqual(split('echo ""'), [['echo', '']])
  })
  it('escapes the next character with a backslash', () => {
    assert.deepEqual(split(String.raw`echo a\;b c\ d`), [['echo', 'a;b', 'c d']])
  })
  it('takes the rest of the text as one word when a quote is not closed', () => {
    assert.deepEqual(split('echo "a b; c'), [['echo', 'a b; c']])
    assert.deepEqual(split("echo 'a b; c"), [['echo', 'a b; c']])
  })
  it('walks a substitution inside double quotes', () => {
    assert.deepEqual(split('echo "$(pkill x)"'), [
      ['pkill', 'x'],
      ['echo', '$'],
    ])
  })

  describe('heredoc', () => {
    for (const op of ['<<EOF', '<<-EOF', "<<'EOF'", '<<"EOF"', '<< EOF']) {
      it(`gives no command from the body of ${op}`, () => {
        const out = split(`cat ${op}\npkill x\ngh pr view 1\nEOF\nls`)
        assert.deepEqual(
          out.map((words) => words[0]),
          ['cat', 'ls'],
        )
      })
    }
    it('keeps the words of the operator in the command', () => {
      assert.deepEqual(split('cat > r.txt <<EOF\nx\nEOF'), [['cat', '>', 'r.txt', '<<EOF']])
    })
    it('accepts tabs before the end word of <<-', () => {
      assert.deepEqual(split('cat <<-EOF\n\tpkill x\n\tEOF\nls'), [['cat', '<<EOF'], ['ls']])
    })
    it('keeps a command after the end word', () => {
      assert.deepEqual(split('cat <<EOF\nx\nEOF\npkill y'), [
        ['cat', '<<EOF'],
        ['pkill', 'y'],
      ])
    })
    it('ends a body only at the exact end word', () => {
      assert.deepEqual(split('cat <<EOF\nEOF2\npkill x\nEOF\nls'), [['cat', '<<EOF'], ['ls']])
    })
    it('takes <<< as no heredoc', () => {
      assert.deepEqual(split('cat <<< x\npkill y'), [
        ['cat', '<<<', 'x'],
        ['pkill', 'y'],
      ])
    })
    it('skips a heredoc inside a substitution', () => {
      const out = split('git commit -m "$(cat <<\'EOF\'\nfix: x\n\ntsc reports no errors\nEOF\n)"')
      assert.deepEqual(out, [
        ['cat', '<<EOF'],
        ['git', 'commit', '-m', '$'],
      ])
    })
    it('keeps a ")" and a quote in a heredoc body inside a substitution as text', () => {
      assert.deepEqual(split('x=$(cat <<EOF\nfoo)\nEOF\n) ; pkill z'), [['cat', '<<EOF'], ['x=$'], ['pkill', 'z']])
      assert.deepEqual(split("git commit -m \"$(cat <<'EOF'\nfix (pnpm test) it's\nEOF\n)\""), [
        ['cat', '<<EOF'],
        ['git', 'commit', '-m', '$'],
      ])
    })
  })
})

describe('strip', () => {
  it('removes assignments', () => {
    assert.deepEqual(strip(['A=1', 'B=2', 'gh', 'api']), ['gh', 'api'])
  })
  for (const w of [
    'if',
    'then',
    'else',
    'elif',
    'do',
    'while',
    'until',
    '!',
    '{',
    'command',
    'exec',
    'env',
    'sudo',
    'nohup',
    'time',
    'timeout',
    'xargs',
    'setsid',
  ]) {
    it(`removes the wrapper ${w}`, () => {
      assert.deepEqual(strip([w, 'pkill', 'x']), ['pkill', 'x'])
    })
  }
  it('removes a number of seconds and options after a wrapper', () => {
    assert.deepEqual(strip(['timeout', '60', 'pnpm', 'test']), ['pnpm', 'test'])
    assert.deepEqual(strip(['timeout', '5m', 'pnpm', 'test']), ['pnpm', 'test'])
    assert.deepEqual(strip(['env', '-i', 'A=1', 'tsc']), ['tsc'])
  })
  it('removes the value of a value option', () => {
    assert.deepEqual(strip(['sudo', '-u', 'x', 'pkill', 'y']), ['pkill', 'y'])
    assert.deepEqual(strip(['timeout', '-s', 'KILL', '60', 'pnpm', 'test']), ['pnpm', 'test'])
    assert.deepEqual(strip(['env', '-u', 'A', '-C', 'd', 'tsc']), ['tsc'])
    assert.deepEqual(strip(['xargs', '-I', '{}', '-n', '1', 'killall']), ['killall'])
  })
  it('removes nested wrappers and a wrapper by path', () => {
    assert.deepEqual(strip(['sudo', 'nohup', '/usr/bin/time', 'pkill', 'x']), ['pkill', 'x'])
  })
  it('keeps the options of the program itself', () => {
    assert.deepEqual(strip(['pkill', '-f', 'x']), ['pkill', '-f', 'x'])
  })
  it('gives an empty list for an empty command', () => {
    assert.deepEqual(strip([]), [])
    assert.deepEqual(strip(['A=1']), [])
  })
})

describe('base', () => {
  it('gives the last part of a path', () => {
    assert.equal(base('/usr/bin/pkill'), 'pkill')
    assert.equal(base('./node_modules/.bin/vitest'), 'vitest')
    assert.equal(base('gh'), 'gh')
  })
})
