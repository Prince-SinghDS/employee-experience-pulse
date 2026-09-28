<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Cursor Cloud specific instructions

- **Install**: `npm ci` (Node 22+; lockfile is `package-lock.json`).
- **Dev server**: `npm run dev` — Vite binds to **port 8080** (Lovable TanStack config).
- **Checks**: `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`.
- **Demo login**: `amy.fowler@company.com` / `demo-password` (shown on the sign-in page). First request seeds SQLite at `data/eep.sqlite` from `data/seed/`.
- **Optional**: copy `.env.example` → `.env` and set `GEMINI_API_KEY` for narrative AI; scores and seeded actions work without it.
