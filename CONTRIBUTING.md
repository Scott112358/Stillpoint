# Contributing to Stillpoint

A useful first issue describes one thing you can reproduce in a fresh offline
village. For example, if a bus keeps moving after you press Q, tell us the
seed, village size, day and time, location, browser, operating system and steps.
Say what you expected and what happened. Crop screenshots to the game.
Keep personal saves, journal exports, conversations and keys private. Use the
[security reporting route](SECURITY.md) for sensitive issues.

## Make a small change

1. Fork the repository, clone your fork and create a branch from its default
   branch, for example `git switch -c fix/bus-pause`.
2. Install Node.js 24 or newer with npm. From the folder containing
   `package.json`, run the commands below. Installation downloads dependencies.
3. Open [the offline game](http://127.0.0.1:5177/?brain=offline) in a fresh
   desktop browser profile with WebGL 2. Leave provider keys unset.
   Stop the server with Ctrl+C.
4. Read the relevant section of [Architecture](ARCHITECTURE.md). Add a
   regression test under `test/` with a descriptive `.mjs` filename. Use a
   fixed seed or synthetic inputs where possible. Make the change in `src/`
   and run `npm run build` again before checking it in a browser.

```sh
npm ci
npm run build
npm start
```

For a bug, show that the new test fails before the fix and passes afterwards.
For example, `node --test test/snapshot-integrity.mjs` runs the save integrity
checks alone. Keep game state out of the renderer. When changing a payment,
check the payer, recipient and total cash in the world. When changing saves,
check both a round trip and a synthetic older save.

## Before opening a pull request

Run the same checks as [CI](.github/workflows/checks.yml). Install the
Playwright browser once after setup and again if Playwright changes. On Linux
you may need `npx playwright install --with-deps chromium` for system libraries.

```sh
npm run build
npm test
node test/serversweep.cjs
npx playwright install chromium
npm run smoke
node build.mjs --out=dist-journal
node test/journal-browser.cjs
```

The Node suite runs the top-level `test/*.mjs` files one at a time. Allow
several minutes. The server check uses a temporary village. The smoke check
walks while time is stopped, then restarts the clock. The journal check uses
its own build and tests both downloads and layout. For changes to daily
accounts, also run `node test/chronicle-browser.cjs` after the main build.
No test here requires a provider account.

Stage only the files you mean to share. Review `git diff --cached` and
`git diff --cached --check` before committing. Push the branch to your fork
and open a pull request. Describe the player-visible result, the checks you
ran, anything left untested and any effect on existing saves.

Only submit work you have permission to contribute under the
[Apache License 2.0](LICENSE). For third-party material, check redistribution
rights first. Record the creator, source, terms, required attribution and
changes in [asset provenance](docs/provenance.md) and update
[third-party notices](THIRD_PARTY_NOTICES.md) where needed. Keep generated
builds, dependency folders and playtest output out of the pull request.
