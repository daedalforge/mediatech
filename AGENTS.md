# AGENTS.md — mediatech

Multi-account reading tracker: each local user owns one or more libraries of books and can share them with other local accounts, with reading status (to read / reading / read), ratings, notes, tags, descriptions and ISBN search. Business rules live in [docs/BUSINESS.md](docs/BUSINESS.md).

**All workflow rules live in [PLAYBOOK.md](PLAYBOOK.md) — read it before working on this project.**

Quick reminders (details in PLAYBOOK.md):

- Every task requires a GitHub issue first; all work happens on a branch (never push to `main`), pushed and opened as a PR; branch names include the issue number, PRs use `Closes #N`
- When all required CI checks on a PR are green, merge it automatically (squash) and watch the resulting `main` CI and `Deploy production` workflow; never merge red, pending or conflicting checks
- Build components once, globally — reuse shared components across all views, never redevelop per view
- Domain rules stay pure in `src/domain/`; keep `docs/BUSINESS.md` in sync
- Every book belongs to a library; its owner manages the library and its members, while the owner and invited members can access its books. Non-members get 404; member attempts at owner-only actions get 403
- Libraries are the root of the location tree (library › building › room › shelf); physical locations belong to a library and are shared, all members can manage them, and deleting one only unassigns its books
- Covers are fetched server-side by ISBN (Open Library Cover, then Google Books fallback), validated, size-limited and cached; members can also upload a cover image (JPEG/PNG/WebP/GIF, 2 MB max, validated by signature and stored in SQLite) as a fallback; never fetch arbitrary user-provided URLs
- One list shows the books of every accessible library; there is no active library selector. List filters, sorting and views are client-side pure helpers; only sort and view are stored in `localStorage` (the mobile view has its own compact-list preference), filters are not persisted, and no API change is required
- Mobile (≤ 640 px) uses three spaces — Carnet, Bibliothécaire, Réglages — with a bottom bar: a theme-illustrated header with search and a + add icon, compact cards by default, one search/filter sheet, and full-screen assistant/settings spaces; themes live in Réglages › Apparence and are stored per account
- Keep the product simple: no purchases, resales or stock management; loans are limited to a shared per-book state and history; reading tracking stays personal per member
- Conventional commits; never commit secrets
- After any code change: `npm run typecheck` and `npm run build`; never weaken compiler flags
- Production deployment, Fly.io bootstrap, access protection and costs: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Never commit secrets; deploy only through the workflow after green CI on `main`
- Design proposals are standalone interactive HTML files in `design/`; always give the user the local path
