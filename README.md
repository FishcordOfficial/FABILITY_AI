# FABILITY AI

A responsive AI chat interface with the product identity **FABY 1.1**, powered by Cloudflare Workers AI.

## Requirements

- Node.js 20 or newer
- A Cloudflare account with Workers AI access
- A Cloudflare API token with permission to run Workers AI models
- Your Cloudflare account ID

## Run locally

1. Rotate any API token that has been shared in a chat, issue, commit, or public place.
2. Set the environment variables in your terminal (or use a local `.env` loader of your choice). Do not commit real credentials.

```bash
export CLOUDFLARE_ACCOUNT_ID="your_account_id"
export CLOUDFLARE_API_TOKEN="your_rotated_token"
export CLOUDFLARE_AI_MODEL="google/gemini-4-carbon"
npm start
```

3. Open http://localhost:3000.

The server reads credentials only from its environment. The browser calls the same-origin `/api/chat` endpoint; it never receives the Cloudflare token.

## Hosting

Deploy this project to a Node.js host that supports Node 20+ and server-side environment variables. Configure these private variables in the host dashboard:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_AI_MODEL` (defaults to `google/gemini-4-carbon`)

Do not deploy as a static-only GitHub Pages site: the `/api/chat` endpoint requires a running Node.js server.

## Cloudflare request

The backend sends the documented Cloudflare AI Run shape:

```json
{
  "input": {
    "contents": [
      {
        "role": "user",
        "parts": [{ "text": "Hello FABY" }]
      }
    ]
  }
}
```

The backend uses the model ID from `CLOUDFLARE_AI_MODEL`. If Cloudflare changes the model availability or response schema, check the Cloudflare Workers AI model documentation and update the adapter.

## Security notes

- Never put API keys in `app.js`, `index.html`, or any other browser-delivered file.
- Never commit a real `.env` file.
- Use a token scoped to the minimum permissions required.
- The chat endpoint limits request size and conversation history, but should be protected with rate limiting before public production use.

## Files

- `index.html` — page structure
- `styles.css` — visual design and responsive layout
- `app.js` — chat interactions and API client
- `server.js` — secure Cloudflare API proxy
- `.env.example` — placeholder environment configuration
