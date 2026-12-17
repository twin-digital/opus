# Twin Digital: OPUS

Repository of all public works developed by Twin Digital.

## Package Summary

<!-- BEGIN repo-kit: PACKAGES -->

- [@twin-digital/context-server](./nodejs/apps/context-server): Web service providing contextual information for LLM queries.
- [@twin-digital/discord-bot](./nodejs/apps/discord-bot): Discord Bot providing server presence and message utilities for Twin Digital applications.
- [@twin-digital/lock-link](./nodejs/apps/lock-link): Syncs Lynx smart-lock access codes into Lodgify reservations on a schedule.
- [@twin-digital/bookify](./nodejs/bookify/bookify): Core logic and models for the Bookify platform
- [@twin-digital/bookify-cli](./nodejs/bookify/bookify-cli): CLI toolkit for interacting with the Bookify publishing engine.
- [@twin-digital/bookify-render-api](./nodejs/bookify/bookify-render-api): Serverless API for Bookify rendering platform
- [@twin-digital/lambda-test-lib](./nodejs/core-aws/lambda-test-lib): Test helpers for AWS Lambda functions, including mock contexts and EMF metrics capture
- [@twin-digital/observability-lib](./nodejs/core-aws/observability-lib): AWS Lambda observability utilities with Powertools integration (logging, tracing, metrics)
- [@twin-digital/cli-lib](./nodejs/core/cli-lib): Utilities for building CLI applications with oclif.
- [@twin-digital/logger-lib](./nodejs/core/logger-lib): Generic logging interface and implementations for TypeScript applications
- [@twin-digital/credential-shelf](./nodejs/devcontainer/credential-shelf): Credential vendor sidecar — vends scoped, short-lived AWS and GitHub App credentials onto a read-only /creds shelf.
- [@twin-digital/credential-shelf-trigger](./nodejs/devcontainer/credential-shelf-trigger): Network-facing trigger for the credential-shelf remote refresh — an authenticated, rate-limited, LAN-local endpoint that drives the sidecar's device-code refresh primitive over a Unix socket. Holds no AWS identity.
- [@twin-digital/workspace](./nodejs/devcontainer/workspace): Dev container image — security hardening (no sudo, VS Code channel scrub, credential shims) plus common tooling.
- [@twin-digital/eslint-config](./nodejs/devtools/eslint-config): Twin Digital's preferred eslint rules.
- [@twin-digital/json-patch-x](./nodejs/devtools/json-patch-x): JSON patch library that provides custom extensions for operations not found in RFC 6902.
- [@twin-digital/repo-kit](./nodejs/devtools/repo-kit): CLI that keeps per-package config across the monorepo in sync with a single declarative source of truth.
- [@twin-digital/serverless-dev-tools](./nodejs/devtools/serverless-dev-tools): CLI tools for local Serverless Framework development
- [@twin-digital/tsconfig](./nodejs/devtools/tsconfig): Opinionated `tsconfig` files implementing modern defaults and familiar project layouts.
- [@twin-digital/tsdown-config](./nodejs/devtools/tsdown-config): Shared tsdown bundle config for the monorepo: a base config plus per-package tsdown.config.d/ overrides.
- [@twin-digital/vite-config](./nodejs/devtools/vite-config): Shared vite config for the monorepo: a base config plus per-package vite.config.d/ overrides.
- [@twin-digital/vitest-config](./nodejs/devtools/vitest-config): Twin Digital's preferred vitest configuration.
- [@twin-digital/codex](./nodejs/dolmenwood/codex): Implementation of the 'Codex' bot.
- [@twin-digital/dolmenwood](./nodejs/dolmenwood/dolmenwood): Core game models and logic for Dolmenwood applications
- [@twin-digital/dolmenwood-bot](./nodejs/dolmenwood/dolmenwood-bot): Discord bot able to assist with questions during Dolmenwood games.
- [@twin-digital/refbash](./nodejs/dolmenwood/refbash): CLI console for managing Dolmenwood sessions
- [@thrashplay/farwatch](./nodejs/farwatch/app): Farwatch end-to-end CLI: simulate an adventure and chronicle the outcome.
- [@thrashplay/fw-chronicler](./nodejs/farwatch/chronicler): Turns pinned simulation outcomes into narrative via an LLM backend.
- [@thrashplay/fw-core](./nodejs/farwatch/core): Deterministic RNG and shared primitives for Farwatch.
- [@thrashplay/fw-simulation](./nodejs/farwatch/simulation): Adventure resolution and simulation loop for Farwatch.
- [@thrashplay/fw-worldgen](./nodejs/farwatch/worldgen): Procedural compact and world generation for Farwatch.
- [@twin-digital/football-compute](./nodejs/football/compute): Draft-day compute layer for the fantasy football app: consensus projections, league-exact rescoring, VOR with FLEX-aware replacement, tier breaks, make-it-back odds, and the draft board query.
- [@twin-digital/football-data](./nodejs/football/data): Draft-day data layer for the fantasy football app: canonical models, player id mapping, SQLite store, and multi-source ingest (Sleeper, ESPN, FantasyPros, nflverse crosswalk).
- [@twin-digital/football-web](./nodejs/football/web): Draft-day web UI for the fantasy football app: live board server with ESPN draft polling, manual-pick fallback, and on-demand ingest refresh.
- [@twin-digital/bedrock](./nodejs/genai/bedrock): Utilities for integrating with AWS Bedrock.
- [@twin-digital/genai-core](./nodejs/genai/genai-core): Core types and utilities for building GenAI applications and services.
- [@grinbox/server](./nodejs/grinbox/server): The grinbox daemon: HTTP surface, poll schedule, triage execution, and the SQLite state store.
- [@grinbox/shared](./nodejs/grinbox/shared): The contracts grinbox's daemon and browser application both speak
- [@grinbox/web](./nodejs/grinbox/web): The grinbox browser application: a client of the daemon's API with no privileged path.
- [@twin-digital/mc-dev-kit](./nodejs/minecraft/mc-dev-kit): Discovers the Minecraft Bedrock packs in a workspace and reports each one validated and completed.
- [@twin-digital/mc-dev-server](./nodejs/minecraft/mc-dev-server): Runs a Minecraft Bedrock dev server under Docker and keeps a workspace's built packs deployed to it.
- [@twin-digital/mc-pack-runtime](./nodejs/minecraft/mc-pack-runtime): Engine-side runtime for packs built with @twin-digital/mc-dev-kit: the pack-identifier helper, checked entity calls, and the namespace-claim report.
- [@twin-digital/rpg-core](./nodejs/minecraft/rpg-core): Actor presets for Minecraft Bedrock adventures: spawn a named, durable NPC by preset name.
- [@twin-digital/rpg-core-example](./nodejs/minecraft/rpg-core-example): Worked example adventure for rpg-core: spawns every actor the product offers, carrying only its own story, triggers, and logic.
- [@twin-digital/minecraft-test-lib](./nodejs/minecraft/test-lib): In-memory fakes of the @minecraft/server object model, for testing Minecraft Bedrock behavior packs.
- [@twin-digital/village-guard](./nodejs/minecraft/village-guard): Minecraft Bedrock behavior pack that keeps every villager, wandering trader and iron golem alive.
- [@thrashplay/launchpad-sim](./nodejs/music/launchpad-sim): Browser-based Launchpad Mini Mk3 simulator: runs the music programs against Web MIDI and soundfont playback instead of hardware.
- [@thrashplay/music](./nodejs/music/music): MIDI music games for the Novation Launchpad Mini Mk3: device drivers, a small program engine, and musical exercises.
- [@twin-digital/design-process](./nodejs/plan/design-process): Validator, projection, backlog, and fold tools for the twin-digital incremental design process.
- [@thrashplay/wishem-agent](./nodejs/wishem/agent): The tool server of the Wishem agent: an MCP endpoint on the loopback address through which the agent reads and changes the project, and the guide that the agent reads.
- [@thrashplay/wishem-art-judge](./nodejs/wishem/art-judge): Scores a set of PNG art files against a design brief for the asset designer trial.
- [@thrashplay/wishem-bench](./nodejs/wishem/bench): The model of the full size of Wishem and the measurements that use it.
- [@thrashplay/wishem-browser-server](./nodejs/wishem/browser-server): The browser server and the page server that the Wishem packages with a browser test share.
- [@thrashplay/wishem-change-check](./nodejs/wishem/change-check): Checks that a change of PNG art landed and that no other pixel changed.
- [@thrashplay/wishem-clock](./nodejs/wishem/clock): The time subsystem and the clock of a Wishem construct. Runs with no Node.js API.
- [@thrashplay/wishem-command](./nodejs/wishem/command): The wishem command of Wishem. Runs a construct for a model folder, and runs the product constructs of a mounted product.
- [@thrashplay/wishem-construct-manager](./nodejs/wishem/construct-manager): The construct manager of the Wishem workbench: the construct list, which holds each product construct that must run, and the changes of a product model. The root entry runs with no Node.js API.
- [@thrashplay/wishem-core](./nodejs/wishem/core): The model, the validation, and the store of Wishem. Runs with no Node.js API.
- [@thrashplay/wishem-designer-driver](./nodejs/wishem/designer-driver): The command wishem-driver: an agent opens the workbench of a Wishem project in a browser, sends wishes, and reads the page.
- [@thrashplay/wishem-docs-check](./nodejs/wishem/docs-check): Tests that the architecture document of Wishem agrees with the packages, and that the guide of a project agrees with the guide topics of the agent.
- [@thrashplay/wishem-fake-image-service](./nodejs/wishem/fake-image-service): A local HTTP service that stands in for PixelLab in Wishem tests and test guides. Needs a key, gives one known PNG, and logs each request.
- [@thrashplay/wishem-host-nodejs](./nodejs/wishem/host-nodejs): Runs a Wishem construct in a Node.js process. Reads and writes a model folder and serves the link of the hub over local WebSocket.
- [@thrashplay/wishem-hub](./nodejs/wishem/hub): The hub of a Wishem construct. Joins the joined state, orders the inputs, and keeps the record. Runs with no Node.js API.
- [@thrashplay/wishem-image-pipeline](./nodejs/wishem/image-pipeline): The image pipeline of Wishem: the model, the stage types, and the mark of a stage. The root entry runs with no Node.js API.
- [@thrashplay/wishem-image-trial](./nodejs/wishem/image-trial): The run folder, the gateway, and the model command of an image asset trial of Wishem.
- [@thrashplay/wishem-lint-rules](./nodejs/wishem/lint-rules): The ESLint rules of Wishem for the faults that the reviews find again and again: a doc comment on one line, an inline comment of more than one line, a fixed wait in a test, and time limits that do not fit the test timeout.
- [@thrashplay/wishem-pixi-page](./nodejs/wishem/pixi-page): The PixiJS page of Wishem: a page that draws the sample construct through the link, and its page server.
- [@thrashplay/wishem-product-build](./nodejs/wishem/product-build): The product build of Wishem: the product process that an end user runs with node run.mjs.
- [@thrashplay/wishem-renderer-godot](./nodejs/wishem/renderer-godot): The Godot renderer of Wishem: a Godot project that draws a construct through the link, and the runner that runs it in Docker.
- [@thrashplay/wishem-renderer-pixi](./nodejs/wishem/renderer-pixi): The PixiJS renderer of Wishem. Draws PixiJS views from the joined state that a port gives. Runs with no Node.js API.
- [@thrashplay/wishem-renderer-react](./nodejs/wishem/renderer-react): The React renderer of Wishem. Draws React views from a port of the hub, and writes the prop types of the views.
- [@thrashplay/wishem-sample-product](./nodejs/wishem/sample-product): The sample product of Wishem: a model with a color and a count, and the scripts that make the clock advance the count and change the color. Runs with no Node.js API.
- [@thrashplay/wishem-scripts](./nodejs/wishem/scripts): The contract of a Wishem script: the types, the check, the lookups, and random. The root entry runs with no Node.js API.
- [@thrashplay/wishem-three-renderers](./nodejs/wishem/three-renderers): The sample construct of Wishem and its command, which the React, PixiJS, and Godot renderers draw.
- [@thrashplay/wishem-trial-game](./nodejs/wishem/trial-game): The fixture game of the asset designer trial of Wishem: a Wishem project of a fixed shooter with placeholder art, the manifest of its art slots, and the script that makes a fresh copy for a trial run.
- [@thrashplay/wishem-ui](./nodejs/wishem/ui): The general components of the Wishem catalog, with the design tokens and the CSS of the workbench.
- [@thrashplay/wishem-update](./nodejs/wishem/update): The update subsystem of a Wishem construct: runs the handlers of the scripts. Runs with no Node.js API.
- [@thrashplay/wishem-windows-export](./nodejs/wishem/windows-export): The export of a Wishem game as a Windows application: a zip of the Electron release and a product build.
- [@thrashplay/wishem-workbench](./nodejs/wishem/workbench): The base workbench of Wishem. Holds the first model and a command to start it.
- [@thrashplay/wishem-workbench-app](./nodejs/wishem/workbench-app): The Wishem workbench application: the page and the style guide.
- [@thrashplay/wishem](./nodejs/wishem/workbench-archive): The workbench archive of Wishem: the archive writer and the wishem launcher of an installed workbench.
- [@twin-digital/renovate-tools](./tooling/renovate-tools): Reconciles Renovate dependency updates with changesets by generating one managed changeset per PR.
- [@twin-digital/opus-scripts](./tooling/scripts): Scripts used to perform package-level operations in the Opus repository.

