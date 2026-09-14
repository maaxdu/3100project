<!--
NOTE: Draft project-context.md scaffolded from the team's product
requirements notes. Replace/reconcile this with the actual template
downloaded from Canvas for this course, if its structure differs.
-->

# Project Context

Context for any AI coding agent (or new teammate) working in this repo.

## What this project is

StudySync — a web app that helps college students find and organize study
groups by matching them on course, topic, and availability. See
[SRD.md](./SRD.md) for full requirements.

## Repo layout

Monorepo with npm workspaces:

- `packages/frontend/` — React + TypeScript, built with Vite, styled with
  Tailwind CSS. Entry point: `src/main.tsx`.
- `packages/backend/` — Express + TypeScript API. Entry point:
  `src/server.ts`. Will use Prisma + PostgreSQL once the schema lands
  (not yet scaffolded).

Root-level tooling applies repo-wide: `.prettierrc` (formatting),
per-package `eslint.config.js` (linting). See [CONTRIBUTING.md](./CONTRIBUTING.md)
for the exact commands.

## Conventions

- Language: TypeScript everywhere (frontend and backend) — avoid adding
  new plain `.js` files.
- Formatting is enforced by Prettier (`npm run format`); don't hand-format
  or fight its output.
- Run the relevant `lint:frontend` / `lint:backend` script before opening
  a PR.
- Package names in the workspace are `frontend` and `backend` (used with
  `npm run <script> --workspace=<name>`).
- Auth is planned as JWT + bcrypt (see SRD §2.1); no auth is implemented
  yet in this scaffold.

## Current state

This repo is freshly scaffolded (monorepo, Prettier, ESLint, minimal
Vite/React app, minimal Express server). No database, auth, or feature
code exists yet — see [SRD.md](./SRD.md) for the planned data model and
API surface, and the "Milestones" the team has agreed on for build order.

## Where to look first

- Product requirements / data model / API design: [SRD.md](./SRD.md)
- Setup and workflow: [CONTRIBUTING.md](./CONTRIBUTING.md)
- Frontend app root: `packages/frontend/src/App.tsx`
- Backend server entry: `packages/backend/src/server.ts`
