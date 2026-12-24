# Juice Bar kiosk: client

React + TypeScript (Vite) app with the three screens: Menu setup (`/setup`), Menu and basket (`/`) and Checkout (`/checkout`).

The full instructions, from a clean clone to running app and tests, and the rule decisions are in the server repo's README: [juice-bar-server](https://github.com/IdoWeissman/juice-bar-server#readme).

Quick start, with the API already running on http://localhost:5080:

```sh
npm install
npm run dev        # http://localhost:5173; /api is proxied to the API (override with API_URL)
npm run build      # type-check and production build
npm run lint
npm test           # tests of all three screens (the API is faked, so nothing else needs to run)
```
