# AGENTS.md — mediatech

Multi-account personal reading tracker: each local user owns one or more libraries of books, with reading status (to read / reading / read), ratings, notes, tags, descriptions and ISBN search. Business rules live in [docs/BUSINESS.md](docs/BUSINESS.md).

**All workflow rules live in [PLAYBOOK.md](PLAYBOOK.md) — read it before working on this project.**

Quick reminders (details in PLAYBOOK.md):

- Every task requires a GitHub issue first; all work happens on a branch (never push to `main`), pushed and opened as a PR; branch names include the issue number, PRs use `Closes #N`
- Build components once, globally — reuse shared components across all views, never redevelop per view
- Domain rules stay pure in `src/domain/`; keep `docs/BUSINESS.md` in sync
- Every book belongs to a library, and every library belongs to exactly one user; only that user may see or manage it (others get 404)
- Keep the product simple: no loans, purchases, resales or stock management
- Conventional commits; never commit secrets
- After any code change: `npm run typecheck` and `npm run build`; never weaken compiler flags
- Production deployment, Fly.io bootstrap, access protection and costs: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Never commit secrets; deploy only through the workflow after green CI on `main`
- Design proposals are standalone interactive HTML files in `design/`; always give the user the local path
