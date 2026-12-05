# Customer accounts and dashboard

## Connect a real Firebase project

1. Register a Firebase web app and enable **Authentication → Sign-in method → Email/Password**. Set a password policy of at least eight characters, configure authorized domains, enable email enumeration protection, and check the password reset email template, sender, and action URL.
2. Provision the default Firestore database. Copy apps/web/.env.example to apps/web/.env and apps/api/.env.example to apps/api/.env. Both sides must use the same project. Enable VITE_FIREBASE_ENABLED and FIREBASE_ENABLED. Supply the five VITE_FIREBASE_* SDK settings from the web app registration, plus FIREBASE_PROJECT_ID and FIREBASE_STORAGE_BUCKET on the API. Use the configured bucket name. The Stage 4 editor uses this bucket for application artwork.
3. Supply API-side Application Default Credentials. Prefer an attached service account. A local credential file, if necessary, stays outside the project and is referenced by GOOGLE_APPLICATION_CREDENTIALS. The service identity needs Firestore read/write access and permission to look up Firebase Auth users for revocation checks. Configure WEB_ORIGIN for the frontend. Route /api to Express and serve the frontend over HTTPS. Leave emulator variables unset for live deployments.
4. Review infra/firebase/firestore.rules, then deploy with `firebase deploy --only firestore:rules --project YOUR_PROJECT_ID`. The command replaces the chosen project's active rules. The existing Storage rules remain deny-by-default.
5. Run npm ci, npm run build and npm test. For development run npm run dev. For the production bundle, run npm start for the compiled API and serve apps/web/dist as described in the README. Public Vite settings are incorporated at build time.
6. Open /signup, create a test customer, and inspect users/{uid} in Firestore. Use /dashboard/settings to change the name, refresh, log out, and request a reset. Check the mailbox and sign in with the new password. Finalize the Terms and Privacy pages before asking production customers to accept them.

## Verify with local emulators

Use Node 24, Java 21 and the Firebase CLI. The following are local example values. From the project root, after npm ci, run each command in a separate terminal:

```sh
npx firebase-tools@14.26.0 emulators:start --only auth,firestore,storage --project demo-appdock
```

```sh
NODE_ENV=development PORT=4013 FIREBASE_ENABLED=true \
FIREBASE_PROJECT_ID=demo-appdock FIREBASE_STORAGE_BUCKET=demo-appdock.appspot.com \
FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8180 \
npm run dev -w @appdock/api
```

```sh
API_PROXY_TARGET=http://127.0.0.1:4013 VITE_FIREBASE_ENABLED=true \
VITE_FIREBASE_PROJECT_ID=demo-appdock VITE_FIREBASE_API_KEY=demo-key \
VITE_FIREBASE_AUTH_DOMAIN=demo-appdock.firebaseapp.com VITE_FIREBASE_APP_ID=demo-app \
VITE_FIREBASE_STORAGE_BUCKET=demo-appdock.appspot.com VITE_AUTH_EMULATOR_URL=http://127.0.0.1:9099 \
npm run dev -w @appdock/web
```

Open http://localhost:3000. The Auth emulator prints reset links locally. It does not send email. The local test runner `node --import tsx --test tests/customer.emulator.ts` creates disposable users and records in demo-appdock and checks API ownership, rules and field restrictions. Stop the emulators to discard test data.

## Session and access model

Firebase Auth manages local browser persistence, password credentials, token refresh, and password resets. Dashboard routes wait for auth restoration. Every customer API request sends a Firebase ID token. Express verifies it with revocation checks and derives the UID from the verified token. Private responses disable caching. Protected UI alone grants no data access.

- GET /api/customer/profile returns the caller's profile or null for a newly registered user. PUT accepts only a full name and affirmative policy acceptance. A Firestore transaction creates the document once. After interrupted registration, a signed-in user can safely finish setup. PATCH accepts only fullName.
- Profiles use users/{uid} with uid, fullName, email, accountStatus, createdAt, updatedAt and termsAcceptedAt. Timestamps and account status are server-managed. Firestore rules permit an owner to get their profile. Direct updates by an active owner can change a validated name and set updatedAt to the request time. Client lists, creates, deletes, status changes, and reads of another user's profile are denied.
- GET /api/customer/activity checks for an active profile, queries applications by verified ownerId and reads builds by those application IDs. The browser receives display fields only. Active projects counts non-archived applications. Completed builds counts succeeded records. Weekly activity counts the latest update of each project and build creation records in the last seven days. An API failure offers retry and does not display zero counts.
- The dashboard has overview, searchable applications, history, settings, and help routes. The new application route opens the Stage 4 editor. Account deletion is reserved for a future backend flow requiring recent authentication, authorization, and a defined data retention policy.

The emulator tests cover the SDK and rules locally. Live credentials, deployed rules, IAM, hosted session behavior, and email delivery must be verified in the intended Firebase project. Build and project reads currently return the owner's full display dataset. Add pagination as usage grows.
