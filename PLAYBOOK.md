# Mediatech Playbook

Workflow and rules for developing this project. **All rules live here — AGENTS.md only links to this file.** Keep this file short and current.

## Meta

- Every new rule, convention, or workflow decision must be written into this playbook (and get a GitHub issue, see below).
- Every piece of code and every feature must be tested with all scenarios covered: happy paths, edge cases, error/invalid input, and boundary conditions. No untested code lands on main; if a behavior is untestable as-is, refactor it to be testable rather than skipping the test.

## Project shape

- TypeScript strict ESM, Node >= 22, npm only. No runtime deps unless genuinely needed.
- One file per concern in `src/`: `server.ts` (bootstrap), `routes-auth.ts` (HTTP layer), `auth.ts` (passwords/sessions), `db.ts` (schema + queries), `models.ts` (pure domain types/functions).
- Domain logic stays in `*.ts` files without Fastify imports so it is testable; HTTP adapters stay thin.

## Commands

| Task    | Command             |
| ------- | ------------------- |
| Check   | `npm run typecheck` |
| Build   | `npm run build`     |
| Test    | `npm run test` (runs compiled `dist/` via `node --test`) |
| Dev     | `npm run dev` (tsx, no build step) |
| Start   | `npm run start` (needs `npm run build` first) |
| Stop dev | `node scripts/stop-server.mjs` |

Tests run against `dist/`, so `npm run build` must succeed before `npm test` is meaningful. CI enforces: `npm ci` → typecheck → build → test.

## Rules

1. Never weaken compiler flags (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) to make code pass; fix the code instead.
2. No `any`. Use `unknown` plus narrowing; request/response bodies come in as `unknown` and are validated at the boundary.
3. ESM relative imports use the `.js` extension even for `.ts` sources.
4. Validate all external input at route handlers (email format, password length, cookie presence). Return typed error responses, never throw raw.
5. Secrets come from env vars (`MEDIATECH_SESSION_SECRET`, optional `MEDIATECH_DB`, `MEDIATECH_SECURE_COOKIES`). Never hardcode or commit secrets, and never log tokens, passwords, session cookies, or user PII.
6. DB schema changes go in `migrate()` in `src/db.ts` using `CREATE TABLE IF NOT EXISTS` / additive statements. Migrations must be backward-compatible with the existing local DB — never drop or rename columns in place; add new tables/columns and migrate data forward.
7. Passwords: argon2id only, via `src/auth.ts`. Session tokens are 32 random bytes; compare with constant-time helpers.
8. New runtime dependencies require an issue justifying why built-in modules or existing dependencies can't cover the need.
9. Keep functions small and single-purpose; split a function as soon as it grows beyond one responsibility.
10. Behavior changes must update docs (PLAYBOOK.md, comments where helpful) in the same PR.
11. All API errors use a consistent JSON shape (`{ error: string }` with an appropriate status code); never leak stack traces or internal details to clients.
12. Components must be reused globally across all views. Build a component once in a shared module (`src/` for server-side rendering helpers, `public/` shared assets for client views) and import it everywhere it's needed. Never redevelop the same component per view; if two views need the same UI/logic, extract it to the shared layer.
13. Design artifacts (mockups, layout options, UI/UX proposals) are delivered as standalone HTML pages saved in `design/` on the local system. Always give the user the local file path/link when requesting one.

## Git workflow

- Every task/request gets a GitHub issue first (`gh issue create`). Reference it in the branch, commits, and PR (`Closes #N`).
- All work happens on a task branch — never commit or push directly to `main`. Commit and push on the branch, then open a pull request; the PR is the only way changes reach `main`.
- Branch per change: `feat/...`, `fix/...`, `chore/...`, `test/...`. Branch name should include the issue number (e.g. `feat/12-add-collections`).
- Conventional commits (`feat:`, `fix:`, `chore:`, `test:`, `ci:`). One logical change per commit.
- Hooks auto-install on `npm install` (`prepare` sets `core.hooksPath=hooks`): pre-commit runs typecheck+build+test; pre-push runs build+test. Do not bypass.
- Open a PR against `main`; CI must be green before merging. Do not push directly to `main` for features.

## Adding a feature (checklist)

1. Branch off `main`.
2. Add/extend pure domain functions in `models.ts` (or a new focused module) with tests in `*.test.ts`.
3. Wire HTTP in a routes module; register in `server.ts`.
4. Run `npm run typecheck && npm run build && npm test`.
5. Commit with a conventional message; open a PR.