[![CC BY-NC-SA 4.0][cc-by-nc-sa-shield]][cc-by-nc-sa]

![https://welearn-demo.learningplanetinstitute.org](https://welearn-demo.learningplanetinstitute.org/assets/logo-fdaefaa7.png)

## About Us

This repository is maintained by the Learning Planet Institute, a global NGO dedicated to transforming education through innovative, collaborative, and inclusive approaches. It fosters the development of sustainable learning ecosystems, promotes lifelong learning, and empowers individuals and communities to actively contribute to solving global challenges. The institute connects diverse stakeholders to create a more equitable and impactful educational future.

# WELEARN CLIENT

WeLearn is a web app designed for university and undergraduate teachers to facilitate the integration of Sustainable Development Goals (SDGs) into their courses. The app provides a chat interface powered by a language model that assists in creating course content with verified, SDG-related information. It ensures that all resources used in course creation are reliable and accurate, empowering educators to teach about the SDGs effectively.

## Table of Contents

- [Introduction](#introduction)
- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Usage](#usage)
- [Development](#development)
- [Contact](#contact)
- [License](#license)

## Introduction

This project is built with Vue 3 and TypeScript and serves as an SDG expert to help teachers and students incorporate SDGs into their classes. It is only a frontend: all data and language model calls go through the [WeLearn API](https://github.com/CyberCRI/WeLearn-api). While it is open-source, please note that **this project is not open to contributions** at the moment.

## Features

- **Chat**: Teachers ask questions and get answers built from a database of verified sources, through the WeLearn API (language model + vector similarity search). Results can be filtered by SDG or by source, and cited sources can be bookmarked.
- **Syllabus**: A step-by-step assistant that turns a teacher's own course files (PDF, TXT or DOCX) into a syllabus enriched with SDG-related resources. Teachers review the summaries, pick resources, edit the syllabus and download it as a Word document. On dev and staging (`syllabusV2` flag), teachers can also start from an existing course and get sustainability additions to it.
- **Learn**: A hub of short learning modules. The discipline module (formerly Microlearning) shows how a subject connects to sustainability and how to bring it into class; the foundations and frameworks modules are on dev and staging only.
- **Search**: Similarity-based search across the database of verified sources, with detection of the SDGs a text relates to.
- **Bookmarks**: A central place to view and manage the documents saved from the search or chat features, with a bibliography export.
- **Accounts**: Keycloak login and sign-up. Guests can use the tools within daily limits; bookmarks need an account.

Where each feature is on (dev, staging, test, prod) is listed in [docs/features.md](docs/features.md), generated from `src/featureEnvironments.json`.

## Requirements

To run this project locally, you'll need:

- **Node.js 24** (the version in `.nvmrc`, used by CI and the Docker image). You can download it from [nodejs.org](https://nodejs.org/), or run `nvm use` in the project folder.
- **Yarn 1.22.x or later**. Install it globally with:

```bash
npm install -g yarn
```

## Installation

To install and run this project locally, follow these steps:

1. Clone the repository (the `devops-toolbox/` submodule is only used to build the Docker image, you don't need it to run the app locally):

```bash
git clone https://github.com/CyberCRI/WeLearn-client.git
```

2. Navigate into the project directory:

```bash
cd WeLearn-client
```

3. Copy `.env.test` (the dummy values used by the tests) to `.env.local`, then fill in the real values:

```bash
cp .env.test .env.local
```

| Variable                                                              | Purpose                                                                                  |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `VITE_API_BASE`, `VITE_API_VERSION`                                   | URL and version of the WeLearn API                                                       |
| `VITE_WL_API_KEY`                                                     | API key sent with every request                                                          |
| `VITE_ENVIRONMENT`                                                    | `dev`, `staging`, `test` or `prod`. Picks the feature flags: login is off only in `test` |
| `VITE_KEYCLOAK_URL`, `VITE_KEYCLOAK_REALM`, `VITE_KEYCLOAK_CLIENT_ID` | Keycloak authentication                                                                  |
| `VITE_MIXPANEL_TOKEN`                                                 | Analytics token. Optional, analytics stay off without it                                 |

4. Install dependencies using Yarn (this also enables the git pre-push hook, see [Development](#development)):

```bash
yarn install
```

5. Run the development server:

```bash
yarn dev
```

## Usage

After setting up the project locally, open `http://localhost:5173/` in your browser.

### API Dependency

This project relies on a REST API that handles all interactions with the database and the large language model (LLM) service. **Certain features of the application will only function correctly if the API is up and running.**

If you're encountering issues with features not working or receiving errors, it's possible that the API is down or unreachable. You can find instructions for setting up the API in the [API repository](https://github.com/CyberCRI/WeLearn-api).

Ensure that you have the API running locally or connected to a live instance for full functionality. The app communicates with the API to fetch data and interact with the LLM service, so both need to be operational for a complete experience.

### Project structure

The project follows a standard Vue 3 application structure:

- **`src/`**: All the source code of the web application.
  - `src/views/`: One view per page of the app.
  - `src/layouts/`: The app shell (header, nav, footer) and page templates.
  - `src/features/<feature>/`: The code of one feature (components, stores, composables, utils), named like the API's features; `syllabus/` is the `/tutor` page.
  - `src/api/`: One module per API router.
  - `src/components/`: Shared Vue components (`icons/`, `modals/`, ...).
  - `src/stores/`: Shared Pinia stores.
  - `src/learn/`: The Learn hub's module list, progress and module structures.
  - `src/composables/`: Shared composition functions.
  - `src/utils/`: Storage and other shared utilities.
  - `src/localisation/`: English and French translations.
  - `src/types/`: Shared TypeScript types. `src/types/generated/` is generated from the API contract, see below.
- **Unit tests** live in `__tests__/` folders next to the code they test. `tests/` only holds the global test setup.
- **`e2e/`**: End-to-end tests powered by Playwright. API calls are mocked in `e2e/base.ts`.

## Development

| Command              | What it does                                             |
| -------------------- | -------------------------------------------------------- |
| `yarn dev`           | Start the development server                             |
| `yarn dev:prod-api`  | Start the development server against the production API  |
| `yarn build`         | Type-check and build for production                      |
| `yarn test:unit`     | Run the unit tests (Vitest) in watch mode                |
| `yarn test:coverage` | Run the unit tests once with coverage                    |
| `yarn test:e2e`      | Run the end-to-end tests (Playwright)                    |
| `yarn lint`          | Lint and fix the code (ESLint)                           |
| `yarn format`        | Format the code (Prettier)                               |
| `yarn type-check`    | Check types (vue-tsc)                                    |
| `yarn gen:api`       | Regenerate the API types from WeLearn-api's OpenAPI file |
| `yarn docs:features` | Regenerate `docs/features.md` from the feature flags     |

See `package.json` for the full list of scripts.

### Running against the production API

Production CORS only allows the production front-end origins, never `localhost`. To test the local app against prod, `yarn dev:prod-api` sends the API calls through a Vite proxy (`vite.config.ts`). The browser only talks to `localhost:5173`, and Vite forwards `/prod-api/*` to `https://api.welearn.k8s.lp-i.org`.

1. Create `.env.prodapi.local`. It is ignored by git and overrides `.env.local` in this mode:

   ```bash
   VITE_API_BASE=/prod-api
   VITE_WL_API_KEY=<production API key>
   ```

2. Run `yarn dev:prod-api` and open `http://localhost:5173/`.

Things to know:

- **This is real production data.** A sign-up creates a real account and sends a real email, chat and tutor calls cost LLM credits, and bookmarks are written to the production database.
- **Use guest mode.** Logging in only works if the production Keycloak client allows `http://localhost:5173` as a redirect URI.
- **The dev API is still the default.** Use it for day-to-day work, because it allows `localhost` directly.

### API types

The types in `src/types/generated/` are generated from the `openapi.json` file of the [WeLearn API](https://github.com/CyberCRI/WeLearn-api) by `yarn gen:api`. Don't edit them by hand. Set `OPENAPI_SCHEMA=<path or url>` to generate them from a local file or another branch. CI fails if the committed types don't match the API's `main` branch.

### Pre-push hook

`yarn install` enables a git pre-push hook (`.githooks/pre-push`) that runs the same checks as CI before every push: lint, format, type check, unit tests with coverage, the feature flags doc check and the API contract check. End-to-end tests are left to CI. It also refuses to push:

- to `main`;
- when there are uncommitted or untracked files, because the checks run on the working tree.

To skip the hook once, use `git push --no-verify`.

### Code conventions

The coding rules are in [CLAUDE.md](CLAUDE.md). It is written for AI agents, but the rules apply to everyone: formatting, naming, reusing components, API calls and types, stores, translations, styling and tests. Prettier and ESLint enforce the formatting and part of the rules. The rest is checked in review.

### Git workflow

- Never commit or push to `main`. Work on a branch and open a pull request, it reaches `main` through a squash merge.
- Name branches `<type>_<short-description>`, with the description in kebab-case, for example `feat_bookmark-collections` or `fix_ui-filters-chat-nav`.
- Write commit messages and PR titles as [Conventional Commits](https://www.conventionalcommits.org/): `<type>(<scope>): <summary>`, for example `feat(microlearning): adds form data collection`. The scope is optional and names the feature or area (`chat`, `tutor`, `ui`, `ci`, ...). The PR title becomes the commit on `main`.
- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `build`, `ci`.
- Fill in the [pull request template](.github/PULL_REQUEST_TEMPLATE.md).

### Releasing

Releases are made with [release-please](https://github.com/googleapis/release-please) (`.github/workflows/release-please.yml`, config in `release-please-config.json`). Each image is built once, on `main`, and the image tested on staging is the one that goes to prod.

1. **Release PR.** After each merge to `main`, release-please updates one open PR, `chore(main): release X.Y.Z`. It holds the next version and its `CHANGELOG.md` entry, both worked out from the commit types since the last release: `fix` gives a patch version, `feat` a minor one, and a breaking change (`feat!:`) a minor one too while the version is below 1.0. The PR titles become the changelog, so write them for a reader.
2. **Release.** Merging that PR is the release. release-please tags the merge commit `vX.Y.Z` and publishes the GitHub release, then `release.yml` adds the "Features by environment" section. The merge commit's `main` build reports `vX.Y.Z` in `/version.json`. Once its image is pushed, CI moves the `staging_deploy` tag onto it, and Argo CD deploys it to staging. Dev keeps following `main`. Staging only moves on a release, so merges to `main` during QA don't change it.
3. **QA on staging,** on that build. If something has to be fixed, merge the fix: the release PR then offers the next patch version, and merging it moves staging to that one. Release tags never move.
4. **Prod.** Run **Actions > Deploy to prod > Run workflow** with the tag (`v0.11.0`). `.github/workflows/deploy-prod.yml` checks that the tag's commit is on `main` and that its `main` CI passed (and warns when it isn't the release on staging), adds the `vX.Y.Z_deploy` and `vX.Y.Z` tags to that commit's image without building it again, then creates the `vX.Y.Z_deploy` git tag. Argo CD deploys it. Running it with an older tag rolls prod back to that release.

`package.json` keeps version `0.0.0`: the version lives in `.release-please-manifest.json`, which only release-please changes. Also leave `appVersion` in `k8s/welearn-client/Chart.yaml` alone: it ends up in the Deployment's selector, which Kubernetes refuses to change, so a bump breaks the Argo CD sync.

### Which version is deployed

Each environment serves `/version.json`, written when the Docker image is built:

```bash
curl https://welearn.k8s.lp-i.dev/version.json # dev
curl https://welearn.k8s.lp-i.xyz/version.json # staging
curl https://welearn-demo.learningplanetinstitute.org/version.json # prod
```

- `version`: the release (`v0.11.0`) for the image of the commit that merged a release PR; otherwise the commit SHA.
- `commit`: always the commit SHA the image was built from.
- A local `docker build` without build-args gives `dev` / `unknown`.

## Contact

If you have any questions or need further information, feel free to reach out at:

Email: welearn@learningplanetinstitute.org

## License

This work is licensed under a
[Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License][cc-by-nc-sa].

[![CC BY-NC-SA 4.0][cc-by-nc-sa-image]][cc-by-nc-sa]

[cc-by-nc-sa]: http://creativecommons.org/licenses/by-nc-sa/4.0/
[cc-by-nc-sa-image]: https://licensebuttons.net/l/by-nc-sa/4.0/88x31.png
[cc-by-nc-sa-shield]: https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey.svg
