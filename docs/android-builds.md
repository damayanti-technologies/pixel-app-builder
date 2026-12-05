# Android release builds

## From request to download

In **My Applications**, save the full configuration with an HTTPS website, then select **Generate APK** or **Generate AAB**. The details page shows the build ID, version code, timestamps, progress and signed output checksum. An owner can cancel an active build or request a fresh build after a failure. Each accepted request consumes a version code, including failed attempts. A completed file is downloadable for seven days.

The browser sends only the application ID and format. Express verifies a Firebase ID token, revocation, active account and ownership. A Firestore transaction snapshots the configuration, revision and scoped artwork paths, reserves a version code, and creates a queue ticket. It allows one active request per customer and six accepted requests per hour. Editing and deletion wait until the application has no active build.

A separate Linux process claims the oldest due ticket through the private worker API. The claim includes a lease, validated configuration and available asset slots. A 20-second heartbeat renews the 90-second lease. A poll fails an abandoned lease or a job queued for over an hour. Fencing also rejects late progress or publication after cancellation. Run multiple worker processes for parallelism across customers. Each process handles one job at a time.

The worker reads only leased artwork from the API. It generates a temporary project, runs offline Gradle, signs and verifies the output, then posts it with a SHA-256 digest. The API verifies the lease, length, file header and digest, writes to private Storage and marks the Firestore record complete. Owner-authorized downloads stream through the API with private cache headers. Customer history contains fixed milestone messages. Private diagnostic files record tool exit codes, elapsed times and Gradle task names. No raw tool output is saved.

## Android configuration

| Stage 4 field | Packaged behavior |
| --- | --- |
| Name and package ID | Escaped Android label, validated application ID, server-assigned version code |
| Website | Initial HTTPS URL, same-origin top-level navigation |
| Private icon | Five launcher densities and adaptive icon foreground with primary-color background |
| Splash artwork and settings | Aspect-preserving image, selected background, logo alignment and optional application name. Missing optional uploads use defaults. Missing referenced files fail the build. |
| Theme | Activity and WebView backgrounds, toolbar, progress indicator, and system bar inset colors where Android permits |
| WebView settings | Toolbar or system navigation, back history or exit confirmation, fullscreen, loading indicator, pull to refresh and error/retry presentation |

The Android shell requires Android 8.0 (API 26) or newer and targets API 36. The only requested permission is Internet. The WebView runs the configured website with JavaScript and DOM storage. It disables file and content access, mixed content, third-party cookies, automatic windows and native JavaScript bridges. TLS errors cancel the request. User-initiated external HTTPS links go to the external handler unless blocked. The Stage 4 in-WebView preference applies to the configured origin. File chooser uploads are unsupported. The worker never fetches or executes customer website code during a build.

## Provision the coordinator and worker

1. Configure Firebase Auth, Firestore and a private Storage bucket as described in [customer setup](customer-setup.md). Deploy the included deny-by-default Firestore and Storage rules. Give the API service identity Auth lookup, Firestore transaction and bucket object read/write/delete access. Restrict bucket IAM, including public access prevention. The worker receives no Firebase credentials. Route the customer API over HTTPS. Restrict /api/worker to the worker network using your ingress.
2. Use a dedicated, unprivileged Linux service account for the worker. Install Node 24, bubblewrap, util-linux (prlimit), JDK 21, Gradle 8.13, Android SDK platform 36, build-tools 35.0.0, and bundletool 1.18.2. The project pins Android Gradle Plugin 8.13.2. Use the official distributions and check their published integrity information. The tested Gradle binary ZIP SHA-256 is 20f1b1176237254a6fc204d8434196fa11a4cfb387567519c61556e8710aed78. The bundletool JAR SHA-256 is 378b5434cd1378bef6b2bc527b8c7f0ff2584b273830335bce54d6d0813c8584. A full JDK is required. Accept the Android SDK licences under your organization's terms.
3. Place a cryptographically random worker token of at least 32 characters in a secret file readable only by the respective API and worker service accounts. To provision a new file, use a secret manager or run the following once on the commissioning host. Distribute the secret through your private secret store. Rotate both services together.

   ```sh
   umask 077
   openssl rand -hex 32 > /run/secrets/appdock-worker-token
   ```

