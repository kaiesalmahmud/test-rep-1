# Route Weather

Paste a Google Maps directions link and see the weather along the drive.

- **What it is and is not:** [docs/PROJECT.md](docs/PROJECT.md)
- **How Claude Code and Antigravity build it:** [docs/PIPELINE.md](docs/PIPELINE.md)

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or later.

```
npx http-server site
```

Open the address it prints. Run the tests with `node --test`.

Every change merged to `main` is published to GitHub Pages once its checks pass.

## Publish the short link helper

`worker/` runs on Cloudflare, and merging does not update it. After changing it,
run this and sign in to Cloudflare when asked:

```
npx wrangler@4 deploy --config worker/wrangler.toml
```

It prints the helper's address, which belongs in `HELPER` in
`site/js/short-link.js`. If the site moves, change `ALLOWED_ORIGIN` in
`worker/wrangler.toml`.
