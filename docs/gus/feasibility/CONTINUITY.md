# Cross-device continuity: S0 feasibility

**Feasibility outcome (desk), S0, 1 December 2026. Device and provider prototypes not yet run.**

> **About the sources** (added at review, 1 Dec 2026): the findings and links below come from one desk research pass. Each claim carries its label, but the individual links haven't all been re-checked. Before any decision rests on a particular source (provider, mechanism, storage choice), that source is opened and confirmed again.


Feeds GUS_ARCHITECTURE §7.4, §8.2, §8.3, §8.6, §12, §13 and GUS_DECISIONS D97, D101, D110, D112, D116, O-9, V-2, V-10, V-11. Nothing here is a decision; the mechanism and any provider are approved before S9 (D116).

Labels used in every table: **Established** (official documentation or vendor page, cited [n]); **Desk-verified** (measured or reasoned here, not on a device); **Unverified** (needs a device or provider prototype).

## 1. Question and requirement

Can an installed iOS PWA and a desktop browser keep one Gus notebook in step, end-to-end encrypted, once the chef has explicitly enabled it, with no routine export, import, file picker or bundle transfer? It must carry records, drafts, adopted revisions, media, deletions (tombstones), restriction changes and selected large documents; surface conflicts and never combine concurrent adoptions; respect restore epochs; and never be the only backup (§12.1, D116). Manual handover (D) is a fallback only (D110).

## 2. Evidence per candidate

Candidates: **A** chef-held provider storage through the provider's API (A-G Google Drive, A-D Dropbox, A-M OneDrive/Graph, A-i iCloud/CloudKit JS); **B** a small encrypted relay the chef controls (Cloudflare Workers + R2 or a Durable Object); **C** a managed local-first sync product; **D** manual handover.

### 2.1 Comparison

