# Google Play publishing preparation

From My Applications, select Publishing overview on an application. Store listing, Store assets, Privacy and Data safety, Publishing checklist, AAB downloads and Publishing guide share the same preparation record. Save preparation keeps incomplete work in the customer's account. Private images save immediately. The separate public listing preview at /publishing-guide uses only the current browser tab.

## Owner records and files

The API authenticates each request with Firebase Auth and checks the active customer profile and application ownership. Firestore stores draft text, checklist choices, image metadata, revision counters, release review and customer confirmation in `publishing/{applicationId}`. Image bytes live below the application owner's existing Storage prefix under `publishing/{uuid}`. Private previews and downloads require an ID token. Deleting the application removes its preparation record and associated files.

| Endpoint beneath /api/customer/publishing/{applicationId} | Operation |
| --- | --- |
| GET / | Read saved progress, requirements and release evidence |
| PUT / | Submit a draft and its last saved revision |
| GET /assets/{slot} | Read a private store graphic |
| PUT or DELETE /assets/{slot} | Replace or remove a store graphic, passing the revision in If-Match |
| POST /decision | Record review or customer confirmation for an exact build and revision |

Conflicting saves return HTTP 409. Reload the saved version before reapplying changes. Images are decoded and re-encoded at their original dimensions. AppDock limits non-icon graphics to 8 MiB per file. The store icon requires 32-bit RGBA PNG and a maximum of 1 MiB. The assets page links Google's device-specific guidance.

## Release decisions

Customer entries and declarations contribute to preparation. AppDock separately checks saved configuration, the current AAB build's package, version, file availability and expiry, signature evidence and signing continuity. A passing report must account for every Stage 6 check. The release gate re-hashes the stored bundle against the tested build and checks listing asset availability. Advisory warnings remain visible. Missing device observations, a failed QA check, or a stale AAB blocks review. A completed, available AAB may be downloaded while the customer resolves outstanding tasks.

Ready for Review means the preparation and technical checks passed. Customers move it to Ready for Publishing by confirming their review. A separate confirmation records publication after the customer checks Play Console. AppDock records the version and date of this statement. Google controls submission, review and approval. A customer must submit and monitor the release in their own Play Console.

The privacy draft contains the customer's answers. The customer reviews it against actual website and SDK behavior, publishes a public policy and completes Data safety. Enter reviewer credentials in Play Console. The public AppDock product site serves the product guide and a browser-local listing preview. Hosted customer accounts, private build storage and Android jobs require the API and workers described in the project README.

## Maintaining requirements

Shared listing limits, asset specifications, prompts, declaration text and release criteria live in packages/contracts/publishing.ts. Check Google Play's current device, category, country, account and testing requirements for each release.

- [Create and set up your app](https://support.google.com/googleplay/android-developer/answer/9859152)
- [Store listing graphics](https://support.google.com/googleplay/android-developer/answer/9866151)
- [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
- [App content](https://support.google.com/googleplay/android-developer/answer/9859455)
- [Testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)
- [App signing](https://support.google.com/googleplay/android-developer/answer/9842756)
- [Prepare and roll out a release](https://support.google.com/googleplay/android-developer/answer/9859348)

## Stage 7 verification

The TypeScript checks and production build passed. All 14 unit tests passed. Five Firebase emulator integration tests passed across customer accounts, the project editor, Android builds, QA and publishing. The publishing integration test covered invalid and valid image uploads, private reads, replacement, deletion, stale writes, cross-account denial, explicit release decisions, expiry and a changed checksum. Its successful publication path used synthetic QA observations on a disposable record.

Two signed-in browser workflows passed. They exercised QA retesting, listing validation and persistence, seven publishing sections, signed AAB download and readiness blocking at 320, 390 and 1280 pixels. The existing real sample bundle still had a failed website check and missing device observations. A separate anonymous mobile browser opened the public homepage, followed its guide link and verified that editing a title changed the live listing preview.

Production Firebase operations, a public Android build service, Play Console submission and Google approval were outside these test runs.
