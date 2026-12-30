# What is included

Original Stillpoint material is offered under [Apache 2.0](../LICENSE) to the extent the contributors hold those rights. Third-party terms remain in force. This is a source and asset inventory, not a guarantee of exclusive rights or a complete authorship history.

## Game art and screenshots

The [pixel renderer](../src/pixel/index.js), [art routines](../src/pixel/art), [worker](../src/pixel/paintworker.js) and [HTML template](../src/index.template.html) draw the village and interface in code. The source inventory contains no separate image, texture, font or 3D model files in the game. The template uses local font fallbacks. No font files or external artwork are supplied. The source review cannot establish the origin of every drawing instruction or line of prose.

The five PNGs in [images](images/) are unedited captures of development builds. The title and High Street show the game running. The boat shows the Observer during the project playtest. The player journal shows a controlled shopping test. The bakery van journal reopens an exported five-day offline run to demonstrate filtering and links. They use simulated villagers and can differ from a fresh game.

## Audio

The [audio module notes](../src/ui/audio/README.md) identify OpenAI Sound as the source of the environmental effects, edited offline for the game. The [36 MP3 clips](../src/ui/audio/clips/) are embedded at build time. Their inventory covers weather, animals, traffic, machinery and household sounds. The initial development manifest matched 33 files by SHA-256. The later diesel, petrol and saw effects have corresponding offline editing scripts in development records. Those scripts and the raw takes are outside this distribution. An independent generation receipt for each clip has not been verified.

[Music](../src/ui/audio/music.js) and [interface effects](../src/ui/audio/sfx.js) use synthesised sound. No recorded soundtrack is included in the game build. Generation does not imply exclusivity. See the [Sound guidance](https://help.openai.com/en/articles/20001764-generating-sound-in-chatgpt-and-codex) and [OpenAI terms](https://openai.com/policies/eu-terms-of-use/).

## Trailer

The [80-second trailer](media/Stillpoint-trailer-GitHub.mp4) combines footage captured in Stillpoint with edited titles, playtest material and a journal demonstration. The [preview image](media/Stillpoint-trailer-GitHub.jpg) uses the game's title scene. These two files are for the README. The game loads neither of them.

### Where the stories came from

* **The plan.** Holly Chen’s wish to recover her dad’s fishing boat came from her backstory. In a live AI playtest, a model chose to pledge £120 and ask Ollie for help. The marina closed that day.
* **The boat.** After a change to how interrupted plans work, the team replayed that decision offline. Eight residents raised £426. The boat cost £390 and repairs used the remaining £36. It was back on the water on day eight. The shot from 54 to 60 seconds illustrates this event. The [Berth 1 motorboat](../src/town/joint-projects.js) normally sits at its mooring. For this shot the team staged its route across open water in a fresh offline village. The game rendered the boat, wake and reflections. The original day-eight test happened in a separate simulation. [Full account](field-guide.md#what-happened-to-holly)
* **The vote.** A separate offline run began with a copy of the day-16 save. Gemma offered to fund an upgrade. Holly Chen supported it. Holly McCann and Elin Rawcliffe voted against it. The proposal passed on day 17.
* **The journal.** A separate five-day offline village supplied the bakery van example. Julie’s £75 pledge on day one links to a £235 purchase on day four. The [journal image](images/bakery-van.png) shows this example. Press **J** to explore the choices recorded in your own village. Outcomes vary between games.

The trailer has a new instrumental score generated with OpenAI Sound. The mix uses the game's existing bus, gull, wing, footstep, wind, crowd, harbour, surf, door, water and typing effects. The final mix was edited and mastered separately for the film. Georgia and Segoe UI appear in rendered titles. No font files or production assets are required to play the video.

## Dependencies and exclusions

- Three.js is bundled into the game under MIT. esbuild and its platform package are MIT build tools. Playwright and playwright-core are Apache-2.0 development tools with their own notices. See [third-party notices](../THIRD_PARTY_NOTICES.md), [package metadata](../package.json) and the [lockfile](../package-lock.json) for versions and platform dependencies.
- Keep the licence and notices alongside the build. Browser binaries, external services, model weights, credentials, development recordings, private saves and personal journal exports are excluded. Provider access and terms are separate.
- For a new asset, record the creator or generation method, source, permission to redistribute, edits and required attribution before merging. If the rights are unclear, leave the asset out.
