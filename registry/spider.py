"""Build Pyxida's job-board registry with a polite Scrapling spider.

Usage: uv run python spider.py [--watch] [output.json]

The output defaults to $BOARD_REGISTRY_PATH, then to src/server/boards.json. With --watch it rebuilds
every $REGISTRY_INTERVAL_DAYS days (default 7).
"""

import asyncio
import json
import logging
import os
import sys
import time
import xml.etree.ElementTree as ElementTree
from pathlib import Path

from scrapling.fetchers import FetcherSession
from scrapling.spiders import Request, Response, Spider

from boards import (
    KALIBRR_QUERIES,
    board_url,
    extract_boards,
    extract_listings,
    guessed_boards,
    kalibrr_companies,
    kalibrr_search_url,
    same_company,
    slug_list,
    summarise,
    teamtailor_feed,
    workable_companies,
    workable_search_url,
    workable_slugs,
)

HERE = Path(__file__).parent
DEFAULT_OUTPUT = HERE.parent / "src" / "server" / "boards.json"
USER_AGENT = "PyxidaBot/0.1 (+https://github.com/faiqunnabil/pyxida)"
RAW = "https://raw.githubusercontent.com"
MAX_KALIBRR_RESULTS = 3000
MAX_WORKABLE_PAGES = 100
WORKABLE_DELAY = 4.0
WORKABLE_BACKOFF = 60.0
MIN_KEPT_SHARE = 0.5
SEEDS = [
    f"{RAW}/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
    f"{RAW}/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json",
    f"{RAW}/SimplifyJobs/Summer2024-Internships/dev/.github/scripts/listings.json",
    f"{RAW}/vanshb03/Summer2026-Internships/dev/README.md",
    f"{RAW}/speedyapply/2026-SWE-College-Jobs/main/README.md",
    f"{RAW}/poteto/hiring-without-whiteboards/main/README.md",
]
SLUG_LISTS = {
    ats: f"{RAW}/Riley-Dorrington/job-board-aggregator/main/data/{ats}_companies.json"
    for ats in ("greenhouse", "lever", "ashby")
}
INDONESIAN_EMPLOYERS = HERE / "indonesia.txt"


class BoardSpider(Spider):
    name = "pyxida-boards"
    robots_txt_obey = True
    concurrent_requests = 6
    concurrent_requests_per_domain = 2
    download_delay = 0.5
    max_blocked_retries = 2
    logging_level = logging.INFO

    def __init__(self) -> None:
        super().__init__()
        self.workable: dict[str, tuple[str, bool]] = {}

    def _board(self, ats: str, slug: str, company: str) -> Request | None:
        """A board request, except Workable accounts, which are saved for the slow WorkableSpider pass."""
        if ats == "workable":
            self.workable.setdefault(slug, (company, False))
            return None
        return Request(board_url(ats, slug), callback=self.parse_board, meta={"board": (ats, slug, company)})

    def configure_sessions(self, manager) -> None:
        manager.add(
            "default",
            FetcherSession(impersonate=None, stealthy_headers=False, headers={"User-Agent": USER_AGENT}, timeout=30),
        )

    async def start_requests(self):
        for url in SEEDS:
            yield Request(url, callback=self.parse)
        for ats, url in SLUG_LISTS.items():
            yield Request(url, callback=self.parse_slug_list, meta={"ats": ats})
        for ats, slug in guessed_boards(INDONESIAN_EMPLOYERS.read_text(encoding="utf8")):
            if request := self._board(ats, slug, ""):
                yield request
        for text in KALIBRR_QUERIES:
            yield Request(kalibrr_search_url(text), callback=self.parse_kalibrr, meta={"text": text, "offset": 0})
        yield Request(workable_search_url(), callback=self.parse_workable_search, meta={"page": 1})

    async def parse(self, response: Response):
        if response.status != 200:
            self.logger.warning("seed %s returned HTTP %s", response.url, response.status)
            return
        text = response.body.decode("utf8", errors="replace")
        found = extract_listings(json.loads(text)) if response.url.endswith(".json") else extract_boards(text)
        for (ats, slug), company in found.items():
            yield self._board(ats, slug, company)

    async def parse_slug_list(self, response: Response):
        if response.status != 200:
            self.logger.warning("slug list %s returned HTTP %s", response.url, response.status)
            return
        try:
            payload = json.loads(response.body)
        except ValueError:
            return
        for ats, slug in slug_list(response.meta["ats"], payload):
            yield Request(board_url(ats, slug), callback=self.parse_board, meta={"board": (ats, slug, "")})

    async def parse_board(self, response: Response):
        if response.status != 200:
            return
        ats, slug, company = response.meta["board"]
        try:
            payload = (
                teamtailor_feed(response.body.decode("utf8")) if ats == "teamtailor" else json.loads(response.body)
            )
        except (ValueError, ElementTree.ParseError):
            return
        entry = summarise(ats, slug, company, payload)
        if entry:
            yield entry

    async def parse_kalibrr(self, response: Response):
        if response.status != 200:
            return
        payload = json.loads(response.body)
        for code, company in kalibrr_companies(payload).items():
            yield {"ats": "kalibrr", "board": code, "company": company, "indonesia": True}
        if response.meta["offset"] == 0:
            total = min(int(payload.get("count") or 0), MAX_KALIBRR_RESULTS)
            for offset in range(100, total, 100):
                yield Request(
                    kalibrr_search_url(response.meta["text"], offset),
                    callback=self.parse_kalibrr,
                    meta={**response.meta, "offset": offset},
                )

    async def parse_workable_search(self, response: Response):
        if response.status != 200:
            return
        payload = json.loads(response.body)
        for company, website in workable_companies(payload).items():
            for slug in workable_slugs(company, website):
                self.workable.setdefault(slug, (company, True))
        token = payload.get("nextPageToken")
        if token and response.meta["page"] < MAX_WORKABLE_PAGES:
            yield Request(
                workable_search_url(token),
                callback=self.parse_workable_search,
                meta={"page": response.meta["page"] + 1},
            )

    async def parse_workable_account(self, response: Response):
        """A guessed account counts only when Workable names it after the employer the search listed."""
        if response.status != 200:
            return
        _, slug, company = response.meta["board"]
        try:
            payload = json.loads(response.body)
        except ValueError:
            return
        if isinstance(payload, dict) and same_company(str(payload.get("name", "")), company):
            entry = summarise("workable", slug, company, payload)
            if entry:
                yield entry

    async def is_blocked(self, response: Response) -> bool:
        return response.status == 429 or response.status >= 500


