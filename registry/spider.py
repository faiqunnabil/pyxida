"""Build Pyxida's job-board registry with a polite Scrapling spider.

Usage: uv run python spider.py [--watch] [output.json]

The output defaults to $BOARD_REGISTRY_PATH, then to src/server/boards.json. With --watch it rebuilds
every $REGISTRY_INTERVAL_DAYS days (default 7).
"""

import json
import logging
import os
import sys
import time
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
MIN_KEPT_SHARE = 0.5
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
    result = BoardSpider().start()
    boards = write_registry(list(result.items), output)
    return {
        "event": "registry_built",
        "boards": len(boards),
        "indonesia": sum(board["indonesia"] for board in boards),
        "requests": result.stats.requests_count,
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
