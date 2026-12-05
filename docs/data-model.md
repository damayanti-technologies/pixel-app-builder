# Firestore collections

Profile IDs are Firebase Auth UIDs. Other document IDs correspond to the id field in the shared TypeScript contracts. Store server-generated timestamps as Firestore Timestamps and serialize UTC ISO 8601 dates at the API boundary. Store file references as bucket object paths. No collection is seeded during startup.

| Collection | Document and fields | Access pattern |
| --- | --- | --- |
| users | uid, fullName, email, accountStatus, createdAt, updatedAt, termsAcceptedAt | Read account by authenticated UID. Account status is controlled by the backend. |
| applications | Application ID, ownerId, name, websiteUrl, packageId, iconPath, splash configuration, customization, buildStatus, createdAt and updatedAt | List an owner’s applications by update time. Derive ownerId from the verified identity on creation. |
| builds | Owner and application IDs, configuration snapshot, revision, format, version code, status, events, output path, size, checksum, completion and expiry times | Owner-scoped status and downloads. Only a worker with a current lease may advance an active job. |
| buildQueue | Build ID, dueAt and current lease | The worker claims the oldest due ticket in a transaction. Completion removes it. |
| buildLimits | Customer UID, activeBuild, windowStart and request count | Enforce the per-customer active job and hourly request limits atomically. |
| buildRetention | Build ID, output object path and expiresAt | The coordinator removes expired private objects during worker polls. |
| qualityQueue | Build ID, due date and active lease | The QA worker claims one due artifact at a time. Only its active lease can publish results. |
| qualityRuns | Owner, application and build IDs, artifact digest, test date, results and optional device evidence | Append-only per-attempt QA history. The customer build details endpoint returns the latest report. |
| subscriptions | Subscription ID, userId, plan, status and paymentReference | Look up by userId. Trusted payment events update the external reference and status. |

The exact wire shapes and allowed states are in packages/contracts/index.ts. Add indexes when implementing the corresponding queries. Account status, build transitions and subscription status require backend authorization before live writes are introduced.

## Publishing preparation

Each owned application has at most one server-managed preparation document. The API checks revisions on drafts, assets and release decisions. [Publishing schema and workflow](publishing.md)
