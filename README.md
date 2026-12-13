# Sabrina The RMT

Professional bilingual static website for Sabrina McMorran, Registered Massage Therapist in Ottawa.

## Local development

Requires Node.js 22.23.4 or newer.

```sh
npm ci
npm run dev
```

Run all local checks with:

```sh
npm run format:check
npm test
npm run build
npm run worker:dry-run
```

The `svgo` and `css-select` overrides keep the CSS selector parser at a patched version.
Remove them once both packages resolve to `css-what` 8.1.0 or newer on their own.
Check with `npm ls css-what` and `npm audit` after updating the lockfile.

After the production domain is connected, run the end-to-end launch verification with:

```sh
npm run verify:production
```

This checks the required GitHub Pages DNS records, preserved Google Workspace mail records, the retained GitHub verification challenge, HTTPS and `www` redirects, every bilingual canonical/alternate pair, robots and sitemaps, and all Jane booking destinations.

## Search and website statistics

Google Search Console is configured for the domain `sabrinathermt.com`, with the sitemap
`https://sabrinathermt.com/sitemap-index.xml` submitted. Discovery does not guarantee
indexing. Review Performance for queries, impressions and clicks, and Pages for indexing issues.

Cloudflare Web Analytics is configured in Sabrina's Cloudflare account. The
`WebAnalytics.astro` component loads its cookie-free beacon only on the canonical
production hostname, keeping local previews out of the reports. The site token is
public and is not an account credential. Both privacy pages describe the service.

Use Cloudflare's visits, page views, referrers and page performance alongside
Search Console's search queries and clicks. These reports do not measure completed
Jane appointments or identify patients. Review trends over several weeks rather
than drawing conclusions from a few visits.

Do not remove a DNS verification (TXT) record without first checking which Google
service (Search Console or Google Workspace) depends on it.

## Bilingual pages and artwork

The seven English pages and their French counterparts share the route pairs in
`src/data/site.ts`. Keep their canonical URLs, language links and sitemap entries
in sync. Preserve fragment IDs when editing the FAQ, Services or home pages.

The home pages and `src/components/ServicesPage.astro` read fees from
`appointments` in `src/data/site.ts`. The home introductions use selected answers
from the bilingual FAQ. Booking and gift card links go directly to Jane.

Shared colours, layout and self-hosted Figtree and Fraunces fonts live in
`src/styles/global.css`. The Ottawa skyline, river and footer artwork live in
`public/assets/river/`. See [the portrait guide](docs/headshot.md) before changing
the home and About photos.

## Location and accessibility

The practice is at 481 Gladstone Avenue. Keep the weekly schedule and structured
hours in `src/data/site.ts` aligned with `src/data/faqs.json`. The Friday and
Sunday times vary, so the structured data includes regular weekdays only.
The former Fourth Avenue URLs redirect to Gladstone in `astro.config.mjs`.

The location pages include bilingual entrance plans, responsive photographs and
a self-hosted walkthrough. Keep the written route description alongside the
silent video. Larger photo files load on demand in the keyboard-accessible
viewer. The optional Google Maps embed loads on request. Refreshing that same
page restores an open map. Hiding it removes the frame and its history flag.

## Review (UAT) build

Building with `PUBLIC_UAT=1` adds a "preview copy" banner to every page and marks the
pages `noindex, nofollow`. Use it only for review copies, never for the `main` deploy.
`npm run build` fails on purpose for such a build because the validator requires
indexable pages; run `npm run build:uat` instead. It also removes the FAQ editor and
sitemaps, blocks crawlers in `robots.txt`, and accepts `UAT_BASE=/folder` when the copy is
served from a sub-folder. It records the source commit from `BUILD_SHA` (default `dev`) in
`dist/version.txt` and in a `<meta name="build">` tag on each page (redirect stubs excepted), so the served copy can be
matched to a commit.

## FAQ editing

The FAQ content lives in `src/data/faqs.json`. Every entry requires a stable ID and complete English and French text; `npm run build` enforces this through `scripts/validate-content.mjs`. The editor at `https://sabrinathermt.com/admin/` (bookmark it; it is not linked from the public pages) uses Decap CMS editorial workflow, so changes are reviewed through a pull request before they can reach the live site. The editor writes the JSON file without a final newline, so the file is excluded from the Prettier check to keep those pull requests green.

## Deployment

GitHub Actions builds and deploys `main` to GitHub Pages. The canonical domain is `https://sabrinathermt.com`.

The CMS OAuth Worker is configured in `worker/wrangler.jsonc`. Production deployment requires the `GITHUB_OAUTH_ID` and `GITHUB_OAUTH_SECRET` secrets in Cloudflare. Editor access is restricted to the lowercase GitHub usernames listed in `ALLOWED_GITHUB_USERS`.

## Content safeguards

- Do not add testimonials, ratings, superiority claims, guaranteed outcomes, implied specialties or CMTO branding.
- Do not collect personal health information through this website, ordinary email or text messages.
- Keep the English and French privacy pages and contact FAQs aligned with Sabrina's approved messaging practices.
- Keep live availability, booking policies and health-history collection in Jane; keep the published website fees aligned with Sabrina’s approved pricing.
- Sabrina must approve French healthcare and marketing wording before publication.