| | A-G Google Drive | A-D Dropbox | A-M OneDrive (Graph) | A-i iCloud (CloudKit JS) | B Relay (Workers + R2/DO) | C Managed sync | D Manual handover |
|---|---|---|---|---|---|---|---|
| Browser / iOS-PWA viability | Browser API calls work (official JS fetch examples) [3] Established. Browser-only clients get **no refresh token**; each new token needs a user gesture [5] Established. So unattended sync on open needs a tap roughly every token lifetime: **not seamless without a backend** Desk-verified | Dropbox recommends PKCE for SPAs [8] Established; refresh tokens via `token_access_type=offline` exist but Dropbox advises browser apps not to use them [8] Established. iOS standalone redirect Unverified | MSAL.js SPA: refresh tokens last about 24 h; renewal falls back to a hidden iframe that third-party-cookie blocking breaks [11] Established. Expect a sign-in roughly daily on Safari Desk-verified | Web sign-in via Apple redirect; web auth token 30 min, or 2 weeks with "Keep me signed in" (archived docs) [14] Established; reports that Advanced Data Protection disables private-database web access [15] Unverified | Same origin as the app if served by the Pages project or a Worker route: no OAuth, no CORS, no redirect Desk-verified | Dexie Cloud is built for Dexie and IndexedDB [17] Established; Evolu targets browsers but is SQLite-based [20] Established | Works today (Mep) Established |
| Auth | OAuth 2.0 token model (GIS); scope `drive.appdata` is **non-sensitive** [1] Established | OAuth 2.0 code + PKCE [8] Established | Microsoft identity platform, MSAL.js; `Files.ReadWrite.AppFolder` (personal accounts) [12] Established | Apple ID web auth token [14] Established | No account: a random device-pairing secret (capability token) checked by the Worker Desk-verified | Dexie Cloud: its own user auth (email one-time code), 3 production users free [17] Established | None |
| E2E encryption | Layered by Gus (§3) Desk-verified | Layered by Gus Desk-verified | Layered by Gus Desk-verified | Layered by Gus; CloudKit encrypted fields reportedly not reachable from JS [15] Unverified | Layered by Gus; server stores ciphertext only Desk-verified | Dexie Cloud: **no native E2E**; pricing page silent, open question in GitHub discussion [17][18] Established; dexie-encrypted middleware layered above sync is a documented workaround [19] Established. Evolu: E2E by design, relay blind [20] Established (vendor claim) | Bundle can be encrypted Desk-verified |
| Metadata exposure | Provider sees file names, sizes, times, counts, account identity, IP (§5) Desk-verified | Same Desk-verified | Same; app folder is **visible and editable by the user** [12] Established | Same plus Apple account Desk-verified | Operator is the chef; Cloudflare sees sizes, times, IPs Desk-verified | Dexie Cloud: table names, primary keys, realm/user structure Desk-verified; Evolu: owner id, timestamps, sizes Unverified | Whatever the transfer channel sees |
| Large files | Resumable uploads, 256 KB-multiple chunks, session URI lives one week [3] Established | Upload sessions exist; limits not confirmed from official page here Unverified | Upload sessions, ranges multiple of 320 KiB, < 60 MiB per request, resumable via `nextExpectedRanges`; upload URL must **not** carry the Authorization header [13] Established | Assets supported in CloudKit; limits Unverified | R2 multipart from a Worker [24] Established; request body cap 100 MB on Free/Pro zones [25] Established; Gus sends 1 MB encrypted chunks anyway | Dexie Cloud free tier: 100 MB total (75 MB blob) [17] Established, too small for media | Manual |
| Cost | Standard tier no cost; per-user quota 325,000 units/min; uploads 750 GB/day [4] Established | Free API; app stays in development status (≤ 500 users) if under 50 linked users [9] Established | Free API Desk-verified (not sourced) | Requires an Apple developer container; Apple Developer Program fee Unverified | R2 free: 10 GB-month, 1 M Class A, 10 M Class B, free egress [22]; Workers free 100,000 req/day; DO SQLite free tier 5 GB [23] Established. A single chef fits the free tiers Desk-verified | Dexie Cloud free (3 users, 100 MB) or Pro from €3/month per 25 seats; self-host licence €3,495 one-off [17] Established | None |
| Maintenance | Google project, consent screen, scope policy changes; Testing-status tokens expire after 7 days [6] Established | Dropbox app registration; production review only past 50 users [9] Established | Entra app registration Desk-verified | Apple container, token rotation Desk-verified | One small Worker (~200 lines), one bucket; Cloudflare platform changes (e.g. DO storage billing from Jan 2026 [23]) Desk-verified | Vendor upgrades; Dexie Cloud schema/realm model Desk-verified | Chef's routine labour (fails requirement) |
| Lock-in | Low: encrypted objects are portable Desk-verified | Low Desk-verified | Low Desk-verified | Medium (Apple only; no Windows web path beyond the browser) Desk-verified | Low: plain HTTP + object store; portable to any S3-compatible host Desk-verified | High (Dexie Cloud sync protocol; Evolu = SQLite rewrite) Desk-verified | None |
| Meets §12.1? | Only with a tap per token lifetime, or a token-exchange backend (which is B anyway) | Plausibly, if PKCE refresh tokens survive in standalone mode | Weak on Safari (daily sign-in) | Doubtful | Plausibly; best fit | Dexie Cloud only with layered encryption; Evolu only with a storage rewrite | **No** (D110) |

### 2.2 Notes per candidate

