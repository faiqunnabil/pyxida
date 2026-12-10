# Pyxida

> Verified tech internships, jobs, scholarships, competitions and conferences in Indonesia and abroad, checked against official sources.

[![CI](https://github.com/faiqunnabil/pyxida/actions/workflows/ci.yml/badge.svg)](https://github.com/faiqunnabil/pyxida/actions/workflows/ci.yml)
![Node.js 24](https://img.shields.io/badge/node-24-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL 18](https://img.shields.io/badge/postgres-18-4169E1?logo=postgresql&logoColor=white)
![TanStack Start](https://img.shields.io/badge/TanStack-Start-FF4154)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/catalog-dark.png">
  <img alt="The Pyxida catalogue with search, location and field filters, and featured opportunities" src=".github/assets/catalog-light.png">
</picture>

Pyxida is an English-language catalogue of opportunities in software engineering, mobile development, cloud and infrastructure, networking, IoT, UI/UX design, product and project management, and 2D art. A worker crawls official job boards, programme pages, and feeds, and publishes a listing only after it has matched the official listing and its application page. Anything it cannot verify stays out.

## Features

- **Ten categories:** internships, full-time and contract jobs, conferences, student exchanges, scholarships, fellowships, workshops, competitions, and other calls such as research funding.
- **1,400+ job boards:** 33 curated employers plus a registry of Greenhouse, Lever, Ashby, Workable, Recruitee, Teamtailor, and Kalibrr boards that rebuilds itself every week.
- **Evidence on every listing:** the source, the official listing, the application page, and the deadline check, each linked.
- **Search** that ranks title matches first, accepts words in any order, tolerates small typos, and supports `"exact phrases"`, `-exclusions`, and `or`.
- **Filters:** Indonesia or international, field, deadline window, and work mode including "Remote, open to Indonesia", and "Fresh graduate friendly" jobs, with "New" badges for listings first seen in the last 48 hours and "Closes in N days" badges for the last three days. Search and filters live in the URL, so any view can be shared or bookmarked.
- **Organization pages** at `/company/<name>` with every open opportunity from one organization.
- **Upcoming programmes** at `/upcoming`: when LPDP, Beasiswa Indonesia Bangkit, Beasiswa Unggulan, Australia Awards, Chevening, Rekrutmen Bersama BUMN, and MagangHub usually open, each past round linked to its source, with calendar reminders a week before the expected date.
- **Listing pages** with similar opportunities, link previews for chat apps and social sites, and a link to report a wrong listing as a GitHub issue.
- **Saved listings** kept in the browser, without an account, at `/saved`, with one calendar file for all their deadlines.
- **Feeds:** RSS at `/feed.xml` and an iCalendar deadline feed at `/calendar.ics`. Both take the same filters as the catalogue (`category`, `q`, `region`, `field`, `mode`, `level`, `due`), so "Follow this search" works as an alert without an account.
- **Ask Pyxida:** an assistant that answers questions through tool calls over the same search as the catalogue.
- **Indonesian interface** under `/id/`, such as `/id/internships`, with a header link that switches the same page between English and Indonesian. Listing text stays as the organizer published it.
- **Accessible by default:** follows the system light or dark setting with a header toggle that remembers your choice, respects reduced motion, and is checked against WCAG 2 AA in CI.

## Quick start

Requires Docker with Compose v2.

```powershell
Copy-Item .env.example .env   # then set POSTGRES_PASSWORD
docker compose up -d --build
docker compose logs -f worker
```

Open [localhost:3000](http://localhost:3000). Compose runs the migrations, then starts the web server, the crawler, and the board registry service. The catalogue starts empty and fills source by source during the first crawl, which takes over an hour with the full registry. `docker compose down` stops the stack and keeps the database volume.

Run one crawl by hand with `docker compose run --rm worker npm run crawl`. Logs show each source's status, counts, rejection reasons, and duration.

## Configuration

| Variable                    | Default                 | Purpose                                                                                                          |
| --------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`         | none, required          | Password for the local database.                                                                                 |
| `PYXIDA_PORT`               | `3000`                  | Host port for the web server.                                                                                    |
| `CRAWL_INTERVAL_MINUTES`    | `180`                   | Wait between the end of one crawl and the start of the next.                                                     |
| `REGISTRY_INTERVAL_DAYS`    | `7`                     | How often the board registry is rebuilt, from 1 to 30.                                                           |
| `GEMINI_API_KEY`            | empty                   | Turns on the [AI features](#ai-features). Without it, Pyxida runs on rule-based verification only.               |
| `GEMINI_MODEL`              | `gemini-3.5-flash-lite` | Any Gemini model with structured output and function calling.                                                    |
| `GEMINI_FREE_TIER`          | `true`                  | Set to `false` on a paid Gemini project to review every listing and lift the per-minute pacing.                  |
| `ASSISTANT_DAILY_CALLS`     | `20`                    | Model calls the assistant may make per UTC day, so visitors cannot spend the quota the worker needs.             |
| `BASE_PATH`                 | `/`                     | Build-time path to serve the site under, such as `/pyxida/`. Rebuild the web image after changing it.            |
| `PUBLIC_URL`                | empty                   | The site's public address, path included, such as `https://example.com/pyxida`, used for feed and Discord links. |
| `DISCORD_WEBHOOK_URL`       | empty                   | A Discord channel webhook for [notifications](#discord-notifications). Keep it secret.                           |
| `DISCORD_ALERT_WEBHOOK_URL` | `DISCORD_WEBHOOK_URL`   | A separate webhook for source alerts, so a public channel only gets listings.                                    |

### Discord notifications

After each crawl, the worker posts the listings first seen in that crawl to `DISCORD_WEBHOOK_URL`, ten to a message and at most 30 per crawl, each linked to its page on `PUBLIC_URL` or, without it, to the official listing. The first crawl on an empty database posts nothing, since everything is new. It also posts when a source that worked fails two crawls in a row, and again when it works. Posts never mention `@everyone`, roles, or users. In Discord, create the webhook under the channel's Settings, Integrations, Webhooks, put it in `.env`, and check it with `npm run discord:test`. A value that is not a `discord.com/api/webhooks/` address is ignored.

## Deployment

The Compose stack runs on any host with Docker, the Compose plugin, and buildx. The web server listens on `127.0.0.1:${PYXIDA_PORT}`, so put a reverse proxy in front of it.

1. On the server, create the deploy folder (default `~/pyxida`) and a `.env` from `.env.example` with a strong `POSTGRES_PASSWORD`. To serve under a path, set `BASE_PATH=/pyxida/` and `PUBLIC_URL=https://example.com/pyxida`.
2. From a checkout, copy a commit and rebuild: `DEPLOY_HOST=user@host DEPLOY_PORT=22 sh deploy/deploy.sh main`. The script sends the tracked files only, keeps the server's `.env`, and runs `docker compose up -d --build`.
3. For nginx, copy [`deploy/nginx-pyxida.conf`](deploy/nginx-pyxida.conf) to `/etc/nginx/snippets/pyxida.conf`, add `include /etc/nginx/snippets/pyxida.conf;` to the site's `server` block, then run `sudo nginx -t && sudo systemctl reload nginx`. The snippet assumes TLS ends at a proxy in front of nginx and passes its `X-Forwarded-Proto` on.

## How verification works

The worker prefers official job-board APIs and uses targeted HTML adapters for institution pages. API listings publish the employer's own fields. HTML adapters need corroboration from a separate official or reviewed page. Every listing must have a supported field, a verifiable employment type, a reachable application path on the organizer's domain or an official form host, and a deadline that has not passed. A listing disappears once it expires or goes 24 hours without being verified again. A listing still on its board keeps its last verification for 6 to 12 hours, different for each listing, so each crawl re-checks only part of the catalogue. A source that cannot be reached keeps its listings until they expire. Unknown work mode stays unclassified instead of being guessed from a city name. A remote role counts as open to Indonesia only when its location is generic (remote, worldwide, APAC, Asia) and its text names Indonesia or hires worldwide or in Asia without a residency, work-permit, or "US only" rule; anything unclear counts as not open.

The crawler follows `robots.txt` and crawl delays, keeps a minimum gap between requests to each host, only connects to public addresses, and checks every DNS answer at connect time. A PostgreSQL advisory lock keeps two workers from replacing the catalogue at once. The [verification page](http://localhost:3000/verification) shows the latest run, its duration, the slowest sources, and sources that published nothing recently.

### Search

Search, filters, sorting, and paging run in PostgreSQL, and each page loads 15 listings at a time. A generated `tsvector` column weights the title above the organization, subtype, and field, then location, then description, and a GIN index serves `websearch_to_tsquery`. When the full-text query finds nothing for a word, `pg_trgm` word similarity (threshold 0.5) on the title, organization, and location catches typos and partial words. Every word must match one way or the other. Each word, or a known phrase such as "keamanan siber", also matches its English and Indonesian alternatives (magang and internship, jaringan and network), and filler words such as "lowongan" are dropped. Queries with quotes, `-word`, or `or` use full-text search only, so exclusions stay exact.

### Sources

| Kind                         | Examples                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Job boards                   | 33 curated employers and the [board registry](#board-registry), capped at five jobs per registry board with Indonesian boards first |
| Feeds                        | Kalibrr for Indonesian roles, CTFtime for capture-the-flag contests, confs.tech for calls for papers                                |
| National programmes          | MagangHub, the Kemdiktisaintek internship programme, the BUMN joint recruitment, Bangkit                                            |
| Scholarships and fellowships | Chevening, Fulbright Indonesia, Universitas Muhammadiyah Surakarta, Telkom University, Palantir, CERN Openlab                       |
| Competitions                 | Techcomfest, Tech League, Makassar Hackathon, ICPC Indonesia, UGM National Networking Competition                                   |
| Research calls               | Universitas Andalas, Universitas Hasanuddin                                                                                         |

National programmes open once or twice a year, so they appear only while registration is open. Glints, JobStreet, Karir.com, SmartRecruiters, and Amazon are not crawled because their `robots.txt` disallows the pages Pyxida would need.

### Board registry

A [Scrapling](https://github.com/D4Vinci/Scrapling) spider in `registry/` lists public job boards that currently publish at least one role in a supported field. It reads the open internship and new-grad lists from SimplifyJobs, vanshb03, speedyapply, and hiring-without-whiteboards, checks every Greenhouse, Lever, Ashby, Workable, Recruitee, and Teamtailor board they link, and also checks the Greenhouse, Lever, and Ashby company lists from [job-board-aggregator](https://github.com/Riley-Dorrington/job-board-aggregator) (MIT). For Indonesian employers it pages through every open job on Kalibrr, reads Workable's job search for Indonesia, and tries each name in `registry/indonesia.txt` as a board on every supported ATS. A board counts as Indonesian when one of its supported roles is in an Indonesian city. Workable's search does not name an employer's board, so the spider tries the employer's domain and name as the account and keeps one only when Workable gives it the same company name. Workable blocks an address for minutes after a burst, so every Workable account is checked last, one at a time, four seconds apart. It identifies itself as `PyxidaBot` and does not impersonate a browser.

In Compose, the `registry` service rebuilds the list on launch and every `REGISTRY_INTERVAL_DAYS` days into a shared volume, and the worker reads the latest copy at the start of each crawl. A rebuild that finds fewer than half the boards already listed is discarded. Until the first rebuild finishes, the worker uses the copy bundled in `src/server/boards.json`. To refresh that copy by hand, with Python 3.12 and [uv](https://docs.astral.sh/uv/):

```sh
cd registry
uv sync
uv run python spider.py
```

### AI features

Pyxida calls Google's [Gemini API](https://ai.google.dev/gemini-api/docs) through its OpenAI-compatible endpoint, with a key from [Google AI Studio](https://aistudio.google.com/apikey). Free-tier limits are set per project and model; check them on the [rate limit page](https://aistudio.google.com/rate-limit). On the free tier the worker paces itself to 10 requests a minute. After a daily-quota error it stops calling the model until the quota resets at midnight Pacific time. Responses are cached for 30 days. The assistant stops after `ASSISTANT_DAILY_CALLS` model calls a day (each question takes up to four), leaving the rest of the quota for the worker.

- **Official page extraction.** For programme sites without a feed, the model picks listing links by number and quotes the deadline sentence. A call is published only if the quote appears word for word on the page, the parsed date matches, and the application link is one the page offers.
- **Listing review.** Listings are checked for closure notices and fee requests, and get a short summary when the source has none. On the free tier, only jobs whose board omits the employment type are sent. A listing is dropped only when the model quotes the sentence that proves it.
- **Source discovery.** Once a week the model suggests official pages from what it already knows; it does not search the web, because the free tier does not include Google Search grounding. Each suggestion is fetched before it is kept. Sites on `.ac.id`, `.go.id`, `.edu`, and `.gov` are crawled automatically; others wait for approval with `npm run sources`.
- **Assistant.** [Ask Pyxida](http://localhost:3000/assistant) answers through tool calls over the current catalogue and links each opportunity it mentions, limited to 30 requests per five minutes per server.

## Development

Use Node.js 24.

```powershell
npm ci
git config core.hooksPath .githooks   # pre-commit runs the checks below
npm run check                         # oxlint, oxfmt, tsc, unit tests
npm run dev                           # web server on port 3000
npm run crawl                         # one crawl against the database in .env
```

Manage AI-discovered sources with `npm run sources -- list pending`, `approve <url>`, `reject <url>`, or `discover`. The registry spider has its own checks: `uv run ruff check` and `uv run pytest` in `registry/`. Run `npm audit` to check dependency advisories.

End-to-end tests run Playwright in desktop and mobile Chromium against a built server and a database seeded with fixtures. They cover search, listing details, organization pages, and an axe WCAG 2 AA scan in light and dark mode. The seed refuses any database whose name does not end in `_e2e`.

```powershell
npx playwright install chromium-headless-shell
$env:PGDATABASE = 'pyxida_e2e'
npx tsx scripts/migrate.ts
npm run e2e:seed
npm run build
npm run test:e2e
```

### Project structure

```text
src/routes/        pages: catalogue sections, listing, organization, verification, assistant, feeds
src/components/    catalogue screen and result list
src/i18n.ts        English and Indonesian interface text and the /id/ URL rewrite
src/server/        crawler sources, verification, classification, AI calls, database access
scripts/           crawl and source commands, migrations, unit tests
registry/          Scrapling spider that builds the board registry (Python)
db/                SQL migrations
e2e/               Playwright tests and fixture seed
```

### Why these choices

TanStack Start serves the React catalogue and reads PostgreSQL on the server, so the browser never talks to the database. PostgreSQL gives the worker transactions, uniqueness constraints, and simple filters by deadline, category, field, and work mode, while evidence is stored as JSON in the same row. The crawler is plain HTTP with explicit rules so every published listing can be explained; the model is only used where a rule cannot decide, and its answers are checked against quotes from the page.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
