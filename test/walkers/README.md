# Autonomous playtests in Merrowby

From the project root, run `node test/walkers/run.cjs`. This starts a fresh village, walks out of the kitchen, buys groceries at Patel’s, invites a friend to Kettle & Crumb, shares lunch, catches the No 7 and checks the groceries at the front door. Allow a few minutes. The command prints the results folder. Open **summary.md** first.

Use the project’s Node dependencies plus Playwright with its Chromium browser, as for the existing browser tests. A missing Playwright installation or browser is a setup error. This tool does not install dependencies or launch the game server.

## Useful runs

```sh
node test/walkers/run.cjs --help
node test/walkers/run.cjs --scenario day --seed 1987 --repeat 3 --out ../walk-results
node test/walkers/run.cjs --scenario groceries,lunch,bus,controls
node test/walkers/run.cjs --scenario explore --time 13:00 --population 150
node test/walkers/run.cjs --scenario lunch --pixels --capture
node test/walkers/run.cjs --scenario negative,controls
```

- A comma starts an independent scenario, even after an earlier failed check. `all` runs day, groceries, lunch, bus, controls, explore and bakery. Controls tests pause and walking. Explore picks an open venue and a free seat and checks the prompt, posture and exit.
- Run `node test/walkers/run.cjs --scenario bakery` to start in rain outside Kettle & Crumb, walk to Rise, buy something, find a chair, stand and return to the café pavement. Add `--time 19:30` to check the closed counter refuses a purchase with the wallet intact and the shopper can still make the return walk.
- A cycle adds one to the seed, varying shopping priorities, people and routes. Repeat 1 to 25 times. Start at 11:45 by default, or give a 24-hour time. Choose 84 or 150 characters. A recorded farewell can reduce the active number before play begins. The seed provides a comparable starting village. Frame timing, autonomous decisions and even the selected friend may vary.
- Each scenario has a real time budget of 900 seconds by default. Set `--timeout` from 5 to 3600 seconds. Ctrl+C stops a run. There is no background schedule.
- Results go to a new folder under the system temporary directory unless you choose `--out` outside the project. Keep summary.json, numbered traces and screenshots together. A trace includes the setup, step positions and prompts, game time, cash, outcomes and last 120 events including inputs. Each summary supplies a replay command.
- Exit 0 means all passed. Exit 1 means a failed check, including a missed detector. Inspect the trace for a game fault, a timing issue or a tester mistake. Exit 2 means a runner, timeout or resource problem. Exit 3 means inconclusive, for example a closed café or declined invitation. Exit 4 means the deliberate faults were detected with no other problems. An interruption returns 130. Runner errors and failed checks take priority over inconclusive or detected results.

## What is exercised

Each scenario uses a separate offline headless Chromium instance with local content supplied in memory. No paid model, saved profile, real player data or listening port is needed. The test uses the normal keyboard, menus and pointer on the analogue stick. `--keys-only` disables fine steering on the stick. Menus still use the pointer.

Only the initial situation is arranged. Day and groceries start in Alma’s kitchen. Lunch and bus start outside the café. The lunch host already knows an eligible adult, given a relationship of 35 and an idle appointment on the pavement. The resident chooses whether to come along and whether to eat. The tester checks the handover separately from later consumption. Explore starts outside the selected venue. Controls uses the normal starting position. After setup, the walker reads the real collision map, plans and revises routes, checks visible prompts, sends inputs and observes transactions. It does not move the player between objectives or supply cash, meals, staff or a bus.

Default mode builds the current source in memory without painting the world. It supplies camera visibility for the current interior and runs extra simulation frames during selected waits, up to 8×. Menus and touch controls still render. This mode cannot check the appearance of the world. For a visual check, rebuild with `npm run build` after any game change. `--pixels` uses **dist/index.html**, at normal speed and low quality in an 832 × 554 viewport. It saves a screenshot on failure when the page is available. `--capture` also saves milestones. Software rendering can cost several CPU cores. Prefer short rendered scenarios and use the default mode for repeated days.

Keep one run open at a time. The runner checks for at least 1,895 MiB free before launch and stops the batch if its periodic check falls below 1,485 MiB. CPU figures, where available, sum seconds across Chromium processes. These are sampled diagnostics, not guarantees against resource exhaustion.

## Check the detectors

`negative` starts three independent tests at Patel’s. **blocked** targets solid furniture. **prompt** verifies the real till before looking for the wrong counter. **receipt** first verifies a real purchase, then supplies a stale till observation to the same checker without altering the game. A successful detector check requires the matching fault after the deliberate challenge. An unrelated navigation failure still needs investigation.

For a quick logic check use `node --test --test-concurrency=1 test/walker-runner.mjs test/walker-day.mjs test/walker-navigation.mjs test/walker-explore.mjs test/walker-probes.mjs`. Run `node test/touch-controls.cjs` separately for the touch layout.