- **A-G Google Drive.** `appDataFolder` is hidden from the user and other apps and deleted when the app is uninstalled from Drive [2] Established. That hiding is good for clutter and bad for "the chef holds it": the chef cannot see or copy it. Testing-status projects cap at 100 test users and expire authorisations after 7 days [6]; a personal app would need publishing (non-sensitive scope keeps verification light [1]). The token model needs a user gesture to get a new token [5]: Gus could show "Tap to sync" on open, which is close to, but not, seamless.
- **A-D Dropbox.** The strongest of the A options on paper: PKCE without a secret [7][8], an app folder limited to the app [8], and development status for up to 500 users without review [9]. Dropbox's own guidance steers browser apps away from refresh tokens [8], so Gus would be relying on a supported but discouraged path. Optimistic concurrency (`rev`) and CORS details were not confirmed from an official page in this pass: Unverified.
- **A-M OneDrive.** The 24-hour SPA refresh token [11] plus Safari's third-party cookie blocking [10] make silent renewal fail in practice; Microsoft documents this failure mode [11].
- **A-i iCloud.** CloudKit JS exists, but needs an Apple developer container and API token from CloudKit Console [16]; web auth tokens are short [14]; and community reports say ADP accounts lose web access [15]. No evidence it is the easier path. Not recommended for prototyping.
- **iOS standalone OAuth (all of A).** A home-screen web app has its own storage separate from Safari [10][27]. Developers report that a cross-origin OAuth page opens in an in-app browser or Safari sheet and the callback may land outside the standalone app's storage, losing PKCE state [26][27]. Workarounds reported (same-origin callback, popup vs full-page redirect) are anecdotal. **This is the single biggest unknown for A and needs a device test on the current iOS.**
- **B Relay.** Cloudflare Pages is already approved as the test host; a Worker route or Pages Function on the same origin avoids OAuth, CORS and the standalone redirect problem entirely. R2 `put()` supports conditional writes (`etagMatches`, `etagDoesNotMatch`) [24], which gives an atomic compare-and-swap on a per-device log head. A Durable Object would give a strictly ordered mailbox but is not needed for two or three devices. Auth without accounts: a 256-bit random notebook capability (bearer secret) created on enable and carried to the second device in the pairing QR code; the Worker stores only its SHA-256. Revocation = rotate the capability. Risk: the chef (or a helper) must own a Cloudflare account; that is an account and needs approval under D97.
- **C Managed.** Dexie Cloud matches the storage engine but has no E2E today [17][18]; encrypting above sync with dexie-encrypted leaves table names, keys and realm structure readable [19]. Evolu is E2E and its relay runs on serverless platforms including Cloudflare Workers [20], but it is a SQLite store, so adopting it means replacing Dexie (P-7). PowerSync supports syncing data the client has encrypted but needs a backend database (Postgres, MongoDB, MySQL) [21]: heavier than B. Automerge's E2E layer (Keyhive) is alpha [28]. ElectricSQL is Postgres-centred [21]. Triplit, Replicache/Zero and Yjs providers were not researched in depth: none is known to offer E2E for IndexedDB stores out of the box (Unverified).
- **D Manual handover.** Fails the requirement by definition (D116); stays as the fallback (D110).

## 3. Encryption and key recovery sketch

All plaintext is encrypted on the device before anything leaves it. The server or provider only ever holds ciphertext plus the opaque metadata in §5.

**Keys**

| Key | Made how | Stored where | Purpose |
|---|---|---|---|
| DEK (data key) | `generateKey` AES-GCM-256, random | On each device as a non-extractable `CryptoKey` in IndexedDB; remotely only wrapped | Encrypts every object |
| KEK-P | PBKDF2-SHA256 from the passphrase, 16-byte random salt, 600,000 iterations (OWASP figure [29]) | Never stored | Wraps the DEK (AES-KW) |
| KEK-R | 256-bit random recovery key, shown once as printed groups of characters | Paper only | Wraps the DEK a second time |
| MAC key | Derived from the DEK material (HKDF) at setup | Device, non-extractable | Object ids (§5) |
| Pairing capability | 256-bit random | Device; server holds its hash (B) | Authorises access to the relay |

A **keyring object** (salt, iteration count, KEK-P-wrapped DEK, KEK-R-wrapped DEK, key version) sits alongside the data; it is safe to store remotely because both wraps are authenticated.

**Pairing a new device.** The existing device shows a QR code with the relay endpoint and capability (B) or "connect to provider X" (A); the new device fetches the keyring and the chef types the passphrase. The DEK itself never travels in the QR code, so the existing device can keep it non-extractable. Alternative for a lost passphrase: type the recovery key.

**Passphrase change** re-wraps the DEK only; no data is re-encrypted. **Key rotation** (suspected compromise) means a new DEK and re-encrypting every object: a long, resumable foreground job.

**Loss.** If every device, the passphrase and the printed recovery key are all lost, the synced copy is unrecoverable by design. That is why sync is never the only backup (§12.1, D118): the backup format remains the recovery path.

**Non-extractable keys on iOS.** Structured-cloning a CryptoKey into IndexedDB is specified; a WebKit bug filed April 2026 reports non-extractable X25519 keys return null after an IndexedDB round trip on Safari 26.4, while the reporter saw AES-GCM keys work [30]. Unverified on Gus's target devices; test P1 covers it. Argon2id would need WASM; PBKDF2 is native and enough with a 600,000 iteration count and a strong passphrase. Argon2id can be added later behind the key version.

