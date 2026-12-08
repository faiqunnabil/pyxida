# Pyxida

Pyxida is a local English-language catalogue of verified opportunities. It covers internships, full-time and contract jobs, and conferences in software engineering, cloud and infrastructure, networking, IoT, and 2D art. It also has dedicated categories for student exchanges, scholarships, fellowships, workshops, and competitions. Other Opportunities covers research and other calls outside those categories.

## Run locally

Install Docker Desktop or another Docker Engine with Compose v2. In PowerShell, copy the example configuration and set a unique local database password in `.env`.

```powershell
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
docker compose logs -f worker
```

Open [Pyxida on localhost](http://localhost:3000). Set `PYXIDA_PORT` in `.env` to change the host port. Compose runs the migrations service, then starts the web and crawler services. The worker starts a crawl on launch and waits `CRAWL_INTERVAL_MINUTES` after each run. The default is 180 minutes. The first catalogue is empty while the worker checks official sources. `docker compose down` stops the stack and keeps the PostgreSQL volume.

Check a crawl manually with `docker compose run --rm worker npm run crawl`. Logs show source status, counts, and rejection reasons. Published opportunities appear only after a source is reachable and the worker has validated the listing and its official application path. On-site, remote, and hybrid sections use explicit source information. A remote role may restrict applicants by country or time zone.

## Development

Use Node.js 24 and run `npm ci`, then `npm run check` for lint, formatting, type checks, and tests. `npm run build` prepares the standalone web server. Enable the repository's local pre-commit hook with `git config core.hooksPath .githooks`. Run `npm audit` from the project directory to check advisories against the lockfile.

## Architecture

TanStack Start serves the React catalog and reads PostgreSQL from the server. PostgreSQL gives the worker transactions, uniqueness constraints, and a clear way to filter by deadline, category, field, and work mode. A document database would be useful if the service retained varied source documents. Pyxida stores normalized opportunities with compact evidence and can keep that evidence as JSON in the same database.

The worker prefers official job-board APIs and uses targeted HTML adapters for public institution pages. Recruitment APIs publish employer-provided fields when available. HTML adapters require corroboration from a separate official or reviewed reference page. Entries are hidden after expiration or 24 hours without re-verification. The crawler follows robots rules and skips sources or application paths it cannot verify. Verification runs use a PostgreSQL advisory lock so two workers cannot replace the same catalog concurrently.

The worker revisits official programme directories to find new editions. It follows the published links for Palantir fellowships, APRICOT workshops, and CERN Openlab calls. For recurring scholarship pages, it reads the current registration dates each run. Indonesian providers include Universitas Muhammadiyah Surakarta, Telkom University, and the Indonesian Scholarship and Research Support Foundation. The crawler checks configured providers; an unfamiliar programme layout, application path, or time zone requires a source update.

Other Opportunities includes research calls from Universitas Andalas and Universitas Hasanuddin. The worker follows official announcements. Some calls require an institutional affiliation or an account with the provider.

Competitions tracks Techcomfest Web Application, Tech League Software Development, Makassar Hackathon, the ICPC Indonesia National Contest, and UGM’s National Networking Competition. The worker checks each organizer’s published registration window and signup route. The Makassar adapter reads the public event schedule embedded in the site’s JavaScript asset as text.

The worker uses HTTP and explicit rules for verification and classification. It does not call Gemini, OpenRouter, or other model APIs. It matches publishing records and application paths, checks status and deadlines, and records evidence for each opportunity. See the [verification page](http://localhost:3000/verification) for source examples and the latest run. If a job lacks a supported discipline or verifiable employment type, it stays out of the catalogue. Unknown work mode stays unclassified.
