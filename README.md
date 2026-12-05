# AppDock

[Open the public AppDock website](https://damayanti-technologies.github.io/pixel-app-builder/) · [Google Play publishing preparation](docs/publishing.md)

The public website includes the product tour and an interactive store listing preview. Run the customer API, Firebase services and Android workers for the authenticated dashboard and builds.


AppDock is Pixel & Potential’s website-to-Android platform, developed under Damayanti Technologies, a division of Damayanti Crest. Stage 1 provides a runnable foundation with a responsive overview, searchable architecture reference, live API status, and a fallback route.

## Stage 6 quality control

Every new completed build queues independent website, Android artifact and security checks. Customers can open the quality report and retest an available artifact from build details. See the [QA operations guide](docs/quality-control.md) and [Stage 6 verification results](docs/stage-6-verification.md).

## Stage 5 Android builds

Customers can request a signed APK or Android App Bundle from a saved application. The coordinator, private artifact downloads and separate Linux worker are documented in the [build operations guide](docs/android-builds.md). See the [Stage 5 verification report](docs/stage-5-verification.md) for the tested release files and deployment status.

## Stage 4 application editor

Authenticated customers can create, preview, save, edit and delete app configurations. See [editor setup, data model and verification](docs/application-editor.md) for Storage requirements, local emulator commands, and preview limitations.

## Stage 3 customer accounts

/login, /signup and /forgot-password use Firebase Authentication. /dashboard provides protected customer pages for applications, history, account settings, and support. With Firebase disabled, the public site remains usable and account forms show a configuration notice. See [customer setup and verification](docs/customer-setup.md) for live setup, emulator commands, the API contract, and authorization details.

## Stage 2 public website

The public homepage is at /. Its feature catalog, four-step workflow, illustrative builder, pricing, FAQ, about, and contact sections have shareable anchors. The navigation destinations also accept direct paths such as /features and /pricing. The original overview now lives at /workspace. /architecture, /status, and /api/health retain their existing paths.

The public UI is under apps/web/src/site. Edit content.ts for pricing assumptions, feature descriptions, FAQs, and verified contact information. Builder.tsx renders the two concept illustrations using HTML, CSS, and a locally optimized mountain photo from [Unsplash](https://images.unsplash.com/photo-1464822759023-fed622ff2c3b). The demo does not operate on visitor websites. The enquiry form checks a local draft, clears its status on edits, and does not persist or send personal information. Its prepareEnquiry function normalizes the fields for a future integration.

Privacy and terms pages describe their pending status. Pricing is provisional. Android generation is available on worker-enabled deployments. Payment collection and enquiry delivery are pending.

To verify the public site, run npm run dev, open the homepage, and follow both hero links. On a narrow viewport, open the menu, select FAQ, and toggle a question with Enter. Open Contact, attempt an empty submission, and then check a complete draft. Refresh a direct URL such as /signup or /features. Verify each route renders with the expected content.

## Run locally

Use Node.js 24 LTS and npm. From the project root:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Open http://localhost:4000/api/health directly to verify the backend. Local development uses environment defaults and runs without Firebase credentials. Ctrl+C stops both processes.

| Command | Purpose |
| --- | --- |
| npm run dev -w @appdock/api | Run the API with file watching |
| npm run dev -w @appdock/web | Start Vite |
| npm run typecheck | Validate the API, client and shared contracts |
| npm test | Run offline configuration and HTTP integration tests |
| npm run build | Type-check and compile the API and frontend |
| npm start | Start the compiled backend after building |
| npm run preview | Serve the built client locally after building. Run alongside npm start with development servers stopped |

## Architecture and files

- **apps/web** contains the React and TypeScript client. Vite builds static assets. React Router handles routes. CSS tokens, local DM Sans, and Lucide icons keep the interface consistent. The src/components directory contains reusable controls and navigation. The src/lib directory owns the health API call and optional Firebase client.
- **apps/api** contains the Express and TypeScript service. Under src, server.ts handles startup, app.ts handles HTTP routing and errors, config.ts validates the environment with Zod, and firebase.ts provides trusted Auth, Firestore, and Storage handles. Helmet sets API security headers. CORS allows the configured web origin. Request logs contain an ID, method and status.
- **packages/contracts** defines API response and future document types. Clients import types only.
- **infra/firebase** contains deny-by-default Firestore and Storage client rules. firebase.json maps the rules files.
- **tests** contains configuration and API integration tests. **docs/data-model.md** describes collection ownership and future access patterns.
- The root npm manifest and lockfile manage the workspaces. Each app has its own TypeScript configuration and environment example. tsconfig.base.json supplies shared compiler settings.

The browser requests /api/health from its own origin. During development Vite proxies /api to Express. On deployment, serve apps/web/dist over HTTPS, route /api to the compiled API, and rewrite other client routes to index.html. Configure browser-facing security headers at the static host.

Customer authentication uses Firebase Auth ID tokens verified by the API before owner-scoped operations. Privileged writes use the Admin SDK, which bypasses client security rules. The customer API checks the authenticated UID and active account status.

The customer API validates a saved project and enqueues an immutable build snapshot in Firestore. A separate Linux worker leases the job, generates a native WebView project, compiles offline and signs it with the application's release key. The API streams verified artifacts to their owner for seven days. See [Android build setup and operations](docs/android-builds.md).

## Configuration

Copy apps/api/.env.example to apps/api/.env and apps/web/.env.example to apps/web/.env for overrides. Production should inject API values at runtime and provide public web settings at build time. Restart after changes and rebuild static assets after changing web settings.

| API variable | Meaning |
| --- | --- |
| PORT | Listener, default 4000 |
| WEB_ORIGIN | Exact allowed browser origin, default http://localhost:3000 |
| FIREBASE_ENABLED | Set true to require Admin SDK startup |
| FIREBASE_PROJECT_ID | Firebase project ID |
| FIREBASE_STORAGE_BUCKET | Actual bucket name from the Firebase console, without gs:// |
| GOOGLE_APPLICATION_CREDENTIALS | Optional external credential file path for local Application Default Credentials (ADC). Prefer an attached service identity in hosted environments |

| Web variable | Meaning |
| --- | --- |
| API_PROXY_TARGET | Vite dev and preview proxy destination, default http://127.0.0.1:4000 |
| VITE_FIREBASE_ENABLED | Set true to initialize the web SDK |
| VITE_FIREBASE_API_KEY | Firebase web app API key |
| VITE_FIREBASE_AUTH_DOMAIN | Firebase web app authDomain |
| VITE_FIREBASE_PROJECT_ID | Firebase web app projectId |
| VITE_FIREBASE_STORAGE_BUCKET | Firebase web app storageBucket |
| VITE_FIREBASE_APP_ID | Firebase web app appId |

To enable Firebase later:

1. Select your Firebase project and register a web app. Copy the five SDK configuration values from Project settings. Firebase web configuration is public client metadata. Restrict the web API key to intended services and origins. Keep service-account keys, payment secrets and signing material outside the repository and browser environment.
2. Provision Firestore and the intended Storage bucket. For a new, dedicated AppDock project, review and deploy the supplied rules with the Firebase CLI using `firebase deploy --only firestore:rules,storage --project YOUR_PROJECT_ID`. The rules restrict profile access to the owner and deny client operations on other collections. Deploying replaces existing rules.
3. Set the API project and bucket values. Supply ADC via an attached service account or a separately managed credential file. Grant only the permissions required by the operations you enable.
4. Enable the two Firebase flags and restart. The API checks configuration and obtains an ADC access token before listening. The browser validates required settings before constructing its SDK handles. Initialization does not verify Firestore or bucket permissions. Service access and Auth flows require separate verification against your project.

## Verify Stage 1

Run npm run build and npm test. Start the two services. GET /api/health returns HTTP 200 with service appdock-api and Firebase mode disabled by default. GET /api/health?extra=1 returns 400. An unknown API path returns 404. Errors use an ok/error envelope and omit stack traces.

Open the overview, follow a module card, search the architecture reference, navigate to System status and refresh. Try an unknown frontend route and return to overview. Stop the backend in split-server mode to check error handling, then restart it and refresh. Mobile navigation remains available above the content.

In a separate terminal run `FIREBASE_ENABLED=true npm start` after building with the other Firebase settings unset. Startup should exit with configuration field names. With project and bucket configured but invalid ADC, startup should exit with a generic initialization error. A web build enabled without all five public settings shows a setup error.

## Current limitations

Android builds require an explicitly configured worker. Payments and publishing automation are pending. Health reports API availability and local Admin SDK initialization mode. Firebase provisioning, rule deployment, live service permissions, hosting and future-stage functionality are pending.

## GitHub Pages

Run `npm ci` and `npm run build:pages` from the repository root. The public frontend is generated in `apps/web/dist`. The Pages source is the root of the `gh-pages` branch. Publish the contents of the built directory, including `.nojekyll`, to that branch.
