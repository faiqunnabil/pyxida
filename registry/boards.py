"""Find public ATS job boards in seed lists and summarise their open feeds."""

import re
import xml.etree.ElementTree as ElementTree
from urllib.parse import unquote, urlencode, urlparse

SLUG = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$")

BOARD_URL = re.compile(
    r"https?://(?:"
    r"(?:job-boards|boards)\.greenhouse\.io/(?:embed/job_board\?for=)?(?P<greenhouse>[A-Za-z0-9_-]+)"
    r"|jobs\.lever\.co/(?P<lever>[A-Za-z0-9_-]+)"
    r"|jobs\.ashbyhq\.com/(?P<ashby>[A-Za-z0-9_%.-]+)"
    r"|apply\.workable\.com/(?P<workable>[A-Za-z0-9_-]+)"
    r"|(?P<recruitee>[A-Za-z0-9-]+)\.recruitee\.com\b"
    r"|(?P<teamtailor>[A-Za-z0-9-]+)\.teamtailor\.com\b"
    r")"
)
MARKDOWN_LINK = re.compile(r"\[([^\]\[<>]{2,80})\]\((https?://[^)\s]+)\)")
GUESS_ATS = ("greenhouse", "lever", "ashby", "workable", "recruitee", "teamtailor")
RESERVED = {"embed", "v1", "api", "jobs", "job_app", "b", "meeting", "search", "j", "www", "app", "career", "careers"}

TECH_ROLE = re.compile(
    r"\b(?:software|backend|back[- ]end|frontend|front[- ]end|full[- ]?stack|web develop\w*|developer|"
    r"devops|devsecops|site reliability|sre|cloud|infrastructure|platform engineer\w*|kubernetes|"
    r"network\w*|embedded|firmware|iot|2d (?:artist|animator|illustrator)|programmer|"
    r"(?:qa|test|quality assurance|mobile|android|ios) engineer|tester|sdet|"
    r"system administrator|sysadmin|ui ?/ ?ux|ux|ui designer|product designer|user experience|"
    r"product (?:manager|owner)|(?:technical|it|software) project manager|scrum master|"
    r"flutter|react native|kotlin|swift)\b",
    re.I,
)
INDONESIA = re.compile(
    r"\b(?:indonesia|jakarta|bandung|surabaya|yogyakarta|jogja|bali|denpasar|medan|semarang|tangerang|bekasi|depok|bogor|"
    r"malang|makassar|batam|surakarta|palembang|balikpapan|pekanbaru|manado|pontianak|lampung|cikarang|karawang)\b",
    re.I,
)

KALIBRR_SEARCH = "https://www.kalibrr.com/kjs/job_board/search"
WORKABLE_SEARCH = "https://jobs.workable.com/api/v1/jobs"
KALIBRR_QUERIES = (
    "",
    "software engineer",
    "developer",
    "programmer",
    "backend",
    "frontend",
    "full stack",
    "web developer",
    "mobile developer",
    "android",
    "ios developer",
    "devops",
    "cloud engineer",
    "site reliability",
    "infrastructure",
    "network engineer",
    "network administrator",
    "system administrator",
    "iot",
    "embedded",
    "firmware",
    "2d artist",
    "ui ux designer",
    "product manager",
    "it project manager",
    "flutter developer",
    "magang it",
    "intern developer",
)


def board_url(ats: str, board: str) -> str:
    return {
        "greenhouse": f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs",
        "lever": f"https://api.lever.co/v0/postings/{board}?mode=json",
        "ashby": f"https://api.ashbyhq.com/posting-api/job-board/{board}",
        "workable": f"https://apply.workable.com/api/v1/widget/accounts/{board}",
        "recruitee": f"https://{board}.recruitee.com/api/offers/",
        "teamtailor": f"https://{board}.teamtailor.com/jobs.rss",
    }[ats]


def teamtailor_feed(xml: str) -> dict:
    """A Teamtailor jobs RSS feed as {"name", "jobs": [{"title", "link", "location"}]}."""
    if "<!DOCTYPE" in xml or "<!ENTITY" in xml:
        raise ElementTree.ParseError("feeds with a DTD are not parsed")
    channel = ElementTree.fromstring(xml).find("channel")
    if channel is None:
        return {"name": "", "jobs": []}
    space = {"tt": "https://teamtailor.com/locations"}
    jobs = []
    for item in channel.iter("item"):
        places = [
            ", ".join(filter(None, (place.findtext("tt:city", "", space), place.findtext("tt:country", "", space))))
            for place in item.iterfind("tt:locations/tt:location", space)
        ]
        jobs.append(
            {
                "title": item.findtext("title", "").strip(),
                "link": item.findtext("link", "").strip(),
                "location": " / ".join(filter(None, places)),
            }
        )
    return {"name": channel.findtext("title", "").strip(), "jobs": jobs}


