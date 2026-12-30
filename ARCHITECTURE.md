# How Stillpoint fits together

The browser runs the village. The local Node server stores slots and can proxy optional model requests. Start with [setup](README.md#play-locally) and the [contributor workflow](CONTRIBUTING.md).

## From source to a frame

1. [build.mjs](build.mjs) bundles the paint worker, embeds the local MP3 clips, then bundles [main.js](src/main.js) into [the HTML template](src/index.template.html). The HTML goes in `dist/` alongside the licence and notices. Rebuild after editing. The optional `--real` switch only replaces listed entry point imports with stubs. Use a full build for integration checks.
2. The bootstrap prepares `ctx` with the clock, event bus, seeded randomness, layout, renderer and settings. Systems return their API from `init(ctx)`. See the ordered `mods` array in main.js before changing a dependency. A later API can be absent during initialisation.
3. [TimeSystem](src/core/time.js) advances before system updates. Simulation runs on `simDt` in real seconds or `worldDt` in game seconds. Both are zero when the player stops the world. Real frame `dt` still drives input, camera and presentation. A menu hold also freezes lived time. Balance every hold with a release by the same owner.
4. [Pixel](src/pixel/index.js) owns the rendered view, including buildings, characters and interiors. The [paint worker](src/pixel/paintworker.js) prepares art off the main thread. The [audio mixer](src/ui/audio/README.md) follows the listener and simulation. Neither should change outcomes.
5. [Events](src/core/events.js) are synchronous. A subscription returns a release function. Keep listeners cheap. Observe real outcomes after state changes and ignore simulation previews. A reported intention and a completed transfer are different events.

## Where to change behaviour

| Question | Start here |
| --- | --- |
| Where is the bus, and can a resident reach it? | [Layout](src/core/layout.js), [world](src/world/index.js), [traffic and weather effects](src/life/index.js), [villagers](src/npc/index.js) |
| What can the player do? | [Player](src/player/index.js), [story](src/story/index.js), [activities](src/activities/index.js), [panels](src/ui/panels.js) |
| Who remembers it? | [Minds](src/minds/index.js), [accounts](src/minds/knowledge.js), [gossip](src/minds/gossip.js), [phones](src/phones/index.js) |
| How does a plan become a business? | [Agency](src/town/agency.js), [shared projects](src/town/joint-projects.js), [ventures](src/econ/ventures.js) |
| How does a household change? | [Schedules](src/lives/index.js), [generations](src/generations/index.js), [society](src/town/society.js) |
| Where does money go? | [Ledger](src/econ/ledger.js), [economy](src/econ/index.js), [project payments](src/town/joint-work.js) |

## A worked example

A villager's plan proposes a fishing boat. The [catalogue](src/town/joint-assets.js) sets the price and jobs. Agency checks whether the step succeeds. A pledge moves existing funds into the partnership account. The purchase pays the seller. Repairs pay workers. If a venture closes, balances still need owners. Include both ends of each transfer in tests. After the founding census, town pence plus the finite outside reserve must equal the sealed total. The player wallet bridges into this calculation.

The [brain service](src/core/brain.js) offers `ask` for text and `decide` for structured choices. Either may be unavailable. Validate responses locally, including timing, identity and funds. The simulation owns the outcome. Keep offline paths working and avoid provider calls during catch-up. Read [privacy guidance](SECURITY.md) before opting into anything online.

## Saves and time away

[Save orchestration](src/ui/save.js) restores time and the roster before dependent modules. It restores the UI, emits `game:loaded`, then runs [catch-up](src/ui/away-simulation.js) inside the load lock. This uses bounded steps of up to ten game minutes, an opt-in time limit and a wall-clock budget. State can change without a rendering frame. Test using an isolated slot and never infer capacity from a new installation's population default.

[server.mjs](server.mjs) serves the build on loopback. [Snapshots](server-snapshots.mjs) keep memories and books associated with the corresponding village. Browser storage is a separate fallback. New fields need safe defaults when an older slot is loaded and must clear any previous slot's state.

## How an event reaches the journal

- [Diary](src/town/diary.js) maintains daily village writing. The chronicle listens to selected factual items before any narrative rewrite.
- [Event selection](src/core/chronicle-events.js) also listens for public business, family, association, research and partnership changes. A co-owner announcement can fire once per owner. The chronicle merges those notifications and links later changes by project or other explicit reference.
- At `time:day`, [day-accounts](src/minds/day-accounts.js) scans existing memory files for the previous day. It groups eligible accounts by shared event identity, counts distinct residents and scores salience, reach and perspective variety. It returns no dialogue or memory prose.
- [Chronicle](src/core/chronicle.js) selects up to three account summaries, six entries per kind and 30 entries per day. Its stable entry IDs survive saves. Links may refer to an older entry outside retention or the current filter. The observer never decides what a resident knows.
- [Journal data](src/ui/journal-data.js) filters and exports whitelisted fields. [Journal UI](src/ui/journal.js) renders the two records. [The field guide](docs/field-guide.md#using-the-journal) explains the limits.

Run `node --test test/chronicle.mjs` for focused checks. After building and installing a browser, `node test/chronicle-browser.cjs` runs five accelerated days in a fresh offline game, checks ordering, round-trip storage and ledger drift, and prints observed category counts. It advances schedules in ten-minute steps, so results can differ from ordinary play.
