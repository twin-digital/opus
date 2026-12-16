# Test guide: Token use

The milestone [Token use](https://github.com/twin-digital/opus/milestone/32) gives scripts and lint rules that do repeated work of the agents. [The flow scripts](../flow/scripts.md) gives the full rules of each script. The milestone changes no feature of the product.

## What you need

Node.js 26, pnpm, and a clean checkout of `main`. Run each command from the root of the repository, in one shell.

```bash
pnpm install
pnpm exec turbo run build --filter './nodejs/wishem/*'
export WISHEM_RECEIPTS_DIR=$(mktemp -d)
S=nodejs/wishem/docs/flow-scripts
```

## One check command with a receipt

1. Run `node $S/check-change.mjs run`. Result: `CHECK not needed: no changed file needs a check`.
2. Run `node $S/check-change.mjs run --packages @thrashplay/wishem-clock`. Result: `CHECK passed: 4 parts`, and the path of the receipt.
3. Run `node $S/check-change.mjs verify "$WISHEM_RECEIPTS_DIR"/*.json --packages @thrashplay/wishem-clock`. Result: `RECEIPT valid: 4 parts, 1 packages, ...`, then a line that starts with `NARROWED`.

## Scripts for the events of the lead agent

4. Run `node $S/dispatch-check.mjs --role implementer --model opus --implementers 0 --total 0 --stability --issue-number 1072`. Result: `DISPATCH no: the role implementer uses the model sonnet, not opus. Give model "sonnet" on the Agent call.`.
5. Run `node $S/dispatch-check.mjs --role scout --model haiku --delegation --total 0`. Result: `DISPATCH yes`.

## The steps of a finisher

6. Run `node $S/finish-change.mjs no-such-change --no-push` on a branch that is not `main`. Result: `finish-change: no change no-such-change`, with the exit code 2.

## Batched reads

7. Run `node $S/read-many.mjs nodejs/wishem/sample-product/scripts/Count.ts:1-3`. Result: a header line, then 3 lines with their numbers.

## The lint rule for a fixed wait

8. Write a test with a fixed wait, run ESLint, and remove the file:

   ```bash
   cat > nodejs/wishem/clock/src/zz-demo.test.ts <<'EOF'
   import { it } from 'vitest'

   it('waits', async () => {
     await new Promise((resolve) => setTimeout(resolve, 50))
   })
   EOF
   pnpm --filter @thrashplay/wishem-clock exec eslint src/zz-demo.test.ts
   rm nodejs/wishem/clock/src/zz-demo.test.ts
   ```

   Result: ESLint reports `wishem/no-fixed-wait`.

## The other scripts

9. Run `node --test "$S/**/*.test.mjs"`. Result: each test passes. These tests cover the scout, the wait at a rate limit, the parts of a long `test:ui`, and the stop of a check run.

## What the milestone did not build

- A script that lists the mutations of a break-test. It saved no tokens and was removed ([#1132](https://github.com/twin-digital/opus/issues/1132)).
- Bedrock or a knowledge base ([#1077](https://github.com/twin-digital/opus/issues/1077)).
- A proof of a saving. The measures of `check-change.mjs` ([#1073](https://github.com/twin-digital/opus/issues/1073)) and of `finish-change.mjs` ([#1076](https://github.com/twin-digital/opus/issues/1076)) show no saving.
