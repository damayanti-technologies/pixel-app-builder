# Quality control

## What customers see

Go to **My Applications** or **Application History**, then open **Build details → Quality report**. Build completion means the signed file is stored. The separate QA status describes its publishing checks. Open a category to see individual results and suggested fixes. A failed website test can coexist with a valid downloadable Android file. Treat incomplete or failed QA as a publishing blocker.

**Retest this build** reruns checks against the same stored bytes and current website. After changing native settings or artwork, save the changes and generate a new release. Older Stage 5 builds display **Not Started** until tested. Where those records lack a signer fingerprint or proof of the package reservation, the corresponding check stays untested. Retesting requires an unexpired output, ownership, an active account and at least one minute between requests for the same build.

## Architecture

1. The request API validates the Stage 4 configuration and package reservation in the build transaction. During preparation the worker calls the coordinator's bounded HTTPS inspector. Invalid or unsafe redirect routes stop preparation. A reachability problem is recorded and the signed artifact can still be generated for diagnosis.
2. The coordinator resolves every requested hostname, rejects nonpublic IPv4 addresses, pins the selected address for the connection and preserves hostname verification for TLS. The request uses an Android WebView user agent, a 7.2-second overall deadline, up to four redirects, and at most 128 KiB of HTML. It follows only same-origin HTTPS redirects. Mobile viewport, framing headers and sampled hyperlink destinations are static checks. Frame restrictions affect browser previews. The runtime checklist covers actual WebView rendering. IPv6-only sites require an IPv6-capable validator.
3. Successful publication records the public signing-certificate fingerprint and atomically queues QA alongside the build record. Each QA worker leases one job. A four-minute lease bounds the attempt. A one-hour queue deadline and expired leases produce incomplete reports on the next claim. Late results cannot overwrite later runs. A failed build records available preflight results and the known failure without inventing artifact evidence.
4. The QA process downloads only the artifact for its lease. The offline bubblewrap sandbox receives a single job, toolchain, read-only dependencies and temporary workspace. It has no signing key mount or Firebase credentials. Limits apply to time, descriptors, archive sizes, inflated bytes, file counts and image dimensions. The supervisor deletes the workspace and sweeps abandoned QA directories. Diagnostics contain a build ID and fixed events.
5. The archive checker compares the byte count and SHA-256 to the stored record, checks ZIP integrity, required entries, packaged configuration, allowed file paths, credential indicators and decoded PNGs. It checks launcher densities, adaptive foreground transparency and splash artwork. APK inspection uses apksigner and aapt2. AAB inspection uses bundletool, keytool and strict jarsigner verification with a temporary public-certificate trust store. It checks the signing certificate's validity dates and the expected fingerprint where recorded. The manifest checks cover app identity, version, SDKs, permissions, cleartext and component exposure.
6. The reviewed Stage 5 DEX fingerprint anchors the static WebView policy. The reviewed shell cancels SSL errors, restricts origin navigation, disables mixed content and file/content access, and exposes no native JavaScript bridge. Different or extra executable code fails the check. When changing the shell or toolchain, review the new code and disassembly, verify APK/AAB outputs, and update the pinned digest only after review. The credential scan detects known indicators. It cannot prove the absence of every possible secret.

### Storage and API

The existing owner-authorized build details endpoint returns quality status, timestamp, safe results and recommendations via the shared catalog. POST /api/customer/builds/{id}/qa queues a retest. Build history includes qaStatus. Firestore **qualityQueue** contains server-only queue tickets and leases. **qualityRuns** stores the results of each finished artifact test, including owner, application, build, digest, timestamp and optional device evidence. The build document carries the latest report. Existing Firestore and Storage rules deny direct client access to these records and artifacts.

Worker routes under /api/worker/qa provide claim, leased artifact download, and result submission. The coordinator recomputes the aggregate using a fixed catalog. A failed check takes priority. A missing mandatory check, interrupted inspection, or mandatory warning leaves QA incomplete. Advisory warnings cover viewport, framing and links. A fully passed report requires every mandatory result. No publication or Play Console action occurs.

## Run locally or deploy

Start the build services and Firebase dependencies in docs/android-builds.md. On the coordinator, set APPDOCK_QA_TOKEN_FILE to a private file containing a fresh random credential of at least 32 characters, distinct from APPDOCK_WORKER_TOKEN_FILE. Restart the API and the build worker with the Stage 6 code. The QA endpoint returns 503 until configured.

