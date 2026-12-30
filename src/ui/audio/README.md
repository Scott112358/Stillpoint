# Environmental audio

The effects in `clips/` were generated for Stillpoint using OpenAI Sound and edited offline. The game uses the MP3s directly. They contain no scripted dialogue or soundtrack. The group effect is a shuffle of feet and clothing. The older UI cues, player movement feedback and music have their own controls.

Run `node build.mjs` after changing clips. The build embeds them by filename in the standalone HTML. No download, server or key is involved in playing them. Use lowercase MP3 filenames, mono for point sources and stereo for weather. Keep loop boundaries quiet and check them on headphones.

## How it works

- `ambience.js` tracks pause, menus, focus and game loads. The audio clock controls playback. Simulation events and positions decide what plays.
- `cottage.js` places the existing fire recording at the grate and the leaves, birds or rain outside the sash. The title listens after the first key or tap. The wide view moves the listener back to the sill. Master and Ambience control both layers, while Village sets the hearth level and Nature sets the window sounds.
- `motors.js` tunes petrol and diesel loops by model and vehicle ID. The driver gets one centred engine with priority over passing vehicles. Traffic and Ambience both control it. Reverse uses signed forward velocity and a single gear. The original car clip covers missing or unreadable recordings.
- `acoustics.js` takes the player or the current Observer focus as listener. East pans right. Distance, depth, room boundaries and buildings in between attenuate and filter the sound. Locations are in world metres. Rain and wind are broad stereo layers.
- `indoors.js` reads fixtures, real tasks from the cutaway, doors, walking and settled groups. `motion.js` reads vehicles, emergency dispatch, deliveries and animals. `landscape.js` reads weather, trees, gulls, the fountain and shore. `details.js` handles window and umbrella rain, fires, boats and startled birds.
- `village-mixer.js` prioritises the nearest audible sources with a bias towards sounds already playing. It smooths gain, stereo pan, engine pitch and filter changes. Low graphics quality targets 10 active sources, other modes 16. Departing sounds fade out briefly. Woodland calls follow local habitat, light and rain. Livestock follow the rendered herds. Individual animals do not each have their own audio simulation.
- `sound-bank.js` decodes on demand, up to three clips at a time. Its least recently used cache holds 12 MiB on low quality or 22 MiB otherwise. A playing sound can keep its buffer until it ends. These limits exclude the compressed bundle, playing buffers evicted from the cache and browser overhead.

## Adding and checking a sound

Call `emit(key, clip, x, z, {level, radius, room})` in the appropriate collector. A stable key keeps the same source moving. Emit every scan for a loop, or use `once: true` for a single event. Choose the correct volume group in the mixer. Keep simulation randomness and game state independent of audio.

Run `node --test --test-concurrency=1 test/audio-*.mjs` with a recent Node release. In a browser inspect `__game.audio.ambience.inspect()` after interacting with the page. Check the source list as a car passes, then check window rain indoors, Observer following a cook, and silence in the menu. Verify that the Network panel shows no sound requests.
