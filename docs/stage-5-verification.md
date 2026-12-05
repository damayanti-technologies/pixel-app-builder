# Stage 5 release verification

AppDock built both samples from the same saved Stage 4 project through the customer API, Firestore queue and separate Linux worker. Auth, Firestore and Storage ran in local Firebase emulators. The actual JDK, Android SDK, Gradle, signing tools and validators ran locally. The test website was https://example.com/.

| Result | APK | Android App Bundle |
| --- | --- | --- |
| Build ID | UWXvlg4iv4faIatcfPkf | UL2LOJ51rYS1btAv9dbd |
| Version code | 3 | 4 |
| Size in bytes | 119,938 | 114,180 |
| SHA-256 | 8ff465f02ab1aa3fd3f612e3a9f75f09da21836c11c6c8edf7563120491db5a5 | ff5aae9b681a66fc6f17bf0e4a29f54d5716b606718be734fbef62cda597fdb8 |
| Release validation | zipalign, apksigner v2/v3 and aapt2 manifest inspection | jarsigner verification against the application key, bundletool validate and manifest inspection |

Both files identify the application as **AppDock Release Test**, package io.appdock.sample.p4c4a08e974b4. The signer certificate SHA-256 is 6852906c82975c60b71c5bdac51169ad121c247c48957352ce9790eed507e628. Each accepted request receives its own version code. These samples came from separate requests.

## Checks performed

- Compiled the TypeScript contracts, API and web application. Seven offline tests passed, including generation with distinct red and blue artwork, all five icon densities, correctly escaped app names, rejected malformed artwork and rejected HTTP start URLs.
- Ran the earlier customer and editor emulator suites. Account isolation, revisions, package reservations, private images and project deletion passed.
- Exercised build requests with two emulator accounts, wrong worker credentials, an incomplete draft, invalid format and a saved HTTP URL. Checked duplicate submissions, per-customer limits, edit/delete blocking, invalid state transitions, lease fencing, cancellation and retry.
- Uploaded icon and splash assets through the customer API. Checked the compiled launcher, splash and adaptive icon resources. Read the saved URL and configuration from the APK and AAB. Confirmed the test website returned HTML over HTTPS from the host.
- Observed queued, preparing, building, signing and completed events on both releases. Checked build failure handling, restricted logs, unsuccessful downloads for failed jobs, and removal of temporary workspaces.
- Downloaded both releases using the owner’s token and matched byte counts and SHA-256 values against the published build records. Another customer's authenticated download requests returned 404.
- Exercised a second application with its own signing identity. A missing preprovisioned key failed closed. Expiring a test lease rejected further progress. An expired test output returned 410 and the next worker poll removed the stored file. The workspace directory was empty afterward.
- Signed in through Chromium and exercised My Applications, the build details page, generation, cancellation and a completed AAB download. Checked that the downloaded browser file matched the API output byte for byte. Checked build details at widths of 320, 390 and 1280 pixels.

## Deployment and device status

The build flow, sandbox and signatures were exercised on Linux with JDK 21, Gradle 8.13, AGP 8.13.2, platform 36, build-tools 35.0.0 and bundletool 1.18.2. The public preview serves the frontend with production Firebase and builds disabled. Production still requires the customer's Firebase project and private bucket, service identity, privately authenticated API connection, supervised worker, resource quotas and durable encrypted signing-key storage with tested backups. The setup steps are in docs/android-builds.md.

There was no connected Android device or hardware-accelerated emulator on the test host. Installation, on-device WebView rendering, back navigation, offline retry and system-bar appearance still need a device smoke test. The APK is signed for installation and the AAB is signed for distribution through an app store.
