# Keeping a village private

Stillpoint is for one player on a trusted computer. Keep the server on
loopback. It checks browser origins and the Host header but has no login.
Other software on your computer can access the local API. Do not expose it
through port forwarding, a sharing tunnel or a public web server.

For an offline game use a fresh browser profile and leave all OpenRouter
keys unset. The built page uses local font fallbacks and bundled audio.
If you opt into AI, selected game context and conversations can leave your
computer and requests can cost money. Keep credentials out of source, saves,
screenshots and issue reports. Prefer a server-side key. A key entered in
Settings can persist in browser storage and direct requests do not use the
server's spending guard. Treat that guard as approximate, especially when
requests overlap. Set a separate limit with your provider.

## Before sharing anything

* Keep your local configuration, usage history, save slots, backups, books,
  memories, journal exports, screenshots and browser traces private.
* Use a fresh village, fictional names and invented dialogue when reporting
  a bug. Inspect every attachment and the staged Git diff yourself. Ignore
  rules cannot protect files already tracked or renamed.
* If a key leaks, revoke it at the provider and review usage immediately.
  Removing the key from the latest file leaves old copies in history.

## Reporting a security issue

Use the repository's **Security** tab to report privately if that option
is enabled. Otherwise ask the maintainer for a private contact route
without posting sensitive details. Include your operating system, Node and
browser versions, the affected release and steps using synthetic data.

## Running checks

Use Node 24 or newer. After installing dependencies, run the following
from the project directory. The browser check also needs Chromium from
Playwright or an installed Chrome selected with `STILLPOINT_BROWSER=chrome`.

    npm run build
    npm test
    node test/serversweep.cjs
    npm run smoke

These checks require no AI key. The server and browser checks launch a
separate loopback server, skip local configuration and usage history,
and use temporary saves. The smoke check rejects outside browser requests.
The optional legacy save sweep accepts a synthetic fixture directory via
`STILLPOINT_LEGACY_FIXTURE`. Never point it at a player's data.
