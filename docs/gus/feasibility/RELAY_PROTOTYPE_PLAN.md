# Continuity prototypes P2 (relay) and P3 (Dropbox): what they need

**Status**: investigation approved in principle (C1 reviews, 1 Dec 2026): the relay first, Dropbox where useful. The Pages token stays unchanged; the relay uses a separate short-lived token. **Nothing below has been set up.** The prototype must show:
- encrypted transfer;
- concurrent changes;
- draft continuity;
- deletion conflicts;
- media integrity;
- recovery from interrupted transfers;
- device recovery. These are feasibility prototypes on the testing origin with synthetic data only. They aren't the final sync architecture, and they aren't a prerequisite for S1.

## P2: same-origin encrypted relay on Cloudflare (first)

**Shape**
- A Pages Function at `/sync/*` on the testing origin (`gus-test.pages.dev`). It's deployed by the **existing** `gus-deploy.yml`, from a `functions/` folder, so there's no competing deployment mechanism.
- Behind it, one **Durable Object** class with SQLite storage, in a small separate Worker (`gus-relay-proto`). Cloudflare requires Durable Objects to live in a Worker; Pages binds to it.
- **Why a Durable Object rather than R2**: it's available on the **Workers Free plan with no commitment**, and over-limit use fails with an error rather than a charge. R2 needs a subscription checkout. The limits are 5 GB per account, 1 GB per object, and 100,000 requests a day: ample for synthetic tests.
- Same origin, so the CSP's `connect-src 'self'` already allows it and nothing else. No OAuth, no CORS.
- **Authentication without accounts**: the desk makes a 256-bit random capability and shows it as a QR code for the phone. The relay stores only its SHA-256.
- **Content**: everything is encrypted on the device first (CONTINUITY.md §3); the relay sees only ciphertext, opaque ids, sizes and times.
- **What it proves** (CONTINUITY.md §8):
  - capability authentication;
  - compare-and-swap on a per-device log head;
  - 1 MB encrypted chunks, with interruption and resume;
  - two devices edited offline, with the conflict detected by D121's version vectors;
  - an iPhone and a desk working together.

**What you'd set up** (presented for approval; I configure nothing):

| Item | Detail |
| --- | --- |
| Account | The same free Cloudflare account as Pages. **No payment method, no paid plan** |
| Pages token | **Unchanged** (`CLOUDFLARE_API_TOKEN`, Cloudflare Pages: Edit) |
| Relay token (separate, short-lived) | A new custom token, **only** for deploying the relay Worker. **Name the secret `CLOUDFLARE_RELAY_TOKEN`**. Permission: **Account → Workers Scripts → Edit**, and nothing else. Account resources: include your account only. **TTL: an end date about 30 days ahead**, renewed only if the investigation needs longer. Revoke it when the prototype ends |
| Worker | `gus-relay-proto`, deployed by a **manually triggered** job added to `gus-deploy.yml` (testing only; never on push), using `CLOUDFLARE_RELAY_TOKEN` and the existing account id |
| Binding | The Pages project `gus-test` gets a Durable Object binding `RELAY` to `gus-relay-proto`, declared in the Pages Wrangler config in the repository |
| Secrets | None new. The capability is made on the device |
| Data | Synthetic only. A "Delete everything" call empties the object; deleting the Worker removes the rest |
| Cost | £0 on Workers Free. Limits fail with errors, never charges |
| Removal | Delete the Worker and the binding; the testing site keeps working without `/sync` |

**Guards**:
- The relay code refuses requests unless the deployment kind is `test` or `preview`.
- A guard test fails if a production build includes `functions/sync`.
- `canDisclose('encrypted-continuity')` gates every upload, even with synthetic data, so the real path gets exercised.

## P3: Dropbox app folder with PKCE (second, if useful)

**What it proves**:
- that the OAuth redirect returns to the **installed** iPhone app with its PKCE state;
- that a refresh token survives a week of not opening the app;
- reading and writing in an app folder.

**What you'd set up**:

| Item | Detail |
| --- | --- |
| Dropbox account | A free account. A separate test account is better than your own |
| App | Dropbox App Console → Create app → Scoped access → **App folder** → name e.g. `Gus continuity test` |
| Permissions | `files.content.write`, `files.content.read`, `files.metadata.read` only |
| Redirect URI | `https://gus-test.pages.dev/dev/dropbox` |
| Status | Development (up to 500 users, no review) |
| Secrets | None. PKCE uses the public app key, which can sit in the test build |
| CSP | Test builds only: allow `connect-src` to `api.dropboxapi.com` and `content.dropboxapi.com`. Production stays `'self'` |
| Data | Synthetic only, in the app folder. Delete the app afterwards |

## Order and stop points

1. P2 waits for your approval of the token permission, after the testing origin is live and C1's device checks are done. It runs alongside S1 and never blocks it (C1 review §4).
2. Results go into CONTINUITY.md §8 as device evidence, separate from desk findings.
3. P3 runs only if P2 leaves the "chef holds the storage" question open, and after you've set up the Dropbox app.
4. Any finding that challenges the domain or persistence architecture (for example, D121's metadata not being enough) is escalated at once.

## Sources

- Durable Objects on Workers Free, limits and pricing: [free tier announcement](https://developers.cloudflare.com/changelog/post/2025-04-07-durable-objects-free-tier/), [limits](https://developers.cloudflare.com/durable-objects/platform/limits), [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing).
- Durable Objects from Pages Functions (separate Worker, binding): [Pages bindings](https://developers.cloudflare.com/pages/functions/bindings/).
- R2 subscription checkout: [R2 get started](https://developers.cloudflare.com/r2/get-started), [R2 pricing](https://developers.cloudflare.com/r2/pricing).
