# Working on Stillpoint

Read [the README](README.md), [architecture](ARCHITECTURE.md), [contribution guide](CONTRIBUTING.md) and [security notes](SECURITY.md). Check the relevant source and tests before editing. Source and tests take precedence over historical playtest accounts. Old references to module notes in comments describe development history.

If an older checkout contains `AGENT-BRIEF.md`, `CLAUDE.md` or round notes, treat those as historical context. Follow this guide and the current tests.

## Local workflow

- Use Node 24 or newer. Run `npm ci` from the repository root. Work in source, never in generated HTML.
- Run focused checks as you edit. For example, use `node --test --test-concurrency=1 test/ventures.mjs test/chronicle.mjs` for the ledger and journal.
- Run `npm test` and `npm run build` before handover. After a build, `npm start` serves the game locally. Rebuild after edits.
- For UI, rendering or startup changes, install Chromium with `npx playwright install chromium`, then run `npm run smoke`. Alternatively set `STILLPOINT_BROWSER` to `chrome` for installed Chrome. Check the relevant interaction visually. Use a fresh offline village and isolate test saves.
- State what changed, what you checked and any gaps. Keep changes focused, follow nearby patterns and test regressions. Keep fixtures in tests. Preserve existing assertions and unrelated work.

## Game rules

1. Use the shared context and event bus for runtime systems. Import pure helpers when useful. Check init order and optional systems. Keep rendering separate from simulation.
2. During a time stop the village freezes. The player, controls and camera can continue. Menu holds stop both clocks. Keep game seconds, simulation delta and frame delta distinct.
3. Conserve money across the entire village and outside reserve. Move integer pence through the ledger. Check the payer, recipient and total, including refunds, share transfers, inheritance and closures. Never reset the reference total to hide a discrepancy.
4. Keep save compatibility. Check old slots, a second load, a fresh game and offline catch-up. Avoid recording restored events as new activity. Never give a resident knowledge they could not have acquired.
5. Use the brain service for model calls. Provide local behaviour when unavailable. Validate decisions against actual state. Observation and journal code must never prompt a model, mutate behaviour or consume simulation randomness.
6. Never modify personal saves, keys, usage files or local configuration as part of development. Keep tests offline and avoid paid requests. Never commit credentials, debug logs, local exports or generated builds.
7. Preserve offline play and asset licensing. Document the origin and permissions for additions in [provenance](docs/provenance.md). Keep dependency notices with builds. Discuss new dependencies and broad refactors with maintainers before introducing them.
8. Give residents choices and practical ways to act. Let events follow from their circumstances. Preserve the emotional history of relationships, belongings and family life as generations change.
9. Check that scenery, boundaries, walking routes and interactions agree. If a door looks usable, make sure a resident can reach and use it. Match the village’s pixel art, lighting and sound.
10. Keep lower-end devices playable. Bound work per frame and memory growth. Measure performance before and after changes with the same seed, population and graphics settings.
