# Stillpoint

**A British seaside village in a jar. You can stop time. The residents have plans of their own.**

[![Watch the Stillpoint trailer. A miniature seaside village sits under glass beside a clock.](docs/media/Stillpoint-trailer-GitHub.jpg)](docs/media/Stillpoint-trailer-GitHub.mp4)

[**Watch the 80-second trailer**](docs/media/Stillpoint-trailer-GitHub.mp4) · [Follow the village’s choices](docs/field-guide.md#using-the-journal)

Press **Q** and the bus stops, the gulls hang in the air and you can carry on walking. Two clocks keep score. **Age** follows the village. **Lived** counts every second you spend in the stillness.

Or leave the clock running. Follow a stranger to work, see where a rumour goes or watch a handful of neighbours pool their savings to get a fishing boat back on the water.

[Play locally](#play-locally) · [Holly’s boat](#hollys-boat) · [Field guide](docs/field-guide.md) · [Contribute](CONTRIBUTING.md)

## Play locally

Stillpoint is an early, single-player alpha. You need **Node.js 24 or newer**, npm and a desktop browser with WebGL 2. Download and extract the source or clone the repository. In the folder containing `package.json`, run

```sh
npm ci
npm run build
npm start
```

Open **[the village](http://127.0.0.1:5177/?brain=offline)** and select **New Game**. Keep the terminal open. Press Ctrl+C there to stop the server. On Windows, `start.bat` is a shortcut after installation. Run `npm run build` again after source changes.

The first install downloads packages. **Play works offline** with the built-in routines, local decisions and bundled audio. Leave keys unset. Use a fresh browser profile if you previously configured a provider. For a lighter game, choose 84 residents in Settings before starting and use low graphics quality. The default is 150, including Nell.

The local server keeps saves, books and memories under `saves/village/` by default. Back up the whole folder before trying a new version. Browser-only saves are separate. Keep the local server on your own computer.

<details>
<summary>Optional online AI and privacy</summary>

OpenRouter can supply dialogue and decisions. To opt in, copy `.env.example` to a local `.env` and set the server key there. Restart the server and open [the normal game URL](http://127.0.0.1:5177/). Selected context and conversations can leave your computer and calls can cost money. A key entered in Settings can persist in your browser and bypass the server spending guard. Read [Security and privacy](SECURITY.md) first.

</details>

## Your first walk

![Pixel-art shops, a zebra crossing and the café on Merrowby’s High Street](docs/images/high-street.png)

| Try | What happens |
| --- | --- |
| WASD or arrows, Shift to run | Walk to Kettle & Crumb. Follow the interaction prompts to meet someone. |
| Q | Stop or restart world time in ordinary play. |
| X and Shift+X | Lift the roofs and switch floors. |
| O | Observe a resident. Follow a decision from an idea to its consequences. |
| V | Pull back to see the whole village under glass. |
| J | Read your notes, explore the village chronicle or download a selection. |
| Esc | Open settings, save or load. |

[More controls](docs/field-guide.md#controls) · [Following a villager](docs/field-guide.md#follow-a-villager) · [Shared projects](docs/field-guide.md#shared-projects)

## Holly’s boat

Holly Chen wanted to buy back the fishing boat her dad had sold. That wish was part of her generated backstory. In a development playtest, we picked Holly and let a live model decide what she would try.

It called her project **Dad’s Boat Comeback**, proposed £120 of her savings and picked Ollie to help. Then the marina shut before she could make the appeal.

![Holly Chen’s plan and its follow-up in the in-game Observer beside the marina](docs/images/boat.png)

That locked gate exposed a gap in the game. Why couldn’t she phone a friend? We changed how interrupted plans worked and replayed the original decision in the local simulation.

By day four, eight residents had raised £426. The boat cost £390. The remaining £36 paid for four repair jobs at £9 each. On day eight, Holly launched the boat.

It was the other Holly. **Holly McCann** took it out for the test.

The purchase happened in the replay. A second live attempt began differently. [Read the playtest account and what happened to the partnership](docs/field-guide.md#what-happened-to-holly).

## Follow a village over time

![Two linked entries from a five-day offline test of a bakery van partnership](docs/images/bakery-van.png)

Open **J → Village**. Try searching for a business, then switch to oldest first. Expand **Why recorded?** to check where a record came from. The daily review compares residents’ accounts locally. Several residents can repeat the same rumour, so a high count alone proves little.

Use **Download** for text or JSON across all matching pages. The chronicle is selective. Each journal retains up to 1,000 entries. Check exports before sharing. [Journal filters and research limits](docs/field-guide.md#using-the-journal)

## Build with us

A good first contribution is a small reproducible problem from an offline village. Include the seed, population, day, browser and what you saw. Leave personal saves, keys and conversations out of issues.

[Contributing](CONTRIBUTING.md) · [Architecture](ARCHITECTURE.md) · [Agent guidance](AGENTS.md) · [Security](SECURITY.md)

Original work is offered under the [Apache License 2.0](LICENSE) to the extent rights are held. [Asset provenance](docs/provenance.md) and [third-party notices](THIRD_PARTY_NOTICES.md) describe the scope and dependencies.
