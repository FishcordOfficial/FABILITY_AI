# FABILITY AI

A responsive AI chat interface with the product identity **FABY 1.1**, powered by Google's **Gemini 4 Carbon** through Cloudflare Workers AI.

## Deploy on Cloudflare Workers

The recommended deployment uses a Workers AI binding. It does not require a Cloudflare API token or account ID in the website or repository.

1. Make sure your Cloudflare account has Workers AI available.
2. Install Node.js 20 or newer on your computer.
3. Clone this repository and open its folder in a terminal.
4. Run `npm install` (Wrangler is invoked with npx).
5. Run `npx wrangler login` and approve access to your Cloudflare account.
6. Run `npm run deploy`.
7. Open the `workers.dev` URL printed by Wrangler.

The `wrangler.jsonc` file configures the static website assets and the Workers AI binding. The `worker.js` file routes chat requests to the model `google/gemini-4-carbon`.

## Test locally

Run:

```bash
npm run dev
```

Wrangler will print a local development URL. Workers AI requests still use your Cloudflare account and may incur usage charges, including during local development.

## Optional Git-connected deployment

You can also connect this GitHub repository to Cloudflare Workers Builds from the Cloudflare dashboard. Use the repository `FishcordOfficial/FABILITY_AI`, with `npm run deploy` as the deploy command. Keep the existing `wrangler.jsonc` configuration so the AI and static-assets bindings are applied.

## Security

- The deployed chat endpoint is publicly reachable by default. Keep the test URL private until you add authentication or rate limiting; otherwise other visitors could use your model quota.
- The Cloudflare Workers AI binding means no API token is needed in browser code.
- Never commit API tokens, passwords, or private environment files.
- The chat endpoint limits request size and conversation history. Add rate limiting and abuse controls before sharing the site publicly. Model usage may incur charges; check your Cloudflare account's limits and pricing.

## Project files

- `index.html`, `styles.css`, `app.js` — original frontend (also mirrored in `public/` for Cloudflare static assets)
- `worker.js` — Cloudflare Worker API proxy to Gemini
- `wrangler.jsonc` — Cloudflare Worker, static asset, and AI binding configuration
- `server.js` — optional Node.js backend for non-Cloudflare hosting
