# Changelog

All notable changes to this project will be documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- About three times as many job boards: the registry now checks the Greenhouse, Lever, and Ashby company lists from job-board-aggregator, pages through every Kalibrr job, tries a list of Indonesian employers on every supported ATS, and counts more Indonesian cities. The worker crawls eight sources at a time.
- An Indonesian interface under `/id/`, with a language link in the header that opens the same page in the other language. Dates follow the Indonesian format and the assistant suggests questions in Indonesian.
- `BASE_PATH` to serve the site under a path such as `/pyxida/`, `PUBLIC_URL` for absolute feed links, an nginx snippet, and `deploy/deploy.sh` to ship a commit to a Docker host.
- Discord notifications: new listings after each crawl, and alerts when a source fails two crawls in a row or works again, with `npm run discord:test` to check the webhook.
- Mobile development, UI/UX design, and product and project management fields, with the registry and Kalibrr searching for those roles.
- A "Fresh graduate friendly" filter for jobs with junior, associate, or graduate titles, or listings that welcome fresh graduates or ask for under two years of experience. The assistant can apply it too.
- Search that matches Indonesian and English words alike, such as magang and internship, beasiswa and scholarship, or keamanan siber and cybersecurity.
- Beasiswa Unggulan, Australia Awards, and Chevening on the upcoming programmes page.
- An upcoming programmes page for seasonal national programmes, with sourced past rounds, expected next openings, and iCalendar reminders at `/upcoming.ics`.
- Workable, Recruitee, and Teamtailor boards in the job-board registry and the worker, and Indonesian employers found through Workable's job search.
- A "Remote, open to Indonesia" work arrangement filter for remote roles that hire worldwide or in Asia without residency or work-permit rules.
- RSS and calendar feeds that follow the catalogue's search and filters, linked as "Follow this search".
- Saved listings kept in the browser at `/saved`, with a calendar export of their deadlines.
- Similar opportunities, link preview tags, and a "Report a problem" link on each listing page.
- "Closes in N days" badges for listings that close within three days.
- An MIT license.
- A dark mode toggle in the header that overrides the system setting and is remembered across visits.
- Catalogue search in PostgreSQL with weighted full-text ranking, typo tolerance through `pg_trgm`, and `"phrases"`, `-exclusions`, and `or`.
- Search and filters are kept in the page URL, so a filtered view can be shared or bookmarked.
- Organization pages at `/company/<name>` listing every open opportunity from that organization, linked from each listing.
- Dark mode that follows the system setting, and short page and list transitions that stop when reduced motion is requested.
- Playwright end-to-end tests in desktop and mobile Chromium, with axe WCAG 2 AA checks in light and dark mode, run in CI against a seeded database.
- Crawl duration and the five slowest sources of the latest crawl on the verification page.
- Official pages for the Kemdiktisaintek internship programme, the BUMN joint recruitment, and Bangkit.
- Programmer, mobile developer, QA, tester, and system administrator roles in the software and cloud fields.
- A job-board registry of 1,297 public Greenhouse, Lever, Ashby, and Kalibrr company boards, built by a Scrapling spider in `registry/`, with Indonesian employers crawled first.
- A Compose `registry` service that rebuilds the board registry every `REGISTRY_INTERVAL_DAYS` days into a shared volume the worker reads on each crawl.
- RSS feeds and iCalendar deadline feeds for the whole catalogue or one category, and an "Add deadline to calendar" button on each listing.
- A "New" badge for listings first seen in the last 48 hours, a "Newest first" sort, and a deadline filter for the next 7 or 30 days.
- Job descriptions taken from the listing's own role sentences when the source gives none.
- A list of sources that passed no listings in recent crawls on the verification page.
- An Ask Pyxida assistant that answers from the current catalogue through OpenRouter tool calls.
- AI extraction of open calls from official programme pages, published only after quote, date, and link checks.
- AI review of verified listings for closure notices and fee requests, with summaries and quoted employment types.
- Weekly AI web search for new official sources, with a `npm run sources` command to approve or reject them.
- Kalibrr, CTFtime, and confs.tech feeds, plus job boards from 22 more employers.
- Official Indonesian competition sources for software development, competitive programming, and networking.
- Indonesian research calls in Other Opportunities.
- A dedicated Competitions category that preserves existing listing URLs.
- A Pyxida compass favicon and latest-crawl statistics on the verification page.
- Automatic discovery of programme editions from official directories and recurring scholarship pages.
- Scholarship sources from Universitas Muhammadiyah Surakarta, Telkom University, and the Indonesian Scholarship and Research Support Foundation.
- Indonesian catalog, official-source verification, and a local Docker Compose stack.
- Full-time and contract jobs, five field filters, and explicit work-mode sections for internships and full-time jobs.
- PostgreSQL migrations, linting, formatting, and automated checks.
- Dedicated Scholarships, Fellowships, and Workshops pages and a verification report with the current refresh interval.