**Chunking and binding.** Each object is split into 1 MB chunks, each with a fresh random 96-bit IV, and associated data `aggregateId|version|chunkIndex|chunkCount`, so a chunk cannot be replayed into another object, version or position. Random IVs are safe well below 2^32 encryptions per key.

**Desk prototype** (`continuity-proto/proto.mjs` in the session scratchpad, outside the repo). Node v24.15.0, Windows x64 desktop. **These are desktop Node measurements, not device evidence.**

| Operation | Measured |
|---|---|
| PBKDF2-SHA256, 600,000 iterations | 81.4–84.4 ms (5 runs) |
| Wrap / unwrap 256-bit DEK (AES-KW) | 0.6 ms / 0.2 ms; wrapped key 40 bytes |
| Unwrap with wrong passphrase | Rejected (AES-KW integrity check) |
| Encrypt / decrypt 1 MB (1 chunk) | 0.8–1.1 ms / 0.9–1.1 ms |
| Encrypt / decrypt 20 MB (20 chunks) | 13.0–15.1 ms / 16.1–16.9 ms |
| Overhead | 28 bytes per chunk (12 IV + 16 tag); 560 bytes on 20 MB |
| Wrong version in AAD | Rejected |
| Two chunks swapped | Rejected |
| Recovery-key wrap | Unwrapped the same DEK and decrypted the data |

On an iPhone, PBKDF2 at 600,000 iterations may take several times longer; it runs once per pairing or unlock, not per sync. Device timings are part of P1.

## 4. Conflict and identity metadata (recommendation for §8.2)

**Comparison.** Per-record version + device id + last writer detects a conflict only when the writer can compare-and-swap against a single authority; it cannot tell "concurrent" from "later" across asynchronous replicas. A Lamport clock orders events but cannot detect concurrency. A hybrid logical clock gives a readable, roughly-wall-clock order but likewise cannot detect concurrency. A **version vector** detects concurrency exactly (neither vector dominates) and stays tiny with two or three devices.

**Recommendation: one version vector per aggregate, plus a dot per change.** Fields:

On every syncable record (in addition to `id`, `createdAt`, `updatedAt`, `deletedAt`):
- `aggregateId`: the sync unit it belongs to (equals `id` for single-record aggregates).
- `epoch`: notebook epoch id (UUID) the record was written in.

On each aggregate root (one row per aggregate, or a `syncHeads` table keyed by `aggregateId`):
- `vv`: `{ [deviceId]: counter }`, the aggregate's version vector.
- `dot`: `{ deviceId, counter }` of the last local change (the writer).
- `baseVv`: the vector the last local change was made on (lets the receiver tell edit-after from edit-alongside).
- `hlc`: hybrid logical clock string for display order only, never for deciding conflicts.
- `conflict`: `null` or the id of a `syncConflicts` row holding both sides.

Per device: `deviceId` (random UUID created on enable, never reused after a restore), `deviceLabel` (encrypted), and a per-device monotonic counter.

**Rules**
- **Receive:** if remote `vv` dominates local, apply; if local dominates, ignore; if concurrent, keep both in `syncConflicts` and show the chef. No automatic merge for aggregates.
- **Drafts:** concurrent draft edits are a conflict like any other; both kept (D101: sync never adopts).
- **Adoption:** each adopted revision is append-only with its own id and `baseRevisionId`. Two revisions adopted concurrently on the same base are both kept as revisions; the formulation's "in force" pointer becomes a conflict for the chef to resolve. Never combined.
- **Tombstones:** deletion is a change with a dot; `deletedAt` + `deletedBy` (dot). Delete concurrent with edit is a conflict, not a silent win. Tombstones are kept until every known device has acknowledged a vector covering them, then compacted.
- **Restrictions:** merge is the lattice "strictest" (§7.4), so tightening always wins automatically. A loosening carries its recorded assertion (`assertedBy`, `at`, dot); a loosening concurrent with a tightening resolves to the stricter value and raises a notice.
- **Epochs:** a restore creates a new `epoch` and new device counters. Devices receiving data from an older epoch stop, show "this notebook was replaced on <device>", and offer to keep their unsynced changes as a staged import; old-epoch absences are never turned into deletions (§8.6).
- **Acknowledgement:** each device stores `ackedVv` per remote device; media blobs referenced by unacknowledged changes are kept from garbage collection (§8.3).

