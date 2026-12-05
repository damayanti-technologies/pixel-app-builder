# Pixel App Builder

[Open the website](https://damayanti-technologies.github.io/pixel-app-builder/)

Pixel & Potential, under Damayanti Technologies and Damayanti Crest, offers an account-free website-to-APK builder and custom Android app enquiries.

## Run and deploy

Use Node 24, npm ci, then npm run dev for the React frontend. Configure VITE_API_URL with the absolute HTTPS API address ending in /api before building. For GitHub Pages run npm run build -- --base=./ and publish only dist and a .nojekyll file to gh-pages. Fragment navigation supports direct links and refreshes.

Deploy service/api.mjs and worker/run.mjs as separate long-running processes on a maintained Linux server. Run npm run api and npm run worker with the settings in .env.example exported into their environments. Place a TLS reverse proxy in front of the loopback API, set WEB_ORIGIN to the frontend origin, limit request bodies to 6 MiB and apply per-client rate limits at the proxy. The API also caps submissions by socket address and limits the live queue. Use one worker, a dedicated unprivileged OS user, bounded CPU, memory and disk, and private shared DATA_DIR on local disk. SQLite holds only temporary build jobs and rate limits. Do not serve DATA_DIR as static files. Isolate worker execution from public traffic. Permit outbound public HTTPS for the website validator and configured enquiry delivery.

The Android environment requires JDK 17+, SDK platform 36, build tools 35.0.0, Gradle 8.13 and the Android Gradle plugin specified in worker/android/build.gradle. Preload dependencies into a dedicated GRADLE_USER_HOME by compiling the trusted template once with network access, then run offline builds. Set JAVA_HOME, ANDROID_HOME and GRADLE_BIN to installed paths. The same Gradle cache must be readable by the worker.

The API checks each HTTPS hop against public IPv4 addresses and pins the resolved connection. It checks HTML availability. A normalized URL determines the package ID, and SQLite allocates increasing version codes. The worker copies the fixed Android template into an isolated directory and builds offline. Each package has its own persistent release signing key under KEY_DIR (default DATA_DIR/keys). Back up the keys and SQLite version counters together on encrypted storage with restricted permissions. Legacy APKs whose signing keys were discarded cannot be updated in place. Status and downloads use a random private token held by the browser tab. Jobs expire after 24 hours. Keep the worker running for cleanup.

Enquiry submission requires a trusted HTTPS JSON receiver in ENQUIRY_ENDPOINT. Configure ENQUIRY_RECIPIENT for its business mailbox and optionally ENQUIRY_TOKEN for receiver authentication. The receiver is responsible for delivery. The API reports success after the receiver accepts the request. No customer records, sign-in, dashboards, subscriptions or publishing services are included.

## Source layout

src.jsx and style.css implement the public pages and forms. service/ contains HTTP validation, enquiry delivery and the temporary job store. worker/ contains the Android template, resource generator and build runner. public/ holds reusable artwork. Branch main contains source and gh-pages contains public assets.

For a single HTTPS origin, build with VITE_API_URL=/api and serve the compiled dist from the API. WEB_ORIGIN is the comma-separated allowlist of exact frontend origins. PIXEL_USE_EGRESS_PROXY=true enables curl HTTPS validation through the configured egress proxy with the destination pinned at each hop.
