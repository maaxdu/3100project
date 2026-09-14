# Contributing

This is a monorepo managed with npm workspaces. It has two packages:

- `packages/frontend` — React + TypeScript app (Vite, Tailwind CSS)
- `packages/backend` — Express + TypeScript API

## Getting started

1. Clone the repo and install all workspace dependencies from the **root**:

   ```
   npm install
   ```

   (Do not run `npm install` separately inside each package — the root
   install handles both via workspaces.)

2. Run the frontend dev server:

   ```
   npm run dev --workspace=frontend
   ```

3. Run the backend dev server:

   ```
   npm run dev --workspace=backend
   ```

## Code style: Prettier

We use [Prettier](https://prettier.io) for consistent formatting across the
whole repo, configured in [`.prettierrc`](./.prettierrc) at the root. Do not
override these settings per-package.

Before committing, run:

```
npm run format
```

This formats every `.js/.jsx/.ts/.tsx/.css/.md/.json` file in the repo. Run
`npm run format:check` in CI or before opening a PR to verify nothing was
missed.

**Set up your editor** to format on save using Prettier so you never need to
run this manually. See [Prettier's editor integration
docs](https://prettier.io/docs/en/editors) for your editor.

## Linting: ESLint

Each package has its own `eslint.config.js` (frontend rules include
React/JSX/Hooks; backend is plain TypeScript). Run:

```
npm run lint:frontend
npm run lint:backend
```

Unlike Prettier, ESLint does not rewrite your code — it only reports issues,
so review and fix them by hand. See [ESLint's editor integration
docs](https://eslint.org/docs/latest/use/integrations) to get inline
warnings in your editor.

## Git workflow

- Do not commit directly to `main` for feature work — create a branch per
  feature/fix (e.g. `feat/session-join`, `fix/course-filter`) and open a PR.
- Pull before you start working each session, and pull again before pushing.
- Run `npm run format` and the lint scripts before opening a PR.
- Keep commits scoped and use clear messages describing _why_, not just
  _what_.
- Resolve merge conflicts locally — never force-push over a teammate's
  branch without checking with them first.

## Project structure

```
3100project/
├── packages/
│   ├── frontend/        # React + TypeScript (Vite, Tailwind)
│   └── backend/          # Express + TypeScript API
├── .prettierrc
├── .gitignore
├── CONTRIBUTING.md
├── SRD.md
├── project-context.md
├── package.json          # root workspace config
└── README.md
```