## 5. Metadata outside the encryption (V-10)

What any candidate sees, and how to make it opaque:

| Item | Exposure | Mitigation (default) |
|---|---|---|
| Object names / paths | A, B: visible | Random ids, or `HMAC(macKey, aggregateId)` so they are stable but meaningless; never table names, titles or plaintext hashes |
| Media content hashes | Plaintext SHA-256 would let anyone holding a known photo confirm it is present | Object id = `HMAC(macKey, sha256)`; the plaintext hash lives only inside encrypted manifests |
| Sizes | All: visible | Pad records to size buckets (e.g. 4 KB, 64 KB) and media to 1 MB chunks; bundle small aggregate changes into one encrypted log segment per sync |
| Timestamps, counts, frequency | All: visible (upload time, number of objects, when the chef works) | Bundling reduces counts; timing cannot be hidden without cover traffic: accept and disclose |
| Account identity, IP address | A: provider account; B: Cloudflare sees IPs; C: vendor account | Disclose in the enable screen; B needs no personal account for the chef if the Worker owner is separate (still a Cloudflare account) |
| Restriction values, record kinds | Hidden if inside the envelope | Keep `workplace`/kind inside ciphertext; `canDisclose('encrypted-continuity')` runs on the full payload including this metadata (§7.4) |
| Provider-specific | A-M: app folder visible and editable by the chef [12]; A-G: hidden [2]; C (Dexie Cloud): table names and primary keys readable | Prefer A-D/A-G/B; C only with a custom encrypted envelope table |

Conclusion: with random/HMAC ids, padding and bundling, names, ids and hashes can be made opaque under A and B; sizes are coarsened, not hidden; timing is not hidden. V-10 is desk-plausible for A and B, weak for Dexie Cloud.

## 6. Large media and selective literature (§8.3, §6.6)

- Media and documents travel as content-addressed, encrypted 1 MB chunks plus an encrypted manifest per blob (chunk ids, plaintext hash, size, type). A blob is "present" remotely only when its manifest is written after all chunks: interrupted uploads leave orphan chunks, never a half-blob.
- Resumption is Gus-level (skip chunks already present), so provider-specific resumable sessions (Drive 256 KB multiples [3], Graph 320 KiB multiples [13], R2 multipart [24]) are not needed for 1 MB chunks.
- Literature is selective: the document record syncs; the file's chunks sync only for documents the chef marks "on this device too"; others show "on the desk only".
- **iOS runs sync only while the app is open.** Safari has no Background Sync [33] and WebKit has said it will not implement Periodic Background Sync [34]; Background Fetch is not shipped (Unverified beyond the open bug). Large transfers therefore run in the foreground with honest progress and resume on next open. Web Push exists for home-screen web apps since iOS 16.4 [32], but only to show notifications; it is not a background-sync mechanism and is not proposed.

## 7. iOS installed-PWA limits relevant to sync

| Topic | Finding | Label |
|---|---|---|
| Quota | Since iOS 17 / Safari 17 an origin may use up to 60 % of disk in a browser app, 15 % in other apps; home-screen web apps get the same quota as the browser [31] | Established |
| Eviction / persist | Eviction can occur when the overall quota is exceeded; `persist()` granted by heuristics including being a home-screen web app [31] | Established; grant on device Unverified (V-2) |
| 7-day cap | ITP's 7-day script-writable storage deletion applies to Safari; home-screen web apps have their own days-of-use counter and their first-party domain is exempt [10] | Established |
| Storage separation | Home-screen app storage is separate from Safari's [10][27] | Established (relevant to OAuth) |
| Web Locks, BroadcastChannel | Both since Safari / iOS 15.4 [35] | Established; reliability on device Unverified (V-11) |
| Service worker lifetime | Not relied on for sync; no background sync [33][34] | Established |
| Push | Home-screen web apps, iOS 16.4+, permission only after a user gesture [32] | Established |

## 8. What remains unverified, and the next prototypes