For the QA service, use a separate Linux account with access to the Stage 5 read-only JDK, SDK, Gradle, cache and bundletool paths. Set APPDOCK_WORKER_API to the private coordinator URL ending in /api/worker/, APPDOCK_QA_TOKEN_FILE to a private copy of the QA credential and APPDOCK_WORK_ROOT to a separate 0700 scratch directory. Install bubblewrap, util-linux and system Python 3 with Pillow importable by /usr/bin/python3. Confine service CPU, RAM and scratch volume as in the build guide. Give the coordinator a direct, DNS-pinned public IPv4 HTTPS route for website checks. Keep production Firebase, worker ingress and the artifact bucket private.

From the project root:

```sh
npm ci
npm run build
npm run qa:worker
```

Use npm run qa:once to process one available ticket. Multiple workers may share the queue. Under sustained load monitor ticket age, disk usage and interrupted reports. Apply a retention policy appropriate to your customer QA history.

## Device testing and evidence

**Automatic APK smoke test.** Use a disposable, booted Android emulator exclusively assigned to one test, with no third-party apps, accounts, signing credentials or private network access. Use a fresh data image and disable snapshots. For example, start a dedicated AVD with the Android emulator's -wipe-data -no-snapshot options. Wiping deletes that AVD's data. Set APPDOCK_QA_ADB to the absolute path of SDK platform-tools/adb and APPDOCK_QA_EMULATOR_SERIAL to the assigned emulator serial. Run npm run qa:once. Only an APK with verified integrity, signer, permissions, expected executable and packaged files proceeds. The worker checks installation, starts the main activity and confirms that the process survives the initial launch. It removes the test app and stops the dedicated emulator. Infrastructure that provisions an emulator should also destroy it if the supervisor is terminated. This smoke test does not certify interactive behavior.

**Interactive device run.** Download the exact APK/AAB and compare its SHA-256 with build details. For an AAB, use bundletool build-apks and install-apks on disposable devices and retain the original bundle digest with the results. Record the Android API and screen width in dp. Test the first page, an internal navigation and Back, an external HTTPS link or its configured block, and exit confirmation where selected. Disconnect networking, reload, observe the error, reconnect and retry. Rotate the screen and type in a website form. File chooser uploads are unsupported by this template. Watch for crashes and use Android Studio Profiler or adb shell dumpsys meminfo to record memory observations. Repeat on at least two Android versions and widths for the coverage result.

A trusted tester can bind actual device observations to a retest. Set APPDOCK_QA_EVIDENCE_DIR on the QA service to a protected operator-controlled directory. Save a mode-0600 JSON file named {buildId}.json owned by the QA process user. Include buildId, sha256, testedAt (UTC ISO time after build completion), an alphanumeric evidenceId identifying the lab record, devices (objects with integer api and widthDp), and observations using launch, navigation, offline, input and performance. Use the exact outcomes Passed, Failed, Warning or Not Tested. Omit unexecuted observations. Retain detailed logs privately under the evidence ID. The API binds the review to the exact build and digest, rejects invalid evidence and preserves any observed automated failure. Direct customers cannot submit device results. The dashboard identifies operator reviews and device coverage separately. If neither device route is available, runtime remains untested.

## Regression tests

- npm test runs offline tests for settings, project generation, public-address filtering, website policy, mobile HTML, TLS errors, evidence validation and quality status aggregation.
- npm run build checks and compiles contracts, API and frontend.
- Start the three Firebase emulators and a disposable coordinator following the build guide. For integration tests, stop background build and QA consumers so the suites control their tickets. Export the API's emulator variables, the build and QA worker variables, APPDOCK_TEST_ORIGIN (loopback coordinator origin), and APPDOCK_QA_FIXTURE pointing to a genuine Stage 5 sample APK. Run the following command from the root.

```sh
node --import tsx --test tests/customer.emulator.ts tests/projects.emulator.ts tests/builds.emulator.ts tests/quality.emulator.ts
```

- Start the QA worker and the emulator-enabled Vite client for browser tests. Set APPDOCK_TEST_WEB_ORIGIN to that loopback client, APPDOCK_TEST_EMAIL and APPDOCK_TEST_PASSWORD to a disposable emulator account, and APPDOCK_TEST_BUILD_ID to an owned, already tested artifact with runtime checks pending and retest cooldown elapsed. Run python3 tests/quality.browser.py with Playwright and Chromium installed. Set CHROMIUM_PATH if needed.
