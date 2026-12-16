# Test guide: Asset designer trial setup

The milestone [WSH] Asset designer trial setup adds the parts of a repeated trial: a designer makes an art set for a finished game, and a judge scores the set. The trial runs from a checkout of the repository.

## What you need

A new checkout of the repository, Node.js 26, and pnpm. Run each command from the root of the checkout:

```bash
pnpm install
pnpm exec turbo run build --filter "./nodejs/wishem/*"
```

The result: each task ends with no error.

## The trial game

1. Make a copy of the game. The command prints the folder of the copy.

   ```bash
   pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy /tmp/trial/copy
   ```

2. Run the play-tests of the copy. The last line is `wishem: 12 passed, 0 failed`.

   ```bash
   node nodejs/wishem/command/bin/wishem.js test --product /tmp/trial/copy/product/model --product-scripts /tmp/trial/copy/product/scripts --tests /tmp/trial/copy/product/tests
   ```

The [README of the trial game](../../trial-game/README.md) gives the rules of the game, the art slots, and the pin of a trial.

## The art judge

The commands below use the fake model, so they cost nothing. Without `WISHEM_ART_JUDGE_CLAUDE`, the judge uses the real model.

1. Measure the art of the copy. The output starts with `floors fail (palette: 13 slots) · H 69.39`, because the art is placeholder art.

   ```bash
   node nodejs/wishem/art-judge/bin/wishem-art-judge.js measure --set /tmp/trial/copy/product/model/assets --manifest /tmp/trial/copy/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --out /tmp/trial/measure
   ```

2. Judge the art two times. Each run shows `S 66.54`.

   ```bash
   export WISHEM_ART_JUDGE_CLAUDE=$PWD/nodejs/wishem/art-judge/fake/fake-claude.mjs
   node nodejs/wishem/art-judge/bin/wishem-art-judge.js judge --set /tmp/trial/copy/product/model/assets --manifest /tmp/trial/copy/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --samples 3 --no-pairwise --seed 1 --out /tmp/trial/j1
   node nodejs/wishem/art-judge/bin/wishem-art-judge.js judge --set /tmp/trial/copy/product/model/assets --manifest /tmp/trial/copy/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --samples 3 --no-pairwise --seed 2 --out /tmp/trial/j2
   ```

3. Measure the noise of the judge. The output starts with `rank stability 1.00 · H spread 0`.

   ```bash
   FAKE_CLAUDE_STATE=/tmp/trial/state.json node nodejs/wishem/art-judge/bin/wishem-art-judge.js health --repeats 2 --samples 3 --levels 0,2,4 --out /tmp/trial/health
   ```

4. Compare the two results. The output shows `no change` for `H total` and `S total`, and `not compared (no value)` for `Rating`.

   ```bash
   node nodejs/wishem/art-judge/bin/wishem-art-judge.js compare /tmp/trial/j1/result.json /tmp/trial/j2/result.json --health /tmp/trial/health/health.json
   ```

## The change check

The command `wishem-change-trial` gives change requests to a designer, one at a time, and checks each change. With no argument, it prints its three usage lines and ends with exit code 1:

```bash
node nodejs/wishem/change-check/bin/wishem-change-trial.js
```

The [README of the change check](../../change-check/README.md) gives the request file and the rules.

## The designer driver

The command `wishem-driver` lets an agent use the workbench in a browser. With no open session, `state` prints `state: no open session for <folder>`:

```bash
node nodejs/wishem/designer-driver/bin/wishem-driver.js state --project /tmp/trial/copy
```

This guide does not do the steps with an open session: `open` needs Docker, and `wish` uses the real model. The [README of the driver](../../designer-driver/README.md) gives an example session.

## The session record and its summary

The workbench records the actions of each session, and `wishem actions` prints a summary. The record shows who made each picture. This program writes a record with one action, then prints the summary. The summary has the line `undo           1`.

```bash
node -e "const {createSessionLog}=require('./nodejs/wishem/host-nodejs/dist/session-log.js');createSessionLog({folder:'/tmp/trial/copy/.wishem/sessions'}).append({kind:'undo',seq:12})"
node nodejs/wishem/workbench-archive/dist/launcher/cli.js actions /tmp/trial/copy
```

In an installed workbench, the command is `wishem actions <folder>`. See the [designer guide](../designer-guide.md).

## What the milestone did not build

- A run of the trial with a designer agent. The milestone builds only the parts of the trial.
- A check of this guide with the real model, with a browser, or with a pinned workbench (`trial-pin pin`).
