# CLAUDE.md

# Project: WeLearn client

WeLearn client: a Vue 3 + TypeScript SPA that helps university teachers bring sustainability / SDG content into their courses. It is only a frontend. All data and LLM calls go through the [WeLearn API](https://github.com/CyberCRI/WeLearn-api), so most features do nothing useful unless an API is reachable at `VITE_API_BASE`.

## Agent rules

These rules are strict and apply to every agent and subagent working in this repo.

- **Never install, add, remove or upgrade a package without the human confirming it first.** This covers `yarn add`, `yarn remove`, `yarn upgrade`, `npm install <pkg>`, `npx playwright install`, and editing dependency versions in `package.json` or `yarn.lock`. Say which package and version you want and why, then wait for a yes. Running `yarn install` to restore the existing lockfile is fine.
- **Never change the learn module text without the human confirming it first.** This is `src/localisation/learn/content/` (foundations, frameworks and discipline, in every language): it is written with the researchers. Say which text you want to change and why, then wait for a yes.
- **Never commit to `main`, and never push to it.** Work on a feature branch; if you are on `main`, create a branch before your first commit. Changes reach `main` only through a PR.
- The hooks in `.claude/hooks/` (wired in `.claude/settings.json`, they need `jq`) enforce these rules and the "never edit" ones below. They also run prettier on each file you edit in `src/`. If a hook blocks you, ask the human. Don't work around it.

## Commands

Use **yarn**, not npm (`yarn.lock` is the lockfile).

```bash
yarn dev            # vite --mode dev  → http://localhost:5173 (reads .env.local / .env.dev)
yarn dev:prod-api   # same, but API calls go through the vite proxy to the prod API (needs .env.prodapi.local, see README)
yarn test:unit      # vitest (jsdom), watch mode; add `--run` for a single pass
yarn test:unit --run src/utils/__tests__/progress.spec.ts   # one file
yarn test:coverage  # single pass + v8 coverage, fails under the floors in vitest.config.ts (html report in coverage/)
yarn test:e2e       # playwright; builds once (e2e/build.mjs), copies it to dist/e2e-test and dist/e2e-dev with
                    # their environment filled in, and serves each with `vite preview`. API calls are mocked
                    # (E2E_DEV_SERVER=1 uses the dev server instead, for quick local iterations)
yarn lint           # eslint --fix
yarn format         # prettier --write src/
yarn type-check     # vue-tsc
yarn gen:api        # regenerate src/types/generated from WeLearn-api's openapi.json
yarn docs:features  # write docs/features.md (feature flags by environment) from src/featureEnvironments.json
yarn build          # type-check + vite build
```

CI (`.github/workflows/ci.yml`) runs `yarn lint:check`, `yarn format:check`, `yarn type-check`, `yarn test:coverage`, the API contract check and Playwright, all in the `lint-and-test` job, on the Node version in `.nvmrc` (also used by the `Dockerfile`; change both together). Each check runs even when an earlier one fails. A non-blocking `yarn audit` of the production dependencies runs last. The `build-docker` job builds the image on every push once `lint-and-test` passes, but only pushes it, and `tag-deploy` only creates the `<ref>_deploy` tag, for `main`, manual runs and branches whose open PR has the `preview` label (`.github/workflows/preview.yml` runs the build when the label is added and deletes the deploy tag when it is removed or the PR closes). Tags start no CI run. Releases come from release-please (`.github/workflows/release-please.yml`): merging its release PR tags `vX.Y.Z`, the `main` build of that commit reads the version from `.release-please-manifest.json` and moves the `staging_deploy` tag (followed by staging) onto it, and `.github/workflows/deploy-prod.yml` (run by hand) sends that same image to prod by creating `vX.Y.Z_deploy`. Never edit the manifest or `CHANGELOG.md` by hand, and never bump `appVersion` in `k8s/welearn-client/Chart.yaml` (it is in the Deployment selector, so the Argo CD sync fails). See "Releasing" in the README. `.github/workflows/pr-title.yml` fails a PR whose title is not a Conventional Commit. The `.githooks/pre-push` hook runs the same checks except Playwright before every push (enabled by `yarn install` through the `prepare` script; skip once with `git push --no-verify`). It also refuses pushes to `main` and uncommitted or untracked files. Before you say a change is done, run lint, `format:check` and `test:coverage`. If you add tests, raise the coverage floors in `vitest.config.ts` to just under the new values.

## Stack

- Vue 3 `<script setup lang="ts">` everywhere. No Options API.
- Pinia **setup stores** (`defineStore('name', () => { ... return {...} })`).
- vue-router 4, vue-i18n 11 (`legacy: false`), axios, keycloak-js.
- Styling: **Bulma 1.0** (npm `bulma`, imported first in `src/main.ts` so `base.css` can override its variables; no CDN, which would give the visitor's IP to a third party) plus design tokens in `src/assets/base.css` (`--neutral-*`, `--lpi-*`, `--primary-*`). Use Bulma classes and those CSS variables. Don't add hard-coded colors or a new CSS framework. Component styles are `<style scoped>`.
- Title/subtitle spacing: one app-wide rule in `src/assets/base.css` spaces a `.title` and the `.subtitle` right under it. Don't add `mt-*`/`mb-*` helpers, `is-spaced` or scoped margins to that pair, and don't put the pair in a container whose `gap` would split it.
- Path alias: `@/` → `src/`.
- Prettier: 2 spaces, single quotes, `printWidth: 100`, no trailing commas.

## Layout

```
src/
  main.ts            # creates the app, then waits for authStore.init() (Keycloak) before mounting
  App.vue            # layout + boot calls: user/session first, then latest chat thread, guest quota, sources, corpus info, bookmarks, account access
  router/index.ts    # routes + auth guard + query-param carry-over
  views/             # one per route: assembles the features' components
  layouts/           # app shell and page templates: AppLayout, AppHeader, nav/, FooterComponent, ColumnTemplate, AuthPageLayout
  features/          # one folder per feature, named like the API's src/app/<feature>, each with components/, stores/,
                     # composables/, utils/ and their __tests__/:
                     #   user/      stores auth, user, accountAccess, guestQuota, consent, bookmarks; modals/, consent banner
                     #   search/    stores search, filters, sources; filters, sources list, document cards, dropdowns/
                     #   chat/      stores chat, chatHistory; the chat components, history panel, citation cards
                     #   syllabus/  the /tutor page (tutor is being renamed syllabus): stores tutor (wizard), course,
                     #              connections, courseDraft, syllabusEval; md-to-docx
                     #   learn/     the Learn hub: moduleList.ts, progress.ts, modules/<id>.ts (structure), components
                     #              (steps/, discipline/), useDisciplineModule (screen state machine), useOpenAll
  api/               # one file per API router (chat = /qna, search, syllabus = /tutor, user, metric, bibliography),
                     # on top of http.ts (axios instance, auth headers) and requests.ts (baseGetAxios..., fetchStream)
  components/        # shared UI (buttons, modals, pills, inputs, ProgressBar, icons/); evaluation/ = the self-evaluation
                     # screens that Learn and the syllabus both ask (AutoEvaluationStart/End, their questions and scales)
  stores/            # shared stores: featureFlip, metrics
  composables/       # shared: useEvalForms (which self-evaluation forms are done)
  utils/             # shared: storage.ts, apiErrors.ts, analytics.ts, keycloak.ts, citations.ts, markdown.ts, ...
  localisation/      # en.ts / fr.ts (+ authentication/, learn/ sub-namespaces); learn/content/ holds the learn module text, outside vue-i18n
  types/             # shared types; learn/ has the learn modules' (discipline.ts, modules.ts)
e2e/                 # Playwright specs; e2e/base.ts mocks every API route
tests/unit.setup.ts  # global $t mock → returns the key
```

## User flow

1. **Boot:** `main.ts` → `authStore.init()` (Keycloak `check-sso`) → mount. `App.vue` first calls `/user/user_and_session` and waits for it (guests get a session too; it stores `sessionId` in localStorage, and that value is sent as the `X-Session-Id` header, so every later call carries it). Then, in parallel: the latest chat thread, the guest quota (`guestQuota` store) and the privacy choices, the source/corpus lists, the bookmarks (accounts only) and, for a logged-in user, `/user/access` (`accountAccess` store: a Google or email login is limited in time). When the session can't be made (no answer or a 5xx), `ErrorComponent` asks to reload.
2. **Auth:** a route with `meta.requiresAuth` sends a guest to the Keycloak login, or opens the sign-up prompt when it also has `meta.signupPromptReason` (`/bookmarks`). `/register` is the sign-up form: `authStore.register` posts to `/user/signup` and Keycloak emails a link to set the password. Auth is enforced where the `auth` feature flip is on (`auth` in `src/featureEnvironments.json` → `authStore.shouldAuthenticate`): every environment today, the `test` build included. Where it is off, the guard lets everything through.
3. `/` redirects to **`/q-and-a` (Chat)**. The user asks a question with optional SDG/corpus filters (`filters` store). The answer is streamed from `/qna/chat/agent_stream` through `fetchStream`, and `chatStatus` moves through the `CHAT_STATUS` states. Cited sources can be bookmarked.
4. **`/tutor` (Syllabus):** where `syllabusV2` is off (`test`, `prod`), `TutorPage.vue` only shows `ScratchWizard.vue`, a 4-step wizard driven by `tutor` store `step`:

   1. upload files (max 3, 5 MB each; pdf/txt/docx)
   2. summaries
   3. pick resources
   4. edit the syllabus, give feedback, download it as .docx (`features/syllabus/utils/md-to-docx`)

   `ScratchWizard.vue` maps each step to a store action (`stepToAction`). Only one request runs at a time (`AbortController` in `startRequest`). Finished steps fold into a recap.

   The syllabus code is in `src/features/syllabus/` (stores: `tutor` for the wizard, `course`, `connections`, `courseDraft`, `syllabusEval`). Where `syllabusV2` is on (`dev`, `staging`), the page first asks a self-evaluation (`syllabusEval` store, first time only), then the path (`PathChoice.vue`): "from scratch" runs the same wizard, "I have a course" runs `ExistingCourseFlow.vue` (one course file → review the course → sustainability additions → updated syllabus; `course` and `connections` stores). A logged-in teacher can keep a draft of that path in the browser (`courseDraft` store).

5. **`/learn` (Learn / Se former):** a hub of short modules listed in `src/features/learn/moduleList.ts`, each behind its own feature flip (`learnFoundations` and `learnFrameworks` on `dev` and `staging` only, `learnDiscipline` everywhere); the hub lists and numbers only the enabled ones. `foundations` and `frameworks` run in `LearnModule.vue` from typed steps, with progress through `src/features/learn/progress.ts`. Module content stays in the front, in two parts: the structure (`src/features/learn/modules/<id>.ts`: ids, order, answers, the same in every language) and one text file per language (`src/localisation/learn/content/<id>.<lang>.ts`, typed from the structure's ids, not in vue-i18n). `buildModule` merges them, and components only read content through `getModuleContent` / `useModuleContent`. UI labels (buttons, kickers, tags) go in vue-i18n under `learn.module.*` / `learn.discipline.*`, never in the content. `/learn/discipline` (old `/microlearning`, which redirects) is the discipline module: a screen state machine in `useDisciplineModule` (welcome → briefing → self-eval before → trail of steps → self-eval after → complete). Its content follows the same split: `DISCIPLINES` and `buildDiscipline` in `src/features/learn/modules/discipline.ts`, the text in `src/localisation/learn/content/discipline.<lang>.ts`. The self-evaluation answers are sent once each to `/metric/form_data` (`useEvalForms`, which keeps in localStorage which forms are done); the other answers stay in memory.
6. **`/search`:** document similarity search (the query needs >5 words or >50 chars) plus SDG detection (`/search/sdg_classify`: the API calls an external classifier, VU Amsterdam's Aurora, so the browser never does).
7. **`/bookmarks`:** the saved documents, with a bibliography export.
8. Other routes: `/profile` (accounts only), `/mes-choix` (privacy choices, where `analytics` is on), `/about`, `/terms`, `/register` and `/request-university` (reached from the Keycloak login, no header or nav: `meta.hideTemplate`), `/login` (back from the account set-up email), `/etude/:code` (a research study's invitation link, see below) and the hidden `/features`.
9. **Research study invitation (`/etude/:code`):** the page keeps the code in localStorage (`researchInvite` store) and checks it with `GET /user/research-invites/{code}`. A guest is asked to log in (straight through the study's identity provider when it has one), an account of another provider to log out. An eligible account that has not answered gets `ResearchConsentModal` (Accept and Refuse of equal weight), on any page: `App.vue` checks a kept code at each start, after the session. The answer goes to `POST /user/consents` with `invite_code`, then the code is forgotten; an ended study or unknown code is forgotten too, with an info toast.

The nav entries and routes are gated by `featureFlip` store flags (see Conventions).

## Conventions

- **API calls:** every call to the WeLearn API is a function in `src/api/<router>.ts`, the file named after the API router it calls (`api/chat.ts` holds the `/qna` calls, `api/syllabus.ts` the `/tutor` ones). Stores, composables and components import those functions and never write an endpoint path themselves. The functions are built on `src/api/requests.ts` (`baseGetAxios`, `basePostAxios`, `baseDeleteAxios`, `fetchStream` for streaming endpoints) and the `http` axios instance in `src/api/http.ts`, which add the `X-API-Key`, `X-Session-Id` and Bearer token, refresh the token and end the session on a 401 (the auth store registers its logout with `onSessionEnd`: `src/api/` never imports a store). Don't call `fetch`/`axios` directly for the WeLearn API. In tests, mock `@/api/requests` to check the endpoint and body, or mock one function of an API module with `importOriginal` so its other functions stay real.
- **Features:** a file that only one feature uses lives in `src/features/<feature>/`; it moves to the root `components/`, `composables/`, `utils/` or `stores/` (shared) once a second feature needs it. Imports go one way, as in the API: shared ← `api/` ← user ← search ← chat, syllabus ← `views/`, `layouts/`, `App.vue`, `router/`; `learn` stands alone. `no-restricted-imports` in `.eslintrc.cjs` enforces this for `@/` imports (import other folders with `@/`, not `../`). The two known exceptions are marked `ponytail:` in `features/user/stores/user.ts` (`clearUserData` resets every feature) and `stores/metrics.ts` (reads the chat and search stores); fix them rather than adding new ones. A feature never imports a feature of the same level or above (chat never imports syllabus). Import files directly, no `index.ts` that re-exports a folder (it defeats Vite's tree shaking).
- **Store pattern:** async actions live in the store. Track state with `isLoading`, error flags such as `hasXError` / `shouldRetryAction` and an `errorCode` from `error.response.data.detail.code`. Stores expose `$reset()` when they persist state.
- **Analytics:** track product events with `track('Event Name', props)` from `@/utils/analytics`, never by importing `mixpanel-browser` directly. Declare each event and its props in `AnalyticsEvents` (`src/types/index.ts`). Send only counts, lengths, enums and ids, never free text, file content, names or emails. When you add an event, update the Mixpanel section of `public/terms_*.md` if the kind of data changes. The heatmap clicks send the `aria-label` and `title` of the clicked element and its parents: give the class `mp-sensitive` to any element whose label or title holds the user's own text (their name, a file name, a course title or excerpt).
- **Persistence:** use `saveToStorage` / `getFromStorage` / `clearFromStorage` (localStorage) or `saveToSessionStorage` / `getFromSessionStorage` / `clearFromSessionStorage` (sessionStorage, gone when the tab closes) from `utils/storage.ts`, which handle JSON for you. Stores that survive a reload initialize from storage (`ref(getFromStorage('chatSubject') || undefined)`). Keep as little as possible: no chat text in storage, search text only in sessionStorage, and what belongs to a user is cleared on logout or user change (`clearUserData`). A new key must also be listed in the browser-storage part of `public/terms_*.md`.
- **Feature flips:** `src/featureEnvironments.json` lists, for each feature, the environments where it is on, its page and a one-line description. `stores/featureFlip.ts` reads it and resolves it at runtime from `ENVIRONMENT_NAME` (`utils/env.ts`), because one Docker image serves every environment. A new page gets an entry there and `meta.feature` on its route; the router guard then redirects it away where it is off. Remove the entry once the feature is on everywhere (`auth`, `analytics` and `chatHistory` keep theirs for now, on purpose). **A feature on in `prod` must be on in `test` too, and tested there**: the e2e `chromium` project runs against the `test` build, and a unit test in `stores/__tests__/featureFlip.spec.ts` fails when `prod` has a feature `test` lacks. The `chromium-dev` project only runs the specs of features on in dev but not in prod (`DEV_SPECS` in `playwright.config.ts`). `"preview": false` keeps a feature out of `?preview=` (the hidden `/features` page, which lists the flags and previews them, is only on dev and staging that way). After any change, run `yarn docs:features` and commit `docs/features.md`: CI and the pre-push hook fail when it is out of date. When a release is published, `.github/workflows/release.yml` adds the same table to its GitHub release notes.
- **i18n:** every user-facing string goes in **both** `localisation/en.ts` and `localisation/fr.ts`. A unit test (`localisation/__tests__/langs.spec.ts`) fails if their top-level keys differ. In templates use `$t('key')`. In TS use `i18n.global.t`. French is the default locale (`?lang=` or localStorage `language` overrides it).
- **Comments:** comments are short, lowercase and explain _why_. A `// ponytail:` comment marks a deliberate shortcut or trade-off (for example "kept for a future rewrite" or "native checkbox for the visual only"). Read it before "fixing" that code, and use the same tag when you knowingly take a shortcut.
- **Components:** use PascalCase file names. Many shared ones end in `Component.vue` (`ButtonComponent`, `ModalComponent`). Icons are SVG components in `components/icons/`.
- **Reuse existing components:**
  - Before you write any UI, check `src/components/` (including `icons/`), `src/layouts/` and the `components/` of the features for an existing component. Use it rather than creating a new one or writing raw HTML for it in a view.
  - Common ones to reach for:
    - Buttons: `ButtonComponent`, `DeleteButton`, `CloseButton` (the × of modals and panels)
    - Modals: `ModalWrapper`, `ModalComponent`
    - Pills and tags: `PillComponent`, `GenericPillComponent`
    - Form inputs: `CheckboxComponent`, `TextInputComponent`, `TextAreaComponent`
    - Cards: `CardComponent`, `CardSimpleComponent`
    - Feedback: `TooltipComponent`, `ToasterComponent`
    - Loading and errors: `LoadingComponent`, `ErrorComponent`
    - Layout: `ColumnTemplate`
    - Progress: `ProgressBar`, and the self-evaluation screens in `evaluation/`
    - Icons: anything in `icons/`
  - If an existing component is close but not quite right, extend it with a prop or slot without breaking current usages. Don't fork it. If you really must fork, add a `// ponytail:` comment explaining why.
  - Views in `src/views/` should mostly compose components and wire stores. Don't hand-code buttons, modals, inputs or inline SVGs in a page.
  - When a piece of markup is needed in more than one place, or a page section grows large, extract it into a component in `components/` (or in its feature's `components/`, such as `features/syllabus/components/`).
- **Naming:**
  - **PascalCase:** `.vue` files and component imports (`ChatInput.vue`, `import ChatInput from ...`). Also types, interfaces and enums (`ChatMessage`, `TutorSyllabus`, `ScreensEnum`). Use PascalCase tags in templates (`<ChatInput />`).
  - **camelCase:** variables, functions, refs/computeds, store actions, props, emitted events (`selectAll`, `update:courseTitle`), i18n keys (`chatInputPlaceholder`), localStorage keys (`chatThreadId`), Pinia store ids (`'featureFlip'`), and `.ts` files (`chatProcessing.ts`, `urlsUtils.ts`).
  - **Prefixes:** composables are `useXxx` in `composables/useXxx.ts`. Stores are `useXxxStore`. Booleans start with `is` / `has` / `should` (`isLoading`, `hasSearchError`, `shouldRetryAction`). Event handlers are `handleXxx`.
  - **UPPER_SNAKE_CASE:** module-level constants and constant maps (`MAX_FILES`, `RELEVANCE_FACTOR`, `CHAT_STATUS`).
  - **snake_case:** only for API payload/response fields, so they match the backend (`thread_id`, `sdg_filter`, `document_id`). Don't carry it into local variable names.
  - **Legacy names:** some existing names don't follow these rules (`current_disc`). Don't copy them, and don't rename them unless the user asks, because renaming touches imports and snapshots.
- **Typing:** shared domain types (`Document`, `ChatMessage`, `TutorSyllabus`, ...) live in `src/types/index.ts`. Add new ones there. `@typescript-eslint/no-unused-vars` is set to error.
- **API types come from the API contract:**
  - The source of truth is `openapi.json` in WeLearn-api. `yarn gen:api` turns it into `src/types/generated/openapi.ts` (reads `openapi.json` from WeLearn-api `main` on GitHub; set `OPENAPI_SCHEMA=<path or url>` to use a local file or another branch). **Never edit `src/types/generated/`**; regenerate it and commit the result.
  - Never hand-write the shape of an API payload or response. Use the helpers in `src/types/api.ts`: `ApiResponse<'/user/bookmarks'>`, `ApiResponse<'/search/by_document', 'post'>`, `ApiRequestBody<'/bibliography/export_bibliography'>`, `ApiSchema<'CorpusRead'>`. Endpoints are written without the `/api/v1` prefix, as the axios helpers take them.
  - Pass the type to the helper: `baseGetAxios<ApiResponse<'/search/collections'>>('/search/collections')`. Domain types in `src/types/index.ts` alias the generated schemas; refine them only where the API is looser (`// ponytail:`), like `Document.payload.document_details`.
  - The `lint-and-test` CI job regenerates the types from WeLearn-api `main` and fails if they differ, which also blocks the deploy. When the API changes, run `yarn gen:api`, then `yarn type-check` and fix what broke.

## Tests

- Unit tests sit in `__tests__/` next to the code, named `*.spec.ts`. Component tests mount with `@vue/test-utils`, call `setActivePinia(createPinia())` in `beforeEach`, and often use snapshots. Update snapshots on purpose (`-u`) and never blindly.
- `$t` is mocked globally and returns the key, so assertions compare against i18n keys, not text.
- Pure logic in `utils/` and exported helpers (for example `cleanSyllabus` in `features/syllabus/stores/tutor.ts`) should get plain unit tests.
- E2E: extend `test` from `e2e/base.ts`, which mocks the `/user`, `/search`, ... routes. Add mocks there for new endpoints. The `test` build has the features of prod (auth and guest limits included): a test that needs an account uses `test.use({ loggedIn: true })`.
- A unit test of a flag's "off" branch turns it off with `turnFeatureOff` (`src/__tests__/turnFeatureOff.ts`): no environment has the prod features off.

## Environment and deploy

- `.env.local` holds `VITE_API_BASE`, `VITE_API_VERSION`, `VITE_WL_API_KEY`, `VITE_ENVIRONMENT`, `VITE_MIXPANEL_TOKEN`, `VITE_KEYCLOAK_URL/REALM/CLIENT_ID`. **Never commit or print its values.** `.env.test` has dummy values.
- Docker builds with `$DOCKER_INJECT_*` placeholders. `interpolate-variables.sh` swaps them into the built JS when nginx starts. A new `VITE_*` var therefore has to be added to the `Dockerfile` ARGs **and** to the `ci.yml` build-args.
- nginx sends a **Content-Security-Policy** (`security-headers.conf`, included by `welearn.conf`). The API and Keycloak origins are filled in from `VITE_API_BASE` / `VITE_KEYCLOAK_URL` when the container starts, and the container refuses to start if the API base isn't an http(s) url. Any other external origin (a CDN, a tracker, a new API) must be added to that policy, or the browser blocks it once deployed (`yarn dev` sends no CSP, so it only shows up there). Inline scripts are blocked: put scripts in files, as `public/silent-check-sso.js` does.
- `devops-toolbox/` is a git submodule (sops secrets). Don't edit it.
- The project does not accept outside contributions. PRs follow `.github/PULL_REQUEST_TEMPLATE.md` (Description / Why / How / type of change).
- Branches are `<type>_<short-kebab-description>` (`feat_bookmark-collections`). Commit messages and PR titles are Conventional Commits, `<type>(<scope>): <summary>` with type `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `build` or `ci` and an optional scope (`chat`, `tutor`, `ui`, ...). PRs are squash-merged, so the PR title becomes the commit on `main`.

## Gotchas

- Sign-up (`RegisterPage.vue` → `authStore.register` → `/user/signup`): the API answers the same whether or not the email already has an account (no user enumeration), so a success only means "check your email".
- Mixpanel is behind the `analytics` feature flip (`analytics` in `src/featureEnvironments.json`, on in every environment today): where it is off there is no consent banner, no cookie settings link and Mixpanel never starts. When on, it only starts after the user accepts the consent banner (`ConsentBanner.vue`, `consent` store). The banner asks two purposes, audience and replay (replay needs audience, and only starts once Keycloak has cleaned the URL); each choice, a refusal too, is posted to `/user/consents` as proof and kept on the device with the policy version (`PRIVACY_POLICY_VERSION`): a new version asks again. `/mes-choix` (`PrivacyChoicesPage.vue`) changes them, and shows the purpose the API keeps alone (research, only while a workshop collects). Without a token it never starts; the e2e specs refuse the banner first (`e2e/base.ts`) and never let a call reach Mixpanel.