class WorkableSpider(BoardSpider):
    """Workable accounts, one at a time: apply.workable.com blocks an IP for minutes after a burst."""

    name = "pyxida-workable"
    concurrent_requests = 1
    concurrent_requests_per_domain = 1
    download_delay = WORKABLE_DELAY
    max_blocked_retries = 5

    def __init__(self, accounts: dict[str, tuple[str, bool]]) -> None:
        super().__init__()
        self.accounts = accounts

    async def start_requests(self):
        for slug, (company, must_match) in self.accounts.items():
            yield Request(
                board_url("workable", slug),
                callback=self.parse_workable_account if must_match else self.parse_board,
                meta={"board": ("workable", slug, company)},
            )

    async def retry_blocked_request(self, request: Request, response: Response) -> Request:
        await asyncio.sleep(WORKABLE_BACKOFF * 2 ** (request._retry_count - 1))
        return request


class RegistryShrankError(Exception):
    pass


def _board_count(path: Path) -> int:
    try:
        rows = json.loads(path.read_text(encoding="utf8"))
    except (OSError, ValueError):
        return 0
    return len(rows) if isinstance(rows, list) else 0


def write_registry(items: list[dict], output: Path) -> list[dict]:
    """Atomically replace the registry, unless the new crawl found under half the boards it already lists."""
    boards = {(item["ats"], item["board"].lower()): item for item in items}
    ordered = sorted(boards.values(), key=lambda item: (item["ats"], item["board"].lower()))
    previous = _board_count(output)
    if len(ordered) < previous * MIN_KEPT_SHARE:
        raise RegistryShrankError(f"found {len(ordered)} boards, keeping the existing {previous}")
    staging = output.with_name(f"{output.name}.tmp")
    staging.write_text(json.dumps(ordered, indent=1, ensure_ascii=False) + "\n", encoding="utf8")
    os.replace(staging, output)
    return ordered


def build(output: Path) -> dict:
    spider = BoardSpider()
    result = spider.start()
    workable = WorkableSpider(spider.workable).start()
    boards = write_registry([*result.items, *workable.items], output)
    return {
        "event": "registry_built",
        "boards": len(boards),
        "indonesia": sum(board["indonesia"] for board in boards),
        "requests": result.stats.requests_count + workable.stats.requests_count,
    }


def main(argv: list[str]) -> int:
    watch = "--watch" in argv
    paths = [arg for arg in argv if not arg.startswith("--")]
    output = Path(paths[0] if paths else os.environ.get("BOARD_REGISTRY_PATH") or DEFAULT_OUTPUT)
    days = float(os.environ.get("REGISTRY_INTERVAL_DAYS", "7"))
    if watch and not 1 <= days <= 30:
        print("REGISTRY_INTERVAL_DAYS must be from 1 to 30.", file=sys.stderr)
        return 2
    while True:
        try:
            print(json.dumps(build(output)), flush=True)
        except Exception as error:
            print(json.dumps({"event": "registry_failed", "reason": str(error)}), file=sys.stderr, flush=True)
            if not watch:
                return 1
        if not watch:
            return 0
        time.sleep(days * 86_400)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