### Changed

- AI features now run on Google's Gemini API instead of OpenRouter. Set `GEMINI_API_KEY`, and optionally `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) and `GEMINI_FREE_TIER`. `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, and `OPENROUTER_FALLBACK_MODELS` are no longer read. Source discovery now suggests pages from the model's own knowledge instead of a web search.
- The assistant's question field colours Markdown as you type: headings, list markers, bold, italics, links, and code. Your own messages in the conversation render as Markdown too.
- Assistant replies render as Markdown, with headings, numbered and nested lists, code, and tables. Raw HTML, images, and links outside the catalogue are still not rendered.
- Catalogue filters are one row of dropdowns with a "Reset filters" link, sorting sits next to the result count, and empty featured lists are hidden.
- The assistant's question field grows with its text instead of offering a resize handle.
- Form controls have borders with at least 3:1 contrast, and the dark-mode accent is softer.
- The footer credits Ablebil as the builder and maintainer.

- The worker re-checks each listing every 6 to 12 hours instead of on every crawl, spreading the page fetches across crawls.
- The assistant searches with the catalogue's full-text and typo-tolerant ranking.
- Catalogue pages load 15 listings at a time from the server instead of the whole catalogue, so the first page sends about 26 KB instead of 1.25 MB.
- Listing pages fetch only their own listing from the server instead of the whole catalogue.
- Catalogue pages receive only the fields the list shows, which cuts the page data by about 60%.
- Default to the free `nvidia/nemotron-3.5-super-vl:free` model, pace requests to the free-tier limits, and use it only for jobs without a stated employment type.
- Contract Jobs show the work arrangement filter.
- Use English throughout the catalogue and keep redirects for the previous page URLs.

### Fixed

- The worker no longer keeps every page it fetched in memory until a crawl ends, which exhausted a 4 GB server. Each Compose service now has a memory limit, so a leak restarts one container instead of freezing the host.
- A source that could not be reached no longer removes all of its listings at once; they expire after 24 hours like any other unverified listing.
- Listing pages with an empty `#content` skip-link target before `<main>` are read from the main content.
- The same role posted twice at one location by one organization appears once.
- Labelled jobs fill each board's cap before unlabelled ones, so internships are no longer crowded out when AI review is on.
- The Telkom University scholarship verifies against its client-rendered signup page.
- The assistant always answers within four rounds and keeps catalogue links that contain spaces.
- Listing review ignores conversational model summaries, and failed source discovery waits a week instead of retrying every crawl.
- Treat `robots.txt` client errors as unrestricted and follow its redirects, as RFC 9309 describes, which restores the Ashby boards.

### Removed

- SmartRecruiters boards and Amazon Jobs, whose `robots.txt` disallows crawling the API or application sign-in pages.

### Security

- The assistant makes at most `ASSISTANT_DAILY_CALLS` model calls per day (20 by default), so anonymous visitors can no longer use up the free model quota the worker relies on.
- The crawler connects only to public IP addresses and validates every redirect, including `robots.txt` redirects.
- The assistant renders only links to catalogue pages.
