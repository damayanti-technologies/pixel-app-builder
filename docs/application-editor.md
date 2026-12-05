# Application customization

## Run and verify

Follow docs/customer-setup.md to configure Firebase Authentication and Cloud Firestore. Provision the Firebase Storage bucket named by FIREBASE_STORAGE_BUCKET. Grant the API service account object create, read, list and delete permissions on that bucket. Keep bucket IAM private and public access disabled. Review and deploy both client rules with `firebase deploy --only firestore:rules,storage --project YOUR_PROJECT_ID`. Direct client access to projects, reservations and assets is denied. Express uses verified Firebase ID tokens and checks active account status and project ownership.

For local development, start the official emulators with `npx firebase-tools@14.26.0 emulators:start --only auth,firestore,storage --project demo-appdock`. Include `FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199` in the API environment from the customer setup guide. The web app uses the existing API proxy for uploads and reads. No additional public web key is needed. Use Node 24 and npm ci.

1. Sign in and open Create New Application. Enter a public URL and optionally inspect its metadata.
2. Supply the app name and package identifier. Choose colors, icons, splash layout, navigation and WebView preferences. Use the phone controls to switch between the splash and website views.
3. Save a draft after entering a valid URL, or complete the six steps and save the configuration. Drafts retain valid partial details. Back and Continue preserve the current edits in memory. Navigating away warns about unsaved changes. Browser refresh prompts depend on browser behavior.
4. In My Applications, view details, continue a draft or edit a saved configuration. Deletion is available in details and requires confirmation.
5. Run npm run build and npm test. With the local test API on port 4013 and the three emulators running, run `node --import tsx --test tests/customer.emulator.ts tests/projects.emulator.ts`. These tests use disposable demo records. For a production build configure the web environment first and route /api to the compiled Express service.

## Data and concurrency

applications/{id} retains the Stage 3 ownerId, name, websiteUrl, packageId, status and timestamp fields. configuration holds the normalized website, details, five theme colors, splash options and WebView choices. iconPath and splashPath point to private Storage objects. The API derives ownerId from the authenticated UID. New and edited records use server timestamps. Draft and Configuration Saved are configuration statuses. The editor creates no build records.

A Firestore transaction reserves each nonempty package ID in packageIdentifiers/{packageId} and checks earlier application records. Changing a package or deleting the app releases its reservation. The editor submits a revision number on each write. If another tab has saved, reopen the project and reapply your changes.

Images travel through the API as bounded PNG data. Each file is limited to 2 MiB and 16 megapixels. The server validates PNG framing, decodes it with sharp, strips metadata and re-encodes it. It downscales icons to fit 512 × 512 and splash artwork to fit 1536 × 1536. Storage keys use customers/{uid}/applications/{id}/{slot}/{random}.png. No public download token is created. The API serves images only after verifying both identity and project ownership.

New image objects are written before committing their references. Replaced objects are cleaned up after commit. Deletion marks a project as Deleting, removes its entire owned Storage prefix, then transactionally removes the document and releases the package. A failed deletion can be retried from details. A private deletedApplications marker prevents delayed saves from recreating a deleted ID. An interrupted upload or failed replacement cleanup can leave unreferenced private objects until the project prefix is deleted.

## Metadata and preview limits

The inspector accepts HTTP(S) domain URLs on standard ports without credentials. It resolves IPv4 addresses, checks all returned IPv4 addresses against non-public ranges, and pins the chosen address while preserving TLS hostname verification. Every redirect goes through the same checks. Requests use a bounded redirect count, a shared deadline, and a 128 KiB HTML cap. No site credentials, cookies or arbitrary request headers are forwarded. Only metadata text and validated icon URLs are returned. Keep direct public DNS and outbound HTTP(S) available to the API for inspection; proxy-only networks can return an unavailable result.

The website tab offers optional sandboxed embedding after a successful HTTPS inspection when headers allow it. No scripts, same-origin privileges or native bridges are granted. Sites requiring scripts, authentication, IPv6-only access or framing permissions may show only a summary. An external link is available for successfully inspected sites. The browser preview illustrates configuration; device behavior and binary generation belong to Stage 5.