| # | Prototype | Proves | Needs an account or approval? |
|---|---|---|---|
| P1 | **iOS crypto and storage** (no network) | PBKDF2 timing on iPhone; non-extractable AES-GCM key survives IndexedDB round trip and app restart; `persist()`; Web Locks; 50–200 MB of Blobs stored and re-read | No (served from the approved Cloudflare Pages test host) |
| P2 | **Relay round trip** (B) | Capability auth, CAS on log head, chunked upload/download, interrupt and resume, two devices editing offline then reconnecting with a detected conflict | **Yes**: a Cloudflare Worker + R2 bucket on the chef's Cloudflare account; approval under D97 |
| P3 | **Dropbox PKCE in standalone mode** (A-D) | Redirect returns to the standalone app with PKCE state; refresh token survives a week of not opening; app-folder read/write | **Yes**: Dropbox app registration (development status) |
| P4 | Google Drive token model (optional) | How often a user gesture is needed in practice | **Yes**: Google Cloud project, consent screen |

**Steps the owner would run (P1, P2; P3 similar).**
1. On the desk: open the prototype URL in Chrome or Edge, install it, choose "Enable continuity", set a passphrase, print or save the recovery key, note the timing shown.
2. On the iPhone: open the same URL in Safari, Share → Add to Home Screen, launch from the icon (not Safari). Scan the pairing QR from the desk, type the passphrase. Note unlock time.
3. iPhone: create a test record and attach a 10 MB photo; watch progress; force-quit mid-upload; reopen and confirm it resumes.
4. Desk: confirm the record and photo appear and decrypt.
5. Airplane mode on both; edit the same test record differently on each; reconnect; confirm a conflict is shown with both versions.
6. Delete a record on one device while editing it on the other; confirm a conflict, not a silent loss.
7. Restore an older backup on the desk; confirm the iPhone reports a new epoch and offers to stage its unsynced change.
8. Leave the iPhone app unopened for 8+ days, then open it: confirm data and keys are still there and sync resumes without signing in (P3: without re-consent).
9. Wrong passphrase rejected; recovery key unlocks.
10. Read the app's own diagnostics page (synthetic data only) for timings and `storage.estimate()`.

Only synthetic test data is used in every prototype; no real workplace material leaves the device until the chef enables continuity in the released feature (§7.4).

## 9. Recommendation

1. **Prototype B first** (same-origin Cloudflare Worker + R2, capability token, Gus-side encryption). It avoids every iOS OAuth risk, fits the approved Pages host, costs nothing at one chef's scale, keeps lock-in low (plain HTTP and objects) and keeps metadata minimal. Its cost is an account and a small piece of server code to maintain: that needs the D97 approval.
2. **Prototype A-D (Dropbox) second** as the "chef holds it in their own storage" option, because the iOS standalone redirect and refresh-token survival can only be settled on a device. Google Drive and OneDrive look worse for seamless browser-only use (user gesture per token; 24-hour SPA refresh tokens) and iCloud has no convincing web path.
3. **Do not adopt a managed product now.** Dexie Cloud lacks native E2E and its free storage is too small for media; Evolu is E2E but means replacing Dexie. Revisit if P2 shows the relay is harder than expected.
4. Adopt the §4 metadata (per-aggregate version vector, dot, base vector, epoch, tombstone dot) in §8.2 now; it is mechanism-independent.

**Is there any sign that no viable mechanism exists?** No. Nothing found rules out B, and A-D is plausible. The open risks are device-specific: OAuth in iOS standalone mode (A only), non-extractable key persistence on iOS, `persist()` being granted, and foreground-only transfer of large media. If P2 fails on the iPhone for a reason that also applies to A, that would trigger the D116 escalation.

## 10. Sources

Accessed 1 December 2026.