def workable_search_url(page_token: str = "") -> str:
    return (
        f"{WORKABLE_SEARCH}?{urlencode({'location': 'Indonesia', **({'pageToken': page_token} if page_token else {})})}"
    )


def workable_companies(payload) -> dict[str, str]:
    """Employers with an Indonesian tech role on Workable's job search, mapped to their website."""
    found: dict[str, str] = {}
    for row in payload.get("jobs", []) if isinstance(payload, dict) else []:
        company = row.get("company") or {}
        place = row.get("location") or {}
        name = str(company.get("title") or "").strip()
        if (
            name
            and str(place.get("countryName", "")).lower() == "indonesia"
            and TECH_ROLE.search(str(row.get("title")))
        ):
            found.setdefault(name[:80], str(company.get("website") or ""))
    return found


def workable_slugs(name: str, website: str) -> list[str]:
    """Likely Workable account names for an employer: its domain label and its name, hyphenated or joined."""
    host = (urlparse(website if "//" in website else f"//{website}").hostname or "").removeprefix("www.")
    words = re.findall(r"[a-z0-9]+", re.sub(r"\b(?:pt|tbk|pte|ltd|inc|llc|limited|group)\b\.?", " ", name.lower()))
    guesses = [host.split(".")[0], "-".join(words), "".join(words)]
    return [slug for slug in dict.fromkeys(guesses) if SLUG.match(slug) and slug not in RESERVED]


def same_company(a: str, b: str) -> bool:
    return re.sub(r"[^a-z0-9]", "", a.lower()) == re.sub(r"[^a-z0-9]", "", b.lower())


def kalibrr_search_url(text: str, offset: int = 0) -> str:
    return f"{KALIBRR_SEARCH}?{urlencode({'limit': 100, 'offset': offset, 'text': text})}"


def kalibrr_companies(payload) -> dict[str, str]:
    """Kalibrr employers with an open, public, Indonesian role in a supported field, keyed by company code."""
    found: dict[str, str] = {}
    for row in payload.get("jobs", []) if isinstance(payload, dict) else []:
        company = row.get("company") or {}
        code = str(company.get("code", ""))
        place = (row.get("google_location") or {}).get("address_components") or {}
        if (
            SLUG.match(code)
            and row.get("visibility") == "public"
            and not row.get("apply_redirect_url")
            and row.get("application_end_date")
            and str(place.get("country", "")).lower() == "indonesia"
            and TECH_ROLE.search(str(row.get("name", "")))
        ):
            found.setdefault(code, str(company.get("name") or code).strip()[:80])
    return found


def _key(ats: str, slug: str) -> tuple[str, str] | None:
    slug = unquote(slug)
    if not SLUG.match(slug) or slug.lower() in RESERVED:
        return None
    return ats, slug.lower() if ats == "greenhouse" else slug


def extract_boards(text: str) -> dict[tuple[str, str], str]:
    """Map every (ats, board) linked in a seed document to a company name, or '' when none is given."""
    found: dict[tuple[str, str], str] = {}
    for match in BOARD_URL.finditer(text):
        ats = match.lastgroup
        key = _key(ats, match.group(ats)) if ats else None
        if key:
            found.setdefault(key, "")
    for name, url in MARKDOWN_LINK.findall(text):
        match = BOARD_URL.match(url)
        key = _key(match.lastgroup, match.group(match.lastgroup)) if match and match.lastgroup else None
        if key and not found.get(key):
            found[key] = name.strip()
    return found


def slug_list(ats: str, payload) -> dict[tuple[str, str], str]:
    """Boards from a seed that is a plain JSON list of one ATS's board slugs."""
    slugs = payload if isinstance(payload, list) else []
    return {key: "" for key in (_key(ats, slug) for slug in slugs if isinstance(slug, str)) if key}


def guessed_boards(names: str) -> dict[tuple[str, str], str]:
    """Every supported ATS tried for each slug in a newline-separated list; comment lines start with #."""
    slugs = [line.strip() for line in names.splitlines() if line.strip() and not line.lstrip().startswith("#")]
    return {key: "" for slug in slugs for ats in GUESS_ATS if (key := _key(ats, slug))}


