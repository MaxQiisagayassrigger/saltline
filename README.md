# Saltline

A free, browser-based online tactical shooter. Two crews, one terminal.

**Play it now:** https://saltline-online.danielgui30.workers.dev

Attackers plant the charge at Site A or B; defenders stop them or defuse it. First to seven rounds. Share a match code with friends to play the same match, or leave it blank to join the public one.

## Run it locally

The whole game is one page, so you can open `public/index.html` straight in a browser to play offline against bots.

To run online play (the WebSocket relay) on your own machine:

You need [Node.js](https://nodejs.org) and a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.

```bash
npx wrangler dev      # runs the game and its server at http://localhost:8787
npx wrangler deploy   # puts your own copy online
```

## What's in here

| Path | What it is |
|---|---|
| `public/index.html` | The game: rendering, movement, weapons, bots, menus |
| `src/worker.js` | The online relay: one Cloudflare Durable Object per match code passes each player's state to the others |
| `wrangler.jsonc` | Cloudflare Workers config |


## Contributing

Contributions are welcome: bug fixes, features, art, sound and ideas. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started, or open an issue to say hi.

## License

Code is released under the [MIT License](LICENSE).
