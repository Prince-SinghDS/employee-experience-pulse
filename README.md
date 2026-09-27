# Workflow Spark

lastly i have also atttached the n8n workflow json just for your reference, because that is where i initially build this application.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://spark-n8n.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/7fa50310-b1a6-4980-b2a5-aaa1ecccea28).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

The app is a standalone Employee Experience Pulse system. Survey seed data lives in `data/seed`. On first start the server creates a SQLite database at `data/eep.sqlite` (gitignored) and loads that seed. Sign in with the demo account shown on the login form (`amy.fowler@company.com` / `demo-password`). After login the dashboard opens on Week 1.

Narrative AI (themes, executive readout, and newly generated actions) uses Gemini 3.1 Flash Lite. Copy `.env.example` to `.env`, set `GEMINI_API_KEY` (or `GOOGLE_API_KEY`), and keep `GEMINI_MODEL=gemini-3.1-flash-lite`. Restart the server. The key is read only on the server and must not be committed. Without a key, scores, privacy rules, and seeded actions still load, and the UI shows that narrative insights are unavailable.

Production:

```sh
npm run build
EEP_ROOT=$PWD PORT=3000 node .output/server/index.mjs
```
