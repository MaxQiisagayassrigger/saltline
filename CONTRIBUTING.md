# Contributing to Saltline

Thanks for wanting to help. Bug fixes, new features, art, sound, balancing and docs are all welcome.

## Run it locally

Open `public/index.html` in a browser for offline play. For online play:

You need [Node.js](https://nodejs.org) and a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.

```bash
npx wrangler dev      # runs the game and its server at http://localhost:8787
npx wrangler deploy   # puts your own copy online
```

## Make a change

1. Fork this repository and create a branch (`git checkout -b my-change`).
2. Make your change and test it in the game.
3. Open a pull request that says what you changed and why. Screenshots or a short clip help a lot.

Small, focused pull requests get reviewed fastest. For anything big, open an issue first so we can agree on the approach.

## Good places to start

- Split `public/index.html` into separate JavaScript and CSS files so it is easier to work on
- New maps or a new game mode
- Bot improvements: smarter positioning, difficulty levels
- Touch controls for phones and tablets
- Accessibility: key remapping, colour-blind friendly team colours

Issues labelled **good first issue** are picked for newcomers.

## Reporting bugs

Open an issue with what happened, what you expected, and how to make it happen again. Mention your browser or device.

By contributing you agree that your contribution is licensed under this project's MIT license.
