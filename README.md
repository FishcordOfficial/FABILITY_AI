# FABILITY AI

An original, responsive AI chat interface with the product identity **FABY 1.1**.

## Run locally

No build tools or dependencies are required.

1. Clone or download this repository.
2. Open `index.html` in a modern browser.

Alternatively, run `python -m http.server 8000` in this folder and visit `http://localhost:8000`.

## Included

- Responsive desktop and mobile chat layout
- FABY 1.1 branding and welcome screen
- New conversation and recent conversation navigation
- Message composer, Enter-to-send, and prompt suggestions
- Light/dark theme toggle
- Demo replies for interface preview

## AI provider connection

The current chat uses **demo replies**, not a live AI model. A secure backend endpoint must be added to connect an AI provider. Never put provider API keys in `index.html`, `styles.css`, `app.js`, or any other browser-delivered file. Store secrets only in server-side environment variables or your hosting provider's secret manager.

## Project files

- `index.html` — page structure
- `styles.css` — visual design and responsive layout
- `app.js` — chat interactions
