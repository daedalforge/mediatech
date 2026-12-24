# AGENTS.md — mediatech

Personal library manager: catalog books, media, and collections in one place.

## Stack

- TypeScript, strict mode, ESM (`"type": "module"`, NodeNext module resolution)
- Node.js >= 22, npm as package manager
- No runtime dependencies unless genuinely needed — prefer built-in modules

## Code conventions

- `strict: true` in tsconfig; never use `any` — use `unknown` plus narrowing when a type is genuinely unknown
- Keep `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and other strict flags on
- ESM relative imports must use the `.js` extension (e.g. `import { x } from "./models.js"`)
- Follow existing patterns in `src/` when adding modules; keep files small and single-purpose

## Commands

- Typecheck: `npm run typecheck`
- Build: `npm run build`
- Run: `npm run dev`
- After any code change, run `npm run typecheck` and the build; do not skip or weaken compiler flags to make code pass

## Git

- Conventional commits (`feat:`, `fix:`, `chore:`, …)
- Never commit secrets or `node_modules/`; `.gitignore` covers build output
- Do not push or open PRs unless explicitly asked