4. Set BUILDS_ENABLED=true and APPDOCK_WORKER_TOKEN_FILE on the API with FIREBASE_ENABLED=true. See apps/api/.env.example for emulator settings. Start the API using npm start after npm ci and npm run build.
5. Set the worker variables below with absolute paths appropriate to the host. The work, log and key directories must be distinct, owned by the worker, and mode 0700. Place the keys on a durable encrypted volume. Give each worker process a bounded work volume. Size host resources for the number of workers. For one service, start with 2 CPUs, 2 GiB memory and several GiB of scratch disk and measure the real workload. Apply a service cgroup with MemoryMax, CPUQuota and TasksMax, plus a filesystem quota. Child tools have CPU, file size and file descriptor limits, two Gradle workers and a 768 MiB Gradle heap. Each tool times out after ten minutes and each job after eighteen minutes.

   ```sh
   export JAVA_HOME=/opt/jdk-21
   export ANDROID_HOME=/opt/android-sdk
   export APPDOCK_GRADLE=/opt/gradle-8.13
   export APPDOCK_BUNDLETOOL=/opt/bundletool-all-1.18.2.jar
   export GRADLE_USER_HOME=/var/cache/appdock-gradle
   export APPDOCK_GRADLE_CACHE="$GRADLE_USER_HOME/caches"
   export APPDOCK_WORK_ROOT=/var/lib/appdock/jobs
   export APPDOCK_KEY_ROOT=/var/lib/appdock/keys
   export APPDOCK_LOG_ROOT=/var/lib/appdock/logs
   export APPDOCK_WORKER_API=https://api.example.com/api/worker/
   export APPDOCK_WORKER_TOKEN_FILE=/run/secrets/appdock-worker-token
   export APPDOCK_KEY_MODE=generate
   ```

6. Install the SDK packages with Android's sdkmanager. From the AppDock source root, warm dependencies on a trusted provisioning host with network access using the same Linux architecture and toolchain. Protect the installed tools, source and prewarmed dependency cache from modification by build jobs. Mount the dependency cache read-only for the service after provisioning. Set APPDOCK_WORKER_API to the actual coordinator URL, including the trailing slash. HTTP is supported on loopback for local testing.

   ```sh
   sdkmanager --sdk_root="$ANDROID_HOME" 'platforms;android-36' 'build-tools;35.0.0'
   npm ci
   npm run build
   node worker/warm.mjs
   npm run worker
   ```

   Run the worker under a service supervisor that restarts it on exit. Linux must allow bubblewrap to create user, process and network namespaces. Each Gradle subprocess receives an empty environment with a small predefined path set, a fresh network namespace, read-only tools and dependencies, and one writable temporary workspace. The signing subprocess mounts only the selected application's key directory. Successful and failed jobs remove their workspaces. Startup and hourly sweeps remove abandoned job directories older than one hour. Set log rotation on the private log volume. Keep worker OS and image decoders patched.

## Signing and continuity

By default a missing signing key fails the job. With APPDOCK_KEY_MODE=generate, the first build provisions an independent RSA-3072 PKCS12 key per Firebase owner and AppDock application. The alias is release. Credentials are generated locally and supplied through restricted files. The directory name is the lowercase SHA-256 of the UTF-8 JSON array [owner UID, application document ID], serialized without spaces. For an existing key, provision a compatible RSA PKCS12 release.p12 and its password file in that directory, both owned by the worker and mode 0600. Use the same password for the key and store. Keep the explicit generate setting disabled for imported-key deployments.

For a worker pool, use a consistent protected key store across workers and verify the certificate fingerprint before releasing any update. Keep encrypted backups of keys and passwords and test restoration. A lost or changed signing key can prevent updates to sideloaded APKs. With Google Play App Signing, Google holds the app-signing key and the submitted AAB uses the registered upload key. Register the right certificate in the customer's own Play account. A locally signed APK may have a different signer from a Play-delivered install. Customer self-service key upload/export and Play submission are outside this stage.

## Recovery and acceptance

Download access expires immediately at the recorded deadline. Worker polls remove expired objects through buildRetention. Configure a bucket lifecycle backstop for orphaned APK and AAB objects, with age seven days and suffix .apk or .aab, scoped to the private artifacts. Review bucket soft-delete/versioning policies separately for physical retention. Keep build metadata for history. Schedule and monitor worker availability, oldest queue ticket, disk space and signing backups.

For local checks, start the Auth, Firestore and Storage emulators under demo-appdock, enable the coordinator and set APPDOCK_WORKER_API to its loopback /api/worker/ endpoint. Run npm test and npm run build. With the worker stopped and an empty disposable queue, set APPDOCK_TEST_ORIGIN to the coordinator origin and APPDOCK_WORKER_TOKEN_FILE to the test secret path, then run:

```sh
node --import tsx --test tests/builds.emulator.ts
```

To exercise a full release, sign in to the configured dashboard, save an HTTPS website and artwork, request each format in turn, and run npm run worker:once for each. Confirm the event log and SHA-256 against the downloaded bytes. Verify APKs with apksigner verify --verbose --print-certs and inspect their manifest using aapt2 dump badging. Verify the AAB using jarsigner and bundletool validate. For device acceptance, run adb install -r on the APK and launch the configured package. Check the website, navigation, system bars, offline retry and splash on the target device.
