# Pyxida

Pyxida is a local English-language catalogue of verified opportunities. It covers internships, full-time and contract jobs, and conferences in software engineering, cloud and infrastructure, networking, IoT, and 2D art. It also has dedicated categories for student exchanges, scholarships, fellowships, workshops, and competitions. Other Opportunities covers research and other calls outside those categories.

## Run locally

Install Docker Desktop or another Docker Engine with Compose v2. In PowerShell, copy the example configuration and set a unique local database password in `.env`. Add an [OpenRouter API key](https://openrouter.ai/keys) as `OPENROUTER_API_KEY` to turn on the AI features described below; without it, Pyxida runs with rule-based verification only.

```powershell
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
docker compose logs -f worker
```

Open [Pyxida on localhost](http://localhost:3000). Set `PYXIDA_PORT` in `.env` to change the host port. Compose runs the migrations service, then starts the web, crawler, and board registry services. The worker starts a crawl on launch and waits `CRAWL_INTERVAL_MINUTES` after each run. The default is 180 minutes. The first catalogue is empty while the worker checks official sources. `docker compose down` stops the stack and keeps the PostgreSQL volume.

Check a crawl manually with `docker compose run --rm worker npm run crawl`. Logs show source status, counts, and rejection reasons. Published opportunities appear only after a source is reachable and the worker has validated the listing and its official application path. On-site, remote, and hybrid sections use explicit source information. A remote role may restrict applicants by country or time zone.

Follow new listings in a feed reader at `/feed.xml`, or subscribe to deadlines in a calendar app at `/calendar.ics`. Both accept `?category=` with a category such as `internship` or `scholarship`, and each listing page offers its own deadline as an `.ics` file. Listings first seen in the last 48 hours carry a "New" badge. Each organization has a page at `/company/<name>` that lists all of its open opportunities. The interface follows the system light or dark setting, and its short transitions are turned off when the system asks for reduced motion.

## Development

Use Node.js 24 and run `npm ci`, then `npm run check` for lint, formatting, type checks, and tests. Manage sources found by AI search with `npm run sources -- list pending`, `npm run sources -- approve <url>`, `npm run sources -- reject <url>`, or run a search now with `npm run sources -- discover`. `npm run build` prepares the standalone web server. Enable the repository's local pre-commit hook with `git config core.hooksPath .githooks`. Run `npm audit` from the project directory to check advisories against the lockfile.

End-to-end tests run Playwright in desktop and mobile Chromium against a built server and a dedicated database seeded with fixtures. They cover search, listing details, organization pages, and an axe WCAG 2 AA scan in light and dark mode. The seed refuses any database whose name does not end in `_e2e`.

```powershell
npx playwright install chromium-headless-shell
$env:PGDATABASE = 'pyxida_e2e'
npx tsx scripts/migrate.ts
npm run e2e:seed
npm run build
npm run test:e2e
```

## Architecture

TanStack Start serves the React catalog and reads PostgreSQL from the server. PostgreSQL gives the worker transactions, uniqueness constraints, and a clear way to filter by deadline, category, field, and work mode. A document database would be useful if the service retained varied source documents. Pyxida stores normalized opportunities with compact evidence and can keep that evidence as JSON in the same database.

The worker prefers official job-board APIs and uses targeted HTML adapters for public institution pages. Recruitment APIs publish employer-provided fields when available. HTML adapters require corroboration from a separate official or reviewed reference page. Entries are hidden after expiration or 24 hours without re-verification. The crawler follows robots rules and skips sources or application paths it cannot verify. Verification runs use a PostgreSQL advisory lock so two workers cannot replace the same catalog concurrently.

The worker revisits official programme directories to find new editions. It follows the published links for Palantir fellowships, APRICOT workshops, and CERN Openlab calls. For recurring scholarship pages, it reads the current registration dates each run. Indonesian providers include Universitas Muhammadiyah Surakarta, Telkom University, and the Indonesian Scholarship and Research Support Foundation. The crawler checks configured providers; an unfamiliar programme layout, application path, or time zone requires a source update.

Other Opportunities includes research calls from Universitas Andalas and Universitas Hasanuddin. The worker follows official announcements. Some calls require an institutional affiliation or an account with the provider.

National programmes are watched on their official pages: MagangHub, the Kemdiktisaintek internship programme, the BUMN joint recruitment, and Bangkit. They open once or twice a year, so they appear only while registration is open. Glints, JobStreet, and Karir.com are not crawled because their `robots.txt` disallows job search or listing pages.

Competitions tracks Techcomfest Web Application, Tech League Software Development, Makassar Hackathon, the ICPC Indonesia National Contest, and UGM’s National Networking Competition. The worker checks each organizer’s published registration window and signup route. The Makassar adapter reads the public event schedule embedded in the site’s JavaScript asset as text.

Structured feeds add Indonesian roles from Kalibrr, open capture-the-flag contests from CTFtime, and conference calls for papers from the confs.tech dataset. Job boards cover 33 curated employers plus 1,289 more from the board registry: Greenhouse, Lever, and Ashby boards worldwide and Indonesian employers' Kalibrr pages. SmartRecruiters and Amazon were dropped because `robots.txt` disallows crawling their API or application sign-in pages. Within each board's cap, jobs with a stated employment type come first, so the AI quota is spent only on the remainder. Registry boards are capped at five jobs each and crawled with Indonesian boards first, so one crawl stays polite to each host.

### Board registry

The board registry lists public job boards that currently publish at least one role in a supported field. A [Scrapling](https://github.com/D4Vinci/Scrapling) spider in `registry/` builds it. In Compose, the `registry` service rebuilds it on launch and then every `REGISTRY_INTERVAL_DAYS` days (default 7, allowed 1 to 30). It writes the result to the shared `board-registry` volume, and the worker reads the latest copy at the start of each crawl, so new employers appear without a redeploy. A rebuild that finds fewer than half the boards already listed is discarded and the previous registry stays. Until the first rebuild finishes, or if the file cannot be read, the worker uses the copy bundled in `src/server/boards.json`. Follow the service with `docker compose logs -f registry`.

The spider reads the open internship and new-grad lists from SimplifyJobs, vanshb03, speedyapply, and hiring-without-whiteboards, and checks every Greenhouse, Lever, and Ashby board they link through the board's public jobs API. It finds Indonesian employers through Kalibrr's job search, keeping companies with an open, public role in Indonesia. The spider obeys `robots.txt` and crawl delays, identifies itself as `PyxidaBot`, and does not impersonate a browser. The worker still verifies every listing on each crawl.

To refresh the bundled copy outside Docker, with Python 3.12 and [uv](https://docs.astral.sh/uv/):

```sh
cd registry
uv sync
uv run python spider.py
```

The crawler only connects to public addresses. It rejects IP literals, checks every DNS answer at connect time, and validates each `robots.txt` redirect.

The worker uses HTTP and explicit rules for verification and classification. It matches publishing records and application paths, checks status and deadlines, and records evidence for each opportunity. See the [verification page](http://localhost:3000/verification) for source examples and the latest run. If a job lacks a supported discipline or verifiable employment type, it stays out of the catalogue. Unknown work mode stays unclassified.

## AI features

Pyxida calls models through [OpenRouter](https://openrouter.ai/). `OPENROUTER_MODEL` defaults to the free `nvidia/nemotron-3.5-super-vl:free`, which supports structured output and tool calling. Free models allow 20 requests a minute and 50 a day, or 1,000 a day once the account has bought $10 of credits. The worker paces itself to the per-minute limit and stops calling the model until the daily quota resets. Without the model, labelled listings are still published and unlabelled jobs are skipped. Source discovery uses OpenRouter web search, which is billed even with a free model, so it needs a small credit balance; without one it is skipped. Set `OPENROUTER_MODEL` to any paid model to lift these limits. Responses are cached in PostgreSQL for 30 days, so unchanged pages are not sent again.

- **Official page extraction.** For programme sites without a feed, such as Chevening, Fulbright Indonesia, Outreachy, and Google Summer of Code, the model picks listing links by number and quotes the deadline sentence. The worker publishes a call only if the quote appears word for word on the page, the parsed date matches, and the application link is one the page offers on the organizer's domain or an official form host.
- **Listing review.** Verified listings are checked for closure notices and fee requests, and get a short summary when the source has none. With a free model, only jobs whose board omits the employment type are sent, since they would be dropped otherwise; a paid model reviews every listing. A listing is dropped only when the model quotes the sentence that proves it. Jobs whose board omits the employment type are kept only when the model quotes a phrase that the rule-based classifier agrees with.
- **Source discovery.** Once a week the worker asks the model to search the web for official pages in each category. Sites on restricted institutional registries such as `.ac.id`, `.go.id`, `.edu`, and `.gov` are crawled automatically; others wait for approval with `npm run sources`.
- **Assistant.** The [Ask Pyxida page](http://localhost:3000/assistant) answers questions through tool calls over the current catalogue and links each opportunity it mentions. It is limited to 30 requests per five minutes per server.
