"""Build Pyxida's job-board registry with a polite Scrapling spider.

Usage: uv run python spider.py [output.json]
"""

import json
import logging
import sys
from pathlib import Path

from scrapling.fetchers import FetcherSession
from scrapling.spiders import Request, Response, Spider

from boards import (
    KALIBRR_QUERIES,
    board_url,
    extract_boards,
    extract_listings,
    kalibrr_companies,
    kalibrr_search_url,
    summarise,
)

HERE = Path(__file__).parent
DEFAULT_OUTPUT = HERE.parent / "src" / "server" / "boards.json"
USER_AGENT = "PyxidaBot/0.1 (+https://github.com/faiqunnabil/pyxida)"
RAW = "https://raw.githubusercontent.com"
MAX_KALIBRR_RESULTS = 1000
SEEDS = [
    f"{RAW}/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
    f"{RAW}/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json",
    f"{RAW}/SimplifyJobs/Summer2024-Internships/dev/.github/scripts/listings.json",
    f"{RAW}/vanshb03/Summer2026-Internships/dev/README.md",
    f"{RAW}/speedyapply/2026-SWE-College-Jobs/main/README.md",
    f"{RAW}/poteto/hiring-without-whiteboards/main/README.md",
]


class BoardSpider(Spider):
    name = "pyxida-boards"
    robots_txt_obey = True
    concurrent_requests = 6
    concurrent_requests_per_domain = 2
    download_delay = 0.5
    max_blocked_retries = 2
    logging_level = logging.INFO

    def configure_sessions(self, manager) -> None:
        manager.add(
            "default",
            FetcherSession(impersonate=None, stealthy_headers=False, headers={"User-Agent": USER_AGENT}, timeout=30),
        )

    async def start_requests(self):
        for url in SEEDS:
            yield Request(url, callback=self.parse)
        for text in KALIBRR_QUERIES:
            yield Request(kalibrr_search_url(text), callback=self.parse_kalibrr, meta={"text": text, "offset": 0})

    async def parse(self, response: Response):
        if response.status != 200:
            self.logger.warning("seed %s returned HTTP %s", response.url, response.status)
            return
        text = response.body.decode("utf8", errors="replace")
        found = extract_listings(json.loads(text)) if response.url.endswith(".json") else extract_boards(text)
        for (ats, slug), company in found.items():
            yield Request(board_url(ats, slug), callback=self.parse_board, meta={"board": (ats, slug, company)})

    async def parse_board(self, response: Response):
        if response.status != 200:
            return
        ats, slug, company = response.meta["board"]
        try:
            payload = json.loads(response.body)
        except ValueError:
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

    async def is_blocked(self, response: Response) -> bool:
        return response.status == 429 or response.status >= 500


def write_registry(items: list[dict], output: Path) -> int:
    boards = {(item["ats"], item["board"].lower()): item for item in items}
    ordered = sorted(boards.values(), key=lambda item: (item["ats"], item["board"].lower()))
    output.write_text(json.dumps(ordered, indent=1, ensure_ascii=False) + "\n", encoding="utf8")
    return len(ordered)


if __name__ == "__main__":
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUTPUT
    result = BoardSpider().start()
    count = write_registry(list(result.items), output)
    indonesian = sum(item["indonesia"] for item in result.items)
    print(json.dumps({"boards": count, "indonesia": indonesian, "requests": result.stats.requests_count}))