def extract_listings(rows: list[dict]) -> dict[tuple[str, str], str]:
    """Boards named in Simplify's listings.json, keyed to the company that posted there."""
    found: dict[tuple[str, str], str] = {}
    for row in rows:
        for key in extract_boards(str(row.get("url", ""))):
            name = str(row.get("company_name", "")).strip()
            if name and not found.get(key):
                found[key] = name
            found.setdefault(key, "")
    return found


def _place(*parts) -> str:
    return ", ".join(str(part) for part in parts if part)


def _on_board(url: str, prefix: str, board: str) -> bool:
    return url.lower().startswith(f"{prefix}{board}/".lower())


def canonical_board(ats: str, board: str, payload) -> str:
    """The board slug exactly as the ATS spells it in its own job links."""
    rows = payload if isinstance(payload, list) else payload.get("jobs", []) if isinstance(payload, dict) else []
    field = {"lever": "hostedUrl", "ashby": "jobUrl"}.get(ats)
    for row in rows if field else []:
        parts = str(row.get(field, "")).split("/")
        if len(parts) > 4 and parts[3].lower() == board.lower() and SLUG.match(parts[3]):
            return parts[3]
    return board


def _tech_jobs(ats: str, board: str, payload) -> list[tuple[str, str]]:
    """(title, location) of listed jobs on a supported role, linked on the board's own ATS pages."""
    jobs: list[tuple[str, str]] = []
    if ats == "greenhouse":
        rows = payload.get("jobs", []) if isinstance(payload, dict) else []
        for row in rows:
            url = str(row.get("absolute_url", ""))
            if not re.match(rf"https://(?:job-)?boards\.greenhouse\.io/{re.escape(board)}/jobs/\d+", url, re.I):
                continue
            jobs.append((str(row.get("title", "")), str((row.get("location") or {}).get("name", ""))))
    elif ats == "workable":
        for row in payload.get("jobs", []) if isinstance(payload, dict) else []:
            if re.match(r"https://apply\.workable\.com/j/[A-Z0-9]+/?$", str(row.get("url", ""))):
                jobs.append((str(row.get("title", "")), _place(row.get("city"), row.get("country"))))
    elif ats == "recruitee":
        for row in payload.get("offers", []) if isinstance(payload, dict) else []:
            if row.get("status") == "published" and _on_board(
                str(row.get("careers_url", "")), f"https://{board}.recruitee.com/o", ""
            ):
                jobs.append((str(row.get("title", "")), str(row.get("location", ""))))
    elif ats == "teamtailor":
        for row in payload.get("jobs", []) if isinstance(payload, dict) else []:
            if _on_board(str(row.get("link", "")), f"https://{board}.teamtailor.com/jobs", ""):
                jobs.append((row["title"], row["location"]))
    elif ats == "lever":
        for row in payload if isinstance(payload, list) else []:
            if not _on_board(str(row.get("hostedUrl", "")), "https://jobs.lever.co/", board):
                continue
            categories = row.get("categories") or {}
            places = [categories.get("location") or "", *(categories.get("allLocations") or [])]
            jobs.append((str(row.get("text", "")), " / ".join(filter(None, map(str, places)))))
    else:
        rows = payload.get("jobs", []) if isinstance(payload, dict) else []
        for row in rows:
            if row.get("isListed") is False or not _on_board(
                str(row.get("jobUrl", "")), "https://jobs.ashbyhq.com/", board
            ):
                continue
            jobs.append((str(row.get("title", "")), str(row.get("location", ""))))
    return [(title, place) for title, place in jobs if place and TECH_ROLE.search(title)]


def summarise(ats: str, board: str, name: str, payload) -> dict | None:
    """A registry entry when the board lists at least one supported role, else None."""
    board = canonical_board(ats, board, payload)
    jobs = _tech_jobs(ats, board, payload)
    if not jobs:
        return None
    if ats == "greenhouse":
        named = next((row.get("company_name") for row in payload.get("jobs", []) if row.get("company_name")), "")
        name = str(named or name)
    elif ats == "recruitee":
        name = next((str(row["company_name"]) for row in payload["offers"] if row.get("company_name")), name)
    elif ats in ("workable", "teamtailor"):
        name = str(payload.get("name") or name)
    company = name or " ".join(part.capitalize() for part in re.split(r"[-_]", board) if part)
    return {
        "ats": ats,
        "board": board,
        "company": company[:80],
        "indonesia": any(INDONESIA.search(place) for _, place in jobs),
    }
