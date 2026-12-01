# Gus: hosting options (C0 step 8)

**Status**: options for approval, 1 Dec 2026. **Nothing has been selected, bought, configured or deployed.** This settles nothing on its own. O-13 (testing host and previews) is decided by approval of this comparison; O-1 (production origin and domain) is due before S10c (GUS_DECISIONS §5).

Provider facts were checked on 1 Dec 2026 against the providers' documentation. Plans and prices change, so check them again before you sign up.

## What the hosting has to give

These come from GUS_ARCHITECTURE §2 (D109) and the C0 authorisation §1. Gus needs three deployment kinds:

1. **A stable testing origin**: `gus-test`, durable but disposable.
2. **Ephemeral previews**: `gus-preview`, throwaway.
3. **A production origin**: `gus`, used for the professional trial and then for daily use. One installation holds one notebook.

The production origin needs particular care:
- A PWA installation, its IndexedDB data and its persistent-storage grant all belong to one **origin**.
- Changing the production origin later means reinstalling and moving the notebook through a Gus backup and restore.
- So that origin should outlive any provider choice.

## The options

Each option is compared on these criteria:

| Criterion | What it asks |
| --- | --- |
| Origin isolation | Is Gus kept apart from Mep's origin, and are the testing, preview and production origins kept apart from each other? |
| Stable installation | Can the production origin stay the same for years, even if the host changes? |
| Deployment and preview isolation | Do experimental builds stay away from the production origin? |
| HTTPS and custom domains | Are they available, and at what cost? |
| Cost | What does it cost to start, and what does it cost later? |
| Maintenance | What is there to look after? |
| Encrypted continuity | How well does it suit the future encrypted continuity service (D116)? |

Option A is ruled out from the start. A new repository on `stockol.github.io` shares Mep's origin, so it fails D109.

### B. GitHub Pages with a custom domain

| Criterion | Assessment |
| --- | --- |
| Origin isolation from Mep | Yes: the custom domain is its own origin |
| Testing versus production | **Needs two repositories.** Each repository has one Pages site at a time, so `test.<domain>` and `<domain>` would come from two repositories, or from one repository plus a second one for testing |
| Previews | **None.** Pages doesn't make per-branch or per-pull-request sites. Previews would be local `npm run preview` runs only |
| Stable installation | Good: the origin is your domain, and it moves with you if you leave GitHub |
| HTTPS and domains | Free HTTPS with enforcement, once DNS is set up. HTTPS can take up to an hour after configuring |
| Cost | Free for public repositories. **Private repositories need a paid GitHub plan** (Pro or above). You also pay for a domain (see Costs) |
| Maintenance | Lowest. It's the same Actions-based deploy Mep already uses, and one tool you already know |
| Encrypted continuity | Static hosting only. A continuity relay would be a separate service on a subdomain such as `sync.<domain>` |

### C. Static host with per-branch preview origins (Cloudflare Pages or Netlify, for example)

| Criterion | Assessment |
| --- | --- |
| Origin isolation from Mep | Yes |
| Testing versus production | **Two projects** (`gus-test` and `gus`), or one project where a stable branch alias is the testing origin. Every deployment gets its own origin, so previews never share storage with testing or production |
| Previews | **Automatic.** Each deployment gets its own URL, and branch aliases track the latest commit on each branch. Previews are **public by default**, which is acceptable because they contain only synthetic data and have continuity switched off at build time |
| Stable installation | **Only with a custom domain.** The provider's subdomain (`*.pages.dev`, `*.netlify.app`) ties the origin to that provider. That's fine for testing, but not for production |
| HTTPS and domains | Free HTTPS on the provider's subdomains and on custom domains |
| Cost | Free tiers cover this scale. Cloudflare Pages: 500 deploys a month on the free plan. Netlify: the free plan uses monthly credits, where previews are free and each production deploy costs credits, and projects **pause** when credits run out. A domain is still needed for production |
| Maintenance | One more account. Either connect the provider's Git integration, or add a deploy action with an API token kept as a repository secret. Each preview builds the whole app |
| Encrypted continuity | Good. These providers also offer storage and edge functions that could host a ciphertext-only relay later. **That's an option only, not a decision** (O-9) |

### D. GitHub Pages under a separate organisation (`<org>.github.io`)

| Criterion | Assessment |
| --- | --- |
| Origin isolation from Mep | Yes |
| Testing versus production | **No, not on its own.** Every project site under the organisation shares the `<org>.github.io` origin. Testing and production would share storage, quota and "clear site data", which is the very problem D109 exists to prevent. It would need a second organisation or a custom domain |
| Previews | None |
| Stable installation | Tied to the organisation's name on GitHub |
| HTTPS and domains | Free HTTPS |
| Cost | Free, with public repositories |
| Maintenance | Low. Another organisation to look after |
| Encrypted continuity | As B |

## Costs

| Item | Cost |
| --- | --- |
| Domain | Roughly £10–£20 a year for a `.uk`, `.co.uk` or `.app` name; check before buying. It's needed for production under every option, and is the main recurring cost |
| GitHub Pro | Only if the Gus repository is to be private. Mep's repository is public today |
| Static host free tiers | Free at this scale |

## Recommendation (for approval; nothing is set up)

1. **Production origin: a domain you own** (O-1). Buy it and settle the name before S10c, not now. It's the only way to keep one installation and one notebook through any change of host. It also gives a natural subdomain for a future continuity relay.
2. **Testing origin and previews: option C.** It's the only option that gives automatic, isolated previews without extra repositories. Cloudflare Pages is the first candidate: its free tier has deploy limits rather than credits that run out and pause projects.
   - Start on the provider's subdomain. That's acceptable for testing, because the testing origin is disposable.
   - Production later points your domain at the same provider, or at GitHub Pages: the domain makes that choice reversible.
3. **Fallback if you'd rather stay entirely on GitHub: B**, with two repositories (testing and production) and no hosted previews.
4. **Not recommended: D.** It needs as much setup as B but doesn't keep testing apart from production.

**When it's needed**:
- The testing origin isn't needed until S0 produces a deployable shell. Until then, Gus runs locally (dev server and `npm run preview` on a non-Mep port).
- Approving a provider, creating the account and adding a deployment workflow are separate steps. Each one waits for your go-ahead (DEVELOPMENT.md §3, §7).

## What you'd do if you approve option C (for later; not done)

1. Create the provider account. You do this yourself; it's never automated.
2. Connect the repository, or create an API token. The token is kept as a GitHub secret.
3. Add a Gus-only deployment workflow (never `deploy.yml`) that:
   - builds the test kind for the testing branch;
   - builds the preview kind for pull requests.
4. Make the S0 guards pass. They check that:
   - no workflow targets `stockol.github.io`;
   - databases are chosen by deployment kind.

## Sources

- Cloudflare Pages: [preview deployments](https://developers.cloudflare.com/pages/configuration/preview-deployments/) (hash URLs, branch aliases, public by default, Access); limits (500 deploys a month on Free, 100 custom domains per project) are on the same documentation site.
- Netlify: [credit-based plans](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), [pricing](https://www.netlify.com/pricing/).
- GitHub Pages: [what Pages is and which plans include it](https://help.github.com/articles/what-is-github-pages), [custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages), [HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https).