<!-- END repo-kit: PACKAGES -->

## Monorepo Architecture

### Source-First Development with the `source` Condition

This monorepo uses a modern development pattern where packages can be built directly from TypeScript source files rather than requiring pre-built artifacts. This is accomplished using Node.js conditional exports with a custom `source` condition.

#### How It Works

Packages in this monorepo configure their `package.json` exports to provide multiple resolution paths:

```json
{
  "exports": {
    ".": {
      "source": "./src/index.ts"
      // ... other exports as normal
    }
  }
}
```

- **`source`**: Custom condition that points to TypeScript source files

Consumer packages opt into source resolution by configuring TypeScript:

```json
// tsconfig.json
{
  "compilerOptions": {
    "customConditions": ["source"]
  }
}
```

And build tools (like `tsdown`) are configured to use the same condition:

```typescript
// tsdown.config.ts
export default defineConfig({
  inputOptions: {
    resolve: {
      conditionNames: ['source'],
    },
  },
  // ...
})
```

#### Why We Use This Pattern

**Development Benefits:**

- **No intermediate builds**: Don't need to build dependencies before building consumers
- **Always fresh code**: Impossible to have stale dist files causing bugs
- **Faster iteration**: Change source → rebuild consumer → see results immediately
- **Simpler workflow**: One build strategy for both dev and production

**Monorepo Benefits:**

- **Eliminates build orchestration**: No need to `pnpm build` packages in dependency order
- **Works with watch mode**: Changes to dependencies automatically trigger rebuilds
- **Cleaner dev scripts**: Just run watch on the package you're working on

**Production Safety:**

- Dev and production use the same source files (no "works in dev, breaks in prod")
- External npm users automatically fall back to dist files (when `src/` isn't published)
- Modern bundlers handle TypeScript efficiently, so performance impact is negligible
