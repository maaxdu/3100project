## Project blurb

StudySync is a web application designed to help college students find, create, and organize study groups based on their courses, topics, and availability. Students can browse existing study sessions, filter sessions based on their needs, and create their own sessions to connect with other students. StudySync aims to make collaborative studying more accessible, simplify the process of coordinating study groups, and encourage academic collaboration among students.

**Live app:** https://3100project.vercel.app/

To try it, click **Sign Up**, create an account with your email address,
confirm it from the email if asked, then log in.

## Documentation

| Document                                                                                                    | Last updated |
| ----------------------------------------------------------------------------------------------------------- | ------------ |
| [Software Requirements (SRD)](./SRD.md)                                                                     | Dec 7, 2026  |
| [Architecture and monorepo structure](./docs/architecture.md)                                               | Dec 7, 2026  |
| [UML class diagram](./docs/class-diagram.md)                                                                | Oct 9, 2026  |
| [UI prototype and storyboard (TE3)](./docs/ui-prototype.md)                                                 | Sep 28, 2026 |
| [Design and architectural patterns (TE4, PDF)](./docs/TE4-Design-and-Architectural-Patterns.pdf)            | Oct 16, 2026 |
| Access control (TE6): [before](./docs/access-control-before.md) and [after](./docs/access-control-after.md) | Nov 6, 2026  |
| [Testing guide (TE7)](./TESTING.md)                                                                         | Nov 20, 2026 |
| [Contributing guide](./CONTRIBUTING.md)                                                                     | Sep 14, 2026 |

All design documents live in the [`docs/`](./docs) folder.

## Development Environment Setup

Follow the instructions below to set up StudySync on your local machine.

### 1. Prerequisites

Install the following software before setting up the project:

- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org/) and npm (included with Node.js)
- A code editor such as [Visual Studio Code](https://code.visualstudio.com/)
- Access to the team's Supabase project

Verify that Git, Node.js, and npm are installed:

```bash
git --version
node --version
npm --version
```

### 2. Clone the Repository

Clone the StudySync repository from GitHub and navigate into the project directory:

```bash
git clone https://github.com/maaxdu/3100project.git
cd 3100project
```

### 3. Install Dependencies

From the root directory of the repository, run:

```bash
npm ci
```

This installs the required dependencies for both the frontend and backend
using npm workspaces.

### 4. Configure Environment Variables

StudySync uses Supabase for authentication and database management.

Contact a team member to obtain the required Supabase configuration and
environment variables. Create the necessary `.env` files in the frontend
and backend directories.

Do not commit `.env` files, private API keys, or other credentials to GitHub.

### 5. Start the Development Servers

Open two terminal windows from the root directory of the repository.

In the first terminal, start the frontend:

```bash
npm run dev --workspace=frontend
```

In the second terminal, start the backend:

```bash
npm run dev --workspace=backend
```

Both servers must remain running while developing and testing the application.

Open the local URL displayed in the frontend terminal to access StudySync.

### 6. Verify the Setup

Once both servers are running:

- Confirm that the StudySync website loads in your browser.
- Verify that you can create an account or sign in.
- Confirm that the frontend can communicate with the backend.
- Run the automated tests from the repository root:

```bash
npm test
```

The automated tests do not require a Supabase account, database connection,
or environment variables because external services are mocked.

### 7. Development Workflow

See [CONTRIBUTING.md](./CONTRIBUTING.md) for coding standards, branching
conventions, and the pull request process.

See [TESTING.md](./TESTING.md) for additional information about running
and writing tests.

## Continuous integration and deployment

**Live app:** https://3100project.vercel.app/

GitHub Actions runs [`.github/workflows/ci-testing.yml`](./.github/workflows/ci-testing.yml):

- **CI (every push and pull request to `main`):** `npm ci`, then
  `npm run lint` (ESLint for both packages and the Prettier check),
  `npm run build` (both packages) and `npm test`. The tests mock Supabase,
  so CI needs no secrets or database.
- **CD (pushes to `main` only, after CI passes):** deploys the frontend and
  backend to Vercel production with the Vercel CLI. Vercel's own automatic
  deploys from `main` are turned off in `vercel.json`, so code only reaches
  production after it passes CI.

You can run the same checks locally before pushing:

```bash
npm run lint && npm run build && npm test
```

### One-time deployment setup

The deploy job needs three repository secrets, added in GitHub under
**Settings > Secrets and variables > Actions** by someone with access to the
Vercel project:

| Secret              | Where to find it                                  |
| ------------------- | ------------------------------------------------- |
| `VERCEL_TOKEN`      | Vercel **Account Settings > Tokens**: create one  |
| `VERCEL_TEAM_ID`    | Vercel **Team Settings > General**: Team ID       |
| `VERCEL_PROJECT_ID` | Vercel project **Settings > General**: Project ID |

The app's Supabase environment variables stay in the Vercel project's
settings, as before.