1. Google, Choose Google Drive API scopes: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
2. Google, Store application-specific data (appDataFolder): https://developers.google.com/workspace/drive/api/guides/appdata
3. Google, Upload file data (manage uploads): https://developers.google.com/workspace/drive/api/guides/manage-uploads
4. Google, Drive API usage limits: https://developers.google.com/workspace/drive/api/guides/limits
5. Google, Using the token model (GIS): https://developers.google.com/identity/oauth2/web/guides/use-token-model and How user authorization works: https://developers.google.com/identity/oauth2/web/guides/how-user-authz-works
6. Google Cloud Help, OAuth consent screen / publishing status (Testing: 100 users, 7-day expiry): https://support.google.com/cloud/answer/10311615
7. Dropbox, PKCE: what and why: https://dropbox.tech/developers/pkce--what-and-why-
8. Dropbox, OAuth guide: https://docs.dropboxapi.com/dropbox-api/docs/oauth
9. Dropbox, Developer guide (development vs production status): https://docs.dropboxapi.com/dropbox-api/docs/developer-resources/developer-guide
10. WebKit, Full Third-Party Cookie Blocking and More (incl. home-screen web app exemption): https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
11. Microsoft, MSAL.js token lifetimes (SPA refresh tokens ~24 h; iframe renewal and third-party cookies): https://learn.microsoft.com/en-us/entra/msal/javascript/browser/token-lifetimes ; Refresh tokens: https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens
12. Microsoft, What is an App Folder (OneDrive): https://learn.microsoft.com/en-us/onedrive/developer/rest-api/concepts/special-folders-appfolder ; permissions reference: https://learn.microsoft.com/en-us/onedrive/developer/rest-api/concepts/permissions_reference
13. Microsoft Graph, driveItem: createUploadSession: https://learn.microsoft.com/en-us/graph/api/driveitem-createuploadsession
14. Apple, CloudKit Web Services Reference, Setting up web services (archived): https://developer.apple.com/library/archive/documentation/DataManagement/Conceptual/CloudKitWebServicesReference/SettingUpWebServices.html
15. Apple Developer Forums, CloudKit JS issue with Advanced Data Protection: https://developer.apple.com/forums/thread/723945 ; encryptedValues question: https://developer.apple.com/forums/thread/839408
16. Apple, Obtaining an API token for an iCloud container: https://developer.apple.com/documentation/cloudkit/obtaining-an-api-token-for-an-icloud-container
17. Dexie Cloud pricing: https://dexie.org/cloud/pricing
18. Dexie.js GitHub discussion 1538 (E2E question): https://github.com/dexie/Dexie.js/discussions/1538
19. Dexie, dexie-encrypted with Dexie Cloud: https://dexie.org/docs/libs/dexie-encrypted
20. Evolu docs, overview and privacy: https://evolu.vercel.app/docs/overview , https://evolu.vercel.app/docs/privacy ; repository: https://github.com/evoluhq/evolu
21. PowerSync, Data encryption: https://docs.powersync.com/client-sdks/advanced/data-encryption ; PowerSync vs ElectricSQL: https://www.powersync.com/blog/electricsql-vs-powersync
22. Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
23. Cloudflare Workers pricing (incl. Durable Objects): https://developers.cloudflare.com/workers/platform/pricing/
24. Cloudflare R2 Workers API reference (conditional put, multipart): https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
25. Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
26. Apple Developer Forums, OAuth flow in home-screen PWA: https://developer.apple.com/forums/thread/100407 ; https://developer.apple.com/forums/thread/649699
27. Progressive Web Apps, iOS and iPadOS home-screen web apps guide: https://progressivewebapps.com/platforms/ios-safari/ ; example developer report (same-origin callback workaround): https://github.com/warren-wyn-dev/wynteam/pull/663
28. Automerge, Automerge Repo Keyhive (ARK) API guide (alpha): https://automerge.org/docs/keyhive/ark-api-guide/
29. OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
30. WebKit Bugzilla 312279 (non-extractable keys and IndexedDB, Safari 26.4): https://bugs.webkit.org/show_bug.cgi?id=312279
31. WebKit, Updates to Storage Policy: https://webkit.org/blog/14403/updates-to-storage-policy/ ; MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
32. WebKit, Web Push for Web Apps on iOS and iPadOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
33. Can I use, Background sync: https://caniuse.com/wf-background-sync ; WebKit bug 201866: https://bugs.webkit.org/show_bug.cgi?id=201866
34. WebKit position on Periodic Background Sync (W3C list, Dec 2019): https://lists.w3.org/Archives/Public/public-webapps-github/2019Dec/0528.html ; Background Fetch request: https://bugs.webkit.org/show_bug.cgi?id=214548
35. WebKit, New WebKit Features in Safari 15.4 (Web Locks, BroadcastChannel): https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/
