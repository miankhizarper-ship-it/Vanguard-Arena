# Vanguard Arena

Vanguard Arena is a browser-based React and Three.js game. It is built as a
static site and deployed to Cloudflare Pages; no server or Cloudflare Worker is
required. Player profiles and settings are stored in the browser's local
storage.

## Requirements

- Node.js 22.12.0 or newer
- npm
- A Cloudflare account for deployment

## Run locally

```sh
npm install
npm run dev
```

## Build and preview

```sh
npm run build
npm run typecheck
npm run preview
```

The production site is written to `dist/`.

## Deploy to Cloudflare Pages

Authenticate Wrangler and create the Pages project once:

```sh
npx wrangler login
npx wrangler pages project create vanguard-arena
```

Then build and deploy:

```sh
npm run deploy
```

Alternatively, connect the repository to Cloudflare Pages and set the build
command to `npm run build` and the build output directory to `dist`. Pages
installs dependencies from `package-lock.json`.

The game uses browser APIs including WebGL, pointer lock, audio, and local
storage. Audio begins after user interaction as required by browser autoplay
policies. Music tracks and web fonts are loaded from their existing external
providers.